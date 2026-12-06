import jwt from 'jsonwebtoken';
import { logger } from '@librechat/data-schemas';
import type { Request, Response } from 'express';
import type { Algorithm } from 'jsonwebtoken';
import { restampRetirementCutoff } from '../twoFactor';

/** The `events` member that makes a JWT a logout token (OpenID Connect Back-Channel Logout 1.0, §2.4). */
export const BACKCHANNEL_LOGOUT_EVENT = 'http://schemas.openid.net/event/backchannel-logout';

/** How old a logout token may be. The spec leaves it to the relying party; a provider sends it as it signs out. */
export const LOGOUT_TOKEN_MAX_AGE_SECONDS = 300;
/** Clock skew tolerated on `iat` in the future. */
const LOGOUT_TOKEN_CLOCK_SKEW_SECONDS = 60;

export interface LogoutTokenSubject {
  sub: string;
  sid?: string;
}

export type LogoutTokenCheck =
  | { ok: true; value: LogoutTokenSubject }
  | { ok: false; error: { code: string; message: string } };

export interface LogoutTokenExpectations {
  issuer: string;
  clientId: string;
  nowSeconds?: number;
  maxAgeSeconds?: number;
}

const refuse = (code: string, message: string): LogoutTokenCheck => ({
  ok: false,
  error: { code, message },
});

/**
 * The claims checks of §2.6 after the signature has been verified: issuer,
 * audience, `iat`, the logout event, no `nonce`, and a subject.
 *
 * A token naming only a `sid` is refused: sessions here are not recorded by the
 * provider's session id, so such a token could not be honoured, and saying so is
 * better than answering 200 for a logout that did nothing.
 */
export function checkLogoutTokenClaims(
  claims: unknown,
  {
    issuer,
    clientId,
    nowSeconds,
    maxAgeSeconds = LOGOUT_TOKEN_MAX_AGE_SECONDS,
  }: LogoutTokenExpectations,
): LogoutTokenCheck {
  if (!claims || typeof claims !== 'object') {
    return refuse('malformed', 'The logout token has no claims.');
  }
  const c = claims as Record<string, unknown>;
  if (c.iss !== issuer) {
    return refuse('issuer', 'The logout token is from another issuer.');
  }
  const audiences = Array.isArray(c.aud) ? c.aud : [c.aud];
  if (!audiences.includes(clientId)) {
    return refuse('audience', 'The logout token is for another client.');
  }
  const now = nowSeconds ?? Math.floor(Date.now() / 1000);
  if (typeof c.iat !== 'number' || !Number.isFinite(c.iat)) {
    return refuse('iat', 'The logout token has no issue time.');
  }
  if (c.iat > now + LOGOUT_TOKEN_CLOCK_SKEW_SECONDS || c.iat < now - maxAgeSeconds) {
    return refuse('iat', 'The logout token is too old or from the future.');
  }
  const events = c.events;
  if (
    !events ||
    typeof events !== 'object' ||
    Array.isArray(events) ||
    typeof (events as Record<string, unknown>)[BACKCHANNEL_LOGOUT_EVENT] !== 'object'
  ) {
    return refuse('events', 'The token is not a logout token.');
  }
  if ('nonce' in c) {
    return refuse('nonce', 'A logout token carries no nonce.');
  }
  if (typeof c.sub !== 'string' || c.sub.length === 0) {
    return refuse('sub', 'The logout token names no subject.');
  }
  return {
    ok: true,
    value: { sub: c.sub, ...(typeof c.sid === 'string' && c.sid ? { sid: c.sid } : {}) },
  };
}

export interface LogoutTokenVerifierOptions extends Omit<LogoutTokenExpectations, 'nowSeconds'> {
  /** The provider's public key for a JWT header's `kid`: a JWKS lookup in production. */
  getKey: (kid: string | undefined) => Promise<string>;
  algorithms?: Algorithm[];
}

/** Verifies a logout token's signature against the provider's keys, then its claims. */
export function createLogoutTokenVerifier({
  getKey,
  algorithms = ['RS256'],
  ...expectations
}: LogoutTokenVerifierOptions): (token: string) => Promise<LogoutTokenCheck> {
  return async (token) => {
    const decoded = jwt.decode(token, { complete: true });
    if (!decoded || typeof decoded === 'string' || !decoded.header) {
      return refuse('malformed', 'The logout token is not a JWT.');
    }
    if (!algorithms.includes(decoded.header.alg as Algorithm)) {
      return refuse('alg', 'The logout token is signed with an algorithm not accepted here.');
    }
    let claims: unknown;
    try {
      const key = await getKey(decoded.header.kid);
      /** `iat` is checked below against the logout window; a logout token need not carry `exp`. */
      claims = jwt.verify(token, key, { algorithms, ignoreExpiration: false });
    } catch {
      return refuse('signature', 'The logout token is not signed by the provider.');
    }
    return checkLogoutTokenClaims(claims, expectations);
  };
}

