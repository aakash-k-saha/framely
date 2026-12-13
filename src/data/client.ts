import { HEADERS, Tokens } from '@framely/shared';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import type { z } from 'zod';
import appJson from '../../app.json';
import { newId } from '../core/ids';
import { ApiError } from './errors';
import { secureDelete, secureGet, secureSet } from './secureStore';

/**
 * The one way the app talks to the Framely API (PRD 7.5). Every call carries a request id, the
 * device id and the app version, so a problem on the phone can be found in the server logs.
 * The access token lives only in memory; the refresh token lives in the Keychain.
 */

/** Set per build in `.env` (EXPO_PUBLIC_API_URL); the app has no built-in server address. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
const APP_VERSION = appJson.expo.version;
const TIMEOUT_MS = 15_000;

const KEYS = { refresh: 'framely.refreshToken', device: 'framely.deviceId' } as const;

let accessToken: string | null = null;
let deviceId: string | null = null;
let refreshing: Promise<void> | null = null;
let onSignedOut: ((reason: ApiError) => void) | null = null;

/** The account store listens here, so a revoked sign-in anywhere returns the app to the sign-in screen. */
export function setSignedOutHandler(fn: (reason: ApiError) => void) {
  onSignedOut = fn;
}

/** What this phone is called in the devices list ("iPhone 14 Plus"). */
export function deviceInfo() {
  const platform = Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web';
  return { name: (Device.modelName ?? Device.deviceName ?? 'This device').slice(0, 80), platform } as const;
}

async function getDeviceId(): Promise<string> {
  if (deviceId) return deviceId;
  deviceId = (await secureGet(KEYS.device)) ?? newId('dev');
  await secureSet(KEYS.device, deviceId);
  return deviceId;
}

export const hasRefreshToken = async () => !!(await secureGet(KEYS.refresh));

export async function saveTokens(tokens: Tokens) {
  accessToken = tokens.accessToken;
  await secureSet(KEYS.refresh, tokens.refreshToken);
}

export async function clearTokens() {
  accessToken = null;
  await secureDelete(KEYS.refresh);
}

type Options<S extends z.ZodType | undefined> = { body?: unknown; schema?: S; auth?: boolean };
type Result<S> = S extends z.ZodType ? z.infer<S> : void;

/** Sends one request. Throws ApiError, worded for people, for every failure. */
export async function api<S extends z.ZodType | undefined = undefined>(method: string, path: string, opts: Options<S> = {}): Promise<Result<S>> {
  const auth = opts.auth ?? true;
  if (auth && !accessToken) await refreshSession();
  try {
    return await send(method, path, opts, auth);
  } catch (e) {
    // An access token lasts 15 minutes: refresh once and try again.
    if (auth && e instanceof ApiError && e.code === 'AUTH_EXPIRED') {
      accessToken = null;
      await refreshSession();
      return await send(method, path, opts, auth);
    }
    if (auth && e instanceof ApiError && (e.code === 'AUTH_REVOKED' || e.code === 'AUTH_REQUIRED')) await signedOut(e);
    throw e;
  }
}

async function send<S extends z.ZodType | undefined>(method: string, path: string, opts: Options<S>, auth: boolean): Promise<Result<S>> {
  if (!API_URL) throw ApiError.local('SERVICE_UNAVAILABLE', null, { reason: 'This build has no server address (EXPO_PUBLIC_API_URL).' });
  const requestId = newId('req');
  const headers: Record<string, string> = {
    accept: 'application/json',
    [HEADERS.requestId]: requestId,
    [HEADERS.deviceId]: await getDeviceId(),
    [HEADERS.appVersion]: APP_VERSION,
  };
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  if (auth && accessToken) headers.authorization = `Bearer ${accessToken}`;

  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body), signal: abort.signal });
  } catch {
    // No connection, or no answer in 15 seconds: both read as offline to the person.
    throw ApiError.local('NETWORK_OFFLINE', requestId);
  } finally {
    clearTimeout(timer);
  }

  const id = res.headers.get(HEADERS.requestId) ?? requestId;
  const text = await res.text().catch(() => '');
  const json = text ? safeJson(text) : undefined;
  if (!res.ok) throw ApiError.fromResponse(res.status, json, id);
  if (!opts.schema) return undefined as Result<S>;
  const parsed = opts.schema.safeParse(json);
  // An answer this build can't read means the app is older than the server.
  if (!parsed.success) throw ApiError.local('CONTENT_NEEDS_UPDATE', id);
  return parsed.data as Result<S>;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Headers for a request the client doesn't send itself (the change stream): signed in, with a fresh token. */
export async function authorizedHeaders(): Promise<Record<string, string>> {
  if (!accessToken) await refreshSession();
  return {
    authorization: `Bearer ${accessToken}`,
    [HEADERS.requestId]: newId('req'),
    [HEADERS.deviceId]: await getDeviceId(),
    [HEADERS.appVersion]: APP_VERSION,
  };
}

/** After the server says the access token expired outside `api` (the change stream). */
export function dropAccessToken() {
  accessToken = null;
}

export const myDeviceId = getDeviceId;

/** Swaps the refresh token for a new pair. Calls made at the same moment share one refresh. */
export function refreshSession(): Promise<void> {
  refreshing ??= (async () => {
    try {
      const refreshToken = await secureGet(KEYS.refresh);
      if (!refreshToken) throw ApiError.local('AUTH_REQUIRED');
      const tokens = await send('POST', '/auth/refresh', { body: { refreshToken }, schema: Tokens }, false);
      await saveTokens(tokens);
    } catch (e) {
      if (e instanceof ApiError && e.action === 'sign_in') await signedOut(e);
      throw e;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

async function signedOut(reason: ApiError) {
  await clearTokens();
  onSignedOut?.(reason);
}
