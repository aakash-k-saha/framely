import { ContentRelease, type AiProfile } from '@framely/shared';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { setCoreContent } from '../core';
import { api } from './client';
import { ApiError, asApiError } from './errors';

/**
 * The current content release (PRD 7.4): loaded from the API at start and again whenever the app
 * comes back to the foreground, kept in memory only. Until it is loaded the app shows a loading or
 * error screen; it has no built-in templates to fall back on.
 */
export type ContentState =
  | { status: 'loading' }
  | { status: 'error'; error: ApiError }
  | { status: 'ready'; release: ContentRelease };

let state: ContentState = { status: 'loading' };
const listeners = new Set<() => void>();

function set(next: ContentState) {
  state = next;
  listeners.forEach((l) => l());
}

export const getContent = () => state;
export function useContent(): ContentState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, getContent);
}

/** The release, for code that only runs once it is loaded (the app gate guarantees that). */
export function release(): ContentRelease {
  if (state.status !== 'ready') throw new Error('Content is not loaded yet');
  return state.release;
}

let inFlight: Promise<void> | null = null;

/** Work a release needs before screens can use it (the UI registers font loading here). */
let prepare: (r: ContentRelease) => Promise<void> = async () => {};
export function onContentPrepare(fn: (r: ContentRelease) => Promise<void>): void {
  prepare = fn;
}

/**
 * Loads the current release. A failed first load is an error screen with Try again. A failed refresh
 * keeps the release already in memory (it is the server's, from this session) and tries again at the
 * next foreground; an app that is now too old is shown the update screen at once.
 */
export function loadContent(): Promise<void> {
  if (inFlight) return inFlight;
  const first = state.status !== 'ready';
  if (first) set({ status: 'loading' });
  inFlight = (async () => {
    try {
      const r = await api('GET', '/content', { schema: ContentRelease, auth: false });
      if (state.status === 'ready' && state.release.version === r.version) return;
      await prepare(r);
      setCoreContent({ version: r.version, sizes: r.sizes, formats: r.formats, templates: r.templates, layoutPreference: r.layoutPreference, packs: r.packs });
      set({ status: 'ready', release: r });
    } catch (e) {
      const error = asApiError(e);
      if (first || error.code === 'CONTENT_NEEDS_UPDATE') {
        setCoreContent(null);
        set({ status: 'error', error });
      }
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

let watching = false;
/** Checks for a newer release each time the app comes back to the foreground. */
export function watchContent(): void {
  if (watching) return;
  watching = true;
  AppState.addEventListener('change', (s) => {
    if (s === 'active') void loadContent();
  });
}

/** The AI profile for the model this app ships with, or null when the release has none for it. */
export function aiProfile(model: string): AiProfile | null {
  return state.status === 'ready' ? (state.release.ai.find((p) => p.model === model) ?? null) : null;
}

/** A feature flag from the release; a flag the release does not name is off. */
export function flag(name: string): boolean {
  return state.status === 'ready' && state.release.flags[name] === true;
}