export interface BackchannelLogoutUser {
  _id: { toString(): string } | string;
}

export interface BackchannelLogoutDeps {
  verifyLogoutToken: (token: string) => Promise<LogoutTokenCheck>;
  /** The accounts signed in with this provider subject (normally one). */
  findUsersByOpenIdSubject: (sub: string) => Promise<BackchannelLogoutUser[]>;
  deleteAllUserSessions: (query: { userId: string }) => Promise<unknown>;
  /** Resolves once no cached auth document from before the logout can be served. */
  awaitAuthUserDocEviction: (userId: string) => Promise<void>;
  updateUser: (
    userId: string,
    update: { credentialsChangedAt: Date },
    expectedState?: { credentialsChangedAt: Date },
  ) => Promise<unknown>;
}

/**
 * `POST /oauth/openid/backchannel-logout` (`OPENID_BACKCHANNEL_LOGOUT`): the
 * provider says a person signed out, and every LibreChat sign-in of theirs ends.
 *
 * It ends them the way a password reset does, because a bearer token carries no
 * server-side state: `credentialsChangedAt` is stamped (and re-dated after the
 * write commits), which retires every access, refresh and reuse credential minted
 * before it, and the refresh sessions are deleted. That is every session of the
 * subject, not only the one the provider's `sid` names: sessions are not recorded
 * by `sid`, and ending more than asked is the safe side of a logout. The next
 * request from any of their browsers goes back through the provider's sign-in.
 *
 * Answers per §2.8: 200 with `Cache-Control: no-store` once done (also when no
 * account has that subject: there is nothing left signed in), 400 for a token that
 * fails verification or a logout that could not be completed.
 */
export function createBackchannelLogoutHandler(deps: BackchannelLogoutDeps) {
  const endSessions = async (userId: string): Promise<boolean> => {
    let complete = true;
    const stampedAt = new Date();
    try {
      await deps.updateUser(userId, { credentialsChangedAt: stampedAt });
      await restampRetirementCutoff('credentialsChangedAt', userId, stampedAt, (cutoff, expected) =>
        deps.updateUser(userId, cutoff, expected),
      );
    } catch (error) {
      complete = false;
      logger.error(`[backchannelLogout] Failed to retire tokens for user ${userId}`, error);
    }
    try {
      await deps.deleteAllUserSessions({ userId });
    } catch (error) {
      complete = false;
      logger.error(`[backchannelLogout] Failed to delete sessions for user ${userId}`, error);
    }
    try {
      await deps.awaitAuthUserDocEviction(userId);
    } catch (error) {
      complete = false;
      logger.error(`[backchannelLogout] Cached auth document outlived the logout ${userId}`, error);
    }
    return complete;
  };

  return async (req: Request, res: Response): Promise<Response> => {
    res.set('Cache-Control', 'no-store');
    const token = (req.body as Record<string, unknown> | undefined)?.logout_token;
    if (typeof token !== 'string' || token.length === 0) {
      return res
        .status(400)
        .json({ error: 'invalid_request', error_description: 'No logout_token.' });
    }
    const checked = await deps.verifyLogoutToken(token);
    if (!checked.ok) {
      logger.warn(`[backchannelLogout] Refused a logout token: ${checked.error.code}`);
      return res
        .status(400)
        .json({ error: 'invalid_request', error_description: checked.error.message });
    }
    let users: BackchannelLogoutUser[];
    try {
      users = await deps.findUsersByOpenIdSubject(checked.value.sub);
    } catch (error) {
      logger.error('[backchannelLogout] Failed to look up the subject', error);
      return res.status(400).json({ error: 'logout_failed' });
    }
    const results = await Promise.all(users.map((user) => endSessions(user._id.toString())));
    if (results.includes(false)) {
      return res.status(400).json({ error: 'logout_failed' });
    }
    logger.info(`[backchannelLogout] Ended the sessions of ${users.length} account(s)`);
    return res.status(200).end();
  };
}
