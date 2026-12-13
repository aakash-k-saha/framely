import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { AppError } from '../errors';

export interface GoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
}
export type GoogleVerifier = (idToken: string) => Promise<GoogleIdentity>;

const GOOGLE_CERTS = 'https://www.googleapis.com/oauth2/v3/certs';

/**
 * Checks a Google ID token: Google's signature, issuer, expiry and that it was made for one of
 * Framely's OAuth client ids. `clientIds` empty means Google sign-in is switched off on this server.
 */
export function createGoogleVerifier(clientIds: string[], keys: JWTVerifyGetKey = createRemoteJWKSet(new URL(GOOGLE_CERTS))): GoogleVerifier {
  return async (idToken) => {
    if (clientIds.length === 0) throw new AppError('GOOGLE_SIGNIN_UNAVAILABLE');
    let payload;
    try {
      ({ payload } = await jwtVerify(idToken, keys, { issuer: ['https://accounts.google.com', 'accounts.google.com'], audience: clientIds }));
    } catch (e) {
      throw new AppError('GOOGLE_TOKEN_INVALID', undefined, e);
    }
    if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') throw new AppError('GOOGLE_TOKEN_INVALID');
    return { sub: payload.sub, email: payload.email, emailVerified: payload.email_verified === true };
  };
}
