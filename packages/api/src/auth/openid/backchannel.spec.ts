import jwt from 'jsonwebtoken';
import { generateKeyPairSync } from 'crypto';
import type { Request, Response } from 'express';
import type { BackchannelLogoutDeps } from './backchannel';
import {
  BACKCHANNEL_LOGOUT_EVENT,
  checkLogoutTokenClaims,
  createBackchannelLogoutHandler,
  createLogoutTokenVerifier,
} from './backchannel';

jest.mock('@librechat/data-schemas', () => ({
  ...jest.requireActual('@librechat/data-schemas'),
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

const ISSUER = 'https://rasoi.example/oidc';
const CLIENT_ID = 'rasoi-chat';

const provider = generateKeyPairSync('rsa', { modulusLength: 2048 });
const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = (key: typeof provider.publicKey) =>
  key.export({ type: 'spki', format: 'pem' }).toString();

const now = () => Math.floor(Date.now() / 1000);
const logoutClaims = (overrides: Record<string, unknown> = {}) => ({
  iss: ISSUER,
  aud: CLIENT_ID,
  iat: now(),
  jti: 'j1',
  sub: 'user-1',
  sid: 'sid-1',
  events: { [BACKCHANNEL_LOGOUT_EVENT]: {} },
  ...overrides,
});
const sign = (claims: object, key = provider.privateKey) =>
  jwt.sign(claims, key, { algorithm: 'RS256', keyid: 'k1' });

const verify = createLogoutTokenVerifier({
  issuer: ISSUER,
  clientId: CLIENT_ID,
  getKey: async () => pem(provider.publicKey),
});

describe('checkLogoutTokenClaims', () => {
  const expect_ = { issuer: ISSUER, clientId: CLIENT_ID };

  it('accepts a logout token and returns its subject and session', () => {
    expect(checkLogoutTokenClaims(logoutClaims(), expect_)).toEqual({
      ok: true,
      value: { sub: 'user-1', sid: 'sid-1' },
    });
  });

  it('accepts an audience list that includes this client', () => {
    const result = checkLogoutTokenClaims(logoutClaims({ aud: ['other', CLIENT_ID] }), expect_);
    expect(result.ok).toBe(true);
  });

  it.each([
    ['issuer', { iss: 'https://evil.example' }],
    ['audience', { aud: 'other' }],
    ['iat', { iat: now() - 3600 }],
    ['iat', { iat: now() + 3600 }],
    ['iat', { iat: undefined }],
    ['events', { events: {} }],
    ['events', { events: { [BACKCHANNEL_LOGOUT_EVENT]: 'yes' } }],
    ['nonce', { nonce: 'n' }],
    ['sub', { sub: undefined }],
  ])('refuses a token failing the %s check', (code, overrides) => {
    const result = checkLogoutTokenClaims(logoutClaims(overrides), expect_);
    expect(result).toEqual({ ok: false, error: expect.objectContaining({ code }) });
  });
});

describe('createLogoutTokenVerifier', () => {
  it('accepts a token signed by the provider', async () => {
    expect(await verify(sign(logoutClaims()))).toEqual({
      ok: true,
      value: { sub: 'user-1', sid: 'sid-1' },
    });
  });

  it('refuses a token signed by anyone else', async () => {
    const result = await verify(sign(logoutClaims(), stranger.privateKey));
    expect(result).toEqual({ ok: false, error: expect.objectContaining({ code: 'signature' }) });
  });

  it('refuses an unsigned token and a token that is not a JWT', async () => {
    const unsigned = jwt.sign(logoutClaims(), '', { algorithm: 'none' });
    expect((await verify(unsigned)).ok).toBe(false);
    expect((await verify('not-a-jwt')).ok).toBe(false);
  });
});

function call(handler: ReturnType<typeof createBackchannelLogoutHandler>, body: unknown) {
  const res = {
    statusCode: 0,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    set(name: string, value: string) {
      this.headers[name] = value;
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
    end() {
      return this;
    },
  };
  return handler({ body } as Request, res as unknown as Response).then(() => res);
}

describe('createBackchannelLogoutHandler', () => {
  const makeDeps = (overrides: Partial<BackchannelLogoutDeps> = {}) => {
    const stamps: Array<{ userId: string; update: object; expected?: object }> = [];
    const deps: BackchannelLogoutDeps = {
      verifyLogoutToken: verify,
      findUsersByOpenIdSubject: jest.fn(async (sub: string) =>
        sub === 'user-1' ? [{ _id: 'u1' }] : [],
      ),
      deleteAllUserSessions: jest.fn(async () => ({ deletedCount: 2 })),
      awaitAuthUserDocEviction: jest.fn(async () => undefined),
      updateUser: jest.fn(async (userId, update, expected) => {
        stamps.push({ userId, update, expected });
        return {};
      }),
      ...overrides,
    };
    return { deps, stamps };
  };

  it('ends every session of the subject: tokens retired, refresh sessions deleted', async () => {
    const { deps, stamps } = makeDeps();
    const before = Date.now();
    const res = await call(createBackchannelLogoutHandler(deps), {
      logout_token: sign(logoutClaims()),
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(deps.findUsersByOpenIdSubject).toHaveBeenCalledWith('user-1');
    expect(deps.deleteAllUserSessions).toHaveBeenCalledWith({ userId: 'u1' });
    expect(deps.awaitAuthUserDocEviction).toHaveBeenCalledWith('u1');
    /** Stamped, then re-dated against the first stamp, as a password reset does. */
    expect(stamps).toHaveLength(2);
    const first = (stamps[0].update as { credentialsChangedAt: Date }).credentialsChangedAt;
    expect(first.getTime()).toBeGreaterThanOrEqual(before);
    expect(stamps[1].expected).toEqual({ credentialsChangedAt: first });
  });

  it('answers 200 and touches nothing when no account has that subject', async () => {
    const { deps } = makeDeps();
    const res = await call(createBackchannelLogoutHandler(deps), {
      logout_token: sign(logoutClaims({ sub: 'nobody' })),
    });

    expect(res.statusCode).toBe(200);
    expect(deps.deleteAllUserSessions).not.toHaveBeenCalled();
    expect(deps.updateUser).not.toHaveBeenCalled();
  });

  it('refuses a missing or forged token with 400 and ends nothing', async () => {
    const { deps } = makeDeps();
    const handler = createBackchannelLogoutHandler(deps);

    expect((await call(handler, {})).statusCode).toBe(400);
    const forged = await call(handler, {
      logout_token: sign(logoutClaims(), stranger.privateKey),
    });
    expect(forged.statusCode).toBe(400);
    expect(deps.findUsersByOpenIdSubject).not.toHaveBeenCalled();
    expect(deps.deleteAllUserSessions).not.toHaveBeenCalled();
  });

  it('answers 400 when a session could not be deleted, after still retiring the tokens', async () => {
    const { deps } = makeDeps({
      deleteAllUserSessions: jest.fn(async () => {
        throw new Error('db down');
      }),
    });
    const res = await call(createBackchannelLogoutHandler(deps), {
      logout_token: sign(logoutClaims()),
    });

    expect(res.statusCode).toBe(400);
    expect(deps.updateUser).toHaveBeenCalled();
    expect(deps.awaitAuthUserDocEviction).toHaveBeenCalledWith('u1');
  });
});
