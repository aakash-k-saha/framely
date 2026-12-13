import { DeletionResponse, EmailStartResponse, MeResponse, SessionsResponse, Settings, SignInResponse, type Session, type User } from '@framely/shared';
import { useSyncExternalStore } from 'react';
import { api, clearTokens, deviceInfo, hasRefreshToken, refreshSession, saveTokens, setSignedOutHandler } from './client';
import { flushAiRuns, forgetAiRuns } from './aiRuns';
import { setCrashUser } from './crash';
import { forgetDesigns } from './designs';
import { flushErrors, forgetErrors } from './report';
import { ApiError, asApiError } from './errors';
import { clearCache } from './photoFiles';

/**
 * Who is signed in, and their settings, as the server last said (PRD 5.1). The app shows nothing
 * of an account until this is `signedIn`; it keeps no copy of its own to fall back on.
 */
export type AccountState =
  | { status: 'loading' }
  | { status: 'signedOut'; reason: ApiError | null }
  | { status: 'unreachable'; error: ApiError }
  | { status: 'signedIn'; user: User; settings: Settings };

let state: AccountState = { status: 'loading' };
const listeners = new Set<() => void>();

function set(next: AccountState) {
  state = next;
  if (next.status === 'signedIn') setCrashUser(next.user.id);
  if (next.status === 'signedOut') setCrashUser(null);
  listeners.forEach((l) => l());
}

export const getAccount = () => state;
export function useAccount(): AccountState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, getAccount);
}

/** Nothing of the account stays in memory or the photo cache after a sign-out (PRD 10). */
function forgetAccount() {
  forgetDesigns();
  forgetAiRuns();
  forgetErrors();
  clearCache();
}

setSignedOutHandler((reason) => {
  forgetAccount();
  set({ status: 'signedOut', reason });
});

/** On launch: a phone with a sign-in refreshes it and loads the account; one without shows sign-in. */
export async function loadAccount(): Promise<void> {
  set({ status: 'loading' });
  if (!(await hasRefreshToken())) return set({ status: 'signedOut', reason: null });
  try {
    await refreshSession();
    const me = await api('GET', '/me', { schema: MeResponse });
    set({ status: 'signedIn', ...me });
  } catch (e) {
    const err = asApiError(e);
    // Signed-out errors were already handled by the client; anything else keeps the sign-in and offers a retry.
    if (err.action !== 'sign_in') set({ status: 'unreachable', error: err });
  }
}

/** Step 1: email a 6-digit code. Returns when the code stops working. */
export async function startEmailSignIn(email: string): Promise<Date> {
  const res = await api('POST', '/auth/email/start', { body: { email }, schema: EmailStartResponse, auth: false });
  return new Date(res.expiresAt);
}

/** Step 2: the code from the email signs this phone in. */
export async function verifyEmailCode(email: string, code: string): Promise<void> {
  const res = await api('POST', '/auth/email/verify', { body: { email, code, device: deviceInfo() }, schema: SignInResponse, auth: false });
  await finishSignIn(res);
}

/** Saves the tokens of a sign-in (email code or Google) and loads the account. */
export async function finishSignIn(res: SignInResponse) {
  await saveTokens(res.tokens);
  const me = await api('GET', '/me', { schema: MeResponse });
  set({ status: 'signedIn', ...me });
}

export async function signOut(): Promise<void> {
  // AI runs and error reports waiting to go up belong to this account: send them first (neither throws).
  await flushAiRuns();
  await flushErrors();
  try {
    await api('POST', '/auth/signout');
  } finally {
    // Signing out always ends the sign-in on this phone, even if the server couldn't be told.
    await clearTokens();
    forgetAccount();
    set({ status: 'signedOut', reason: null });
  }
}

/**
 * Saves settings on the server. The screen changes at once; if the server says no, it goes back
 * and the error is thrown for the caller to show.
 */
export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  if (state.status !== 'signedIn') return;
  const before = state.settings;
  set({ ...state, settings: { ...before, ...patch } });
  try {
    const saved = await api('PATCH', '/me/settings', { body: patch, schema: Settings });
    if (state.status === 'signedIn') set({ ...state, settings: saved });
  } catch (e) {
    if (state.status === 'signedIn') set({ ...state, settings: before });
    throw e;
  }
}

export async function listSessions(): Promise<Session[]> {
  return (await api('GET', '/me/sessions', { schema: SessionsResponse })).sessions;
}

export const signOutDevice = (id: string) => api('DELETE', `/me/sessions/${encodeURIComponent(id)}`);

/** Starts the 7-day wait before the account and everything in it is deleted. Other devices are signed out. */
export async function requestDeletion(): Promise<void> {
  const res = await api('POST', '/me/deletion', { schema: DeletionResponse });
  if (state.status === 'signedIn') set({ ...state, user: res.user });
}

export async function cancelDeletion(): Promise<void> {
  const res = await api('DELETE', '/me/deletion', { schema: DeletionResponse });
  if (state.status === 'signedIn') set({ ...state, user: res.user });
}
