import { createRemoteJWKSet, jwtVerify } from 'jose';

export const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
export const googleClientId = env => env.GOOGLE_CLIENT_ID?.trim() || '';
export const sessionSeconds = 30 * 86400;
export const sessionName = '__Host-frontier_session';

export function sessionToken(request) {
  return request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-frontier_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

export function sessionCookie(token, maxAge = sessionSeconds) {
  return sessionName + '=' + token + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + maxAge;
}

export async function verifyGoogleIdentity(credential, clientId, nonce, keys) {
  const { payload } = await jwtVerify(credential, keys, {
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: clientId,
    algorithms: ['RS256'],
    requiredClaims: ['sub', 'exp', 'iat', 'nonce'],
    maxTokenAge: '10 minutes',
    clockTolerance: 5,
  });
  if (payload.aud !== clientId || (payload.azp !== undefined && payload.azp !== clientId) ||
      payload.nonce !== nonce || typeof payload.sub !== 'string' || !/^[a-zA-Z0-9_-]{1,255}$/.test(payload.sub)) {
    throw new Error('Invalid Google identity claims');
  }
  return payload.sub;
}
