import { errors as joseErrors, jwtVerify, SignJWT } from 'jose';
import { AppError } from '../errors';

const ISSUER = 'framely-api';
const AUDIENCE = 'framely-app';
export const ACCESS_TOKEN_MINUTES = 15;

const key = (secret: string) => new TextEncoder().encode(`access:${secret}`);

export async function signAccessToken(secret: string, claims: { userId: string; sessionId: string }, now: Date) {
  const iat = Math.floor(now.getTime() / 1000);
  const exp = iat + ACCESS_TOKEN_MINUTES * 60;
  const token = await new SignJWT({ sid: claims.sessionId })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(claims.userId)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt(iat)
    .setExpirationTime(exp)
    .sign(key(secret));
  return { token, expiresAt: new Date(exp * 1000) };
}

/** Checks the signature and expiry; the session itself is checked against the database by the caller. */
export async function verifyAccessToken(secret: string, token: string, now: Date): Promise<{ userId: string; sessionId: string }> {
  try {
    const { payload } = await jwtVerify(token, key(secret), { issuer: ISSUER, audience: AUDIENCE, algorithms: ['HS256'], currentDate: now });
    if (typeof payload.sub !== 'string' || typeof payload.sid !== 'string') throw new AppError('AUTH_REQUIRED');
    return { userId: payload.sub, sessionId: payload.sid };
  } catch (e) {
    if (e instanceof AppError) throw e;
    if (e instanceof joseErrors.JWTExpired) throw new AppError('AUTH_EXPIRED');
    throw new AppError('AUTH_REQUIRED');
  }
}
