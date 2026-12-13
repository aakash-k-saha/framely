import { createHmac, randomBytes, randomInt } from 'node:crypto';

/** Keyed hash for values the database must never hold in the clear (codes, tokens, IPs). */
export function keyedHash(secret: string, purpose: 'code' | 'refresh' | 'ip', value: string): string {
  return createHmac('sha256', `${purpose}:${secret}`).update(value).digest('base64url');
}

/** 256 random bits, URL-safe: refresh tokens. */
export const randomToken = () => randomBytes(32).toString('base64url');

/** A 6-digit sign-in code, leading zeros kept. */
export const sixDigitCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
