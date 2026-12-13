import type { Photo, Project } from '../../core';

/**
 * In the web preview designs are kept in the browser's local storage. Photos picked here are
 * data URIs and can be large; if the browser's quota runs out, saving stops quietly and the
 * designs stay in memory for this visit.
 */
const KEY = 'framely.designs.v1';
const PREFS = 'framely.prefs.v1';

/**
 * The settings screens use. They come from the server with the account (`src/data/account.ts`).
 */
export interface Prefs {
  theme: 'light' | 'dark' | null;
  onboarded: boolean;
  /** Monthly recap: build it on the 1st and send a reminder. On by default. */
  recap: boolean;
  /** The month (YYYY-MM) whose recap was last made, so it is made once. */
  recapDone?: string;
  /** The recap design for that month, and whether its Home card was hidden. */
  recapId?: string;
  recapHidden?: boolean;
}


export async function loadDesigns(): Promise<Project[] | null> {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    const data = raw ? JSON.parse(raw) : null;
    return Array.isArray(data?.designs) ? (data.designs as Project[]) : null;
  } catch {
    return null;
  }
}

export async function saveDesigns(designs: Project[]): Promise<void> {
  try {
    localStorage.setItem(KEY, JSON.stringify({ version: 1, designs }));
  } catch {
    // Quota exceeded or storage blocked: keep working without saving.
  }
}

export async function keepPhoto(photo: Photo): Promise<Photo> {
  return photo;
}
