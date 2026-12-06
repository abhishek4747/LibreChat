const jwksRsa = require('jwks-rsa');
const { runAsSystem } = require('@librechat/data-schemas');
const {
  createBackchannelLogoutHandler,
  createLogoutTokenVerifier,
  getHttpsProxyAgent,
} = require('@librechat/api');
const {
  awaitAuthUserDocEviction,
  deleteAllUserSessions,
  findUser,
  updateUser,
} = require('~/models');
const { getOpenIdConfig } = require('~/strategies');

/** Built on the first logout token: the provider's metadata is discovered at startup. */
let verifier;
const verifyLogoutToken = (token) => {
  if (!verifier) {
    const metadata = getOpenIdConfig().serverMetadata();
    const jwks = jwksRsa({
      cache: true,
      jwksUri: metadata.jwks_uri,
      requestAgent: getHttpsProxyAgent(metadata.jwks_uri),
    });
    verifier = createLogoutTokenVerifier({
      issuer: metadata.issuer,
      clientId: process.env.OPENID_CLIENT_ID,
      algorithms: metadata.id_token_signing_alg_values_supported ?? ['RS256'],
      getKey: async (kid) => (await jwks.getSigningKey(kid)).getPublicKey(),
    });
  }
  return verifier(token);
};

const backchannelLogout = createBackchannelLogoutHandler({
  verifyLogoutToken,
  findUsersByOpenIdSubject: async (sub) => {
    const user = await runAsSystem(() => findUser({ openidId: sub }, '_id'));
    return user ? [user] : [];
  },
  deleteAllUserSessions,
  awaitAuthUserDocEviction,
  updateUser,
});

module.exports = { backchannelLogout };
