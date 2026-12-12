import { Directory, File, Paths } from 'expo-file-system';
import type { Photo, Project } from '../../core';

/**
 * Designs are saved as one JSON file in the app's documents folder, so they survive closing
 * the app. Photos picked from the library are copied next to it first, because the picker's
 * copies live in a cache the system may clear.
 */
const dir = new Directory(Paths.document, 'framely');
const file = new File(dir, 'designs.json');
const photos = new Directory(dir, 'photos');
const prefsFile = new File(dir, 'prefs.json');

/** Small settings: the theme the person picked (null follows the system) and whether they saw the intro. */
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
export const DEFAULT_PREFS: Prefs = { theme: null, onboarded: false, recap: true };

export async function loadPrefs(): Promise<Prefs> {
  try {
    if (!prefsFile.exists) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...JSON.parse(await prefsFile.text()) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export async function savePrefs(p: Prefs): Promise<void> {
  try {
    if (!dir.exists) dir.create({ intermediates: true });
    await prefsFile.write(JSON.stringify(p));
  } catch {
    // Not worth interrupting anyone over.
  }
}

export async function loadDesigns(): Promise<Project[] | null> {
  try {
    if (!file.exists) return null;
    const data = JSON.parse(await file.text());
    return Array.isArray(data?.designs) ? (data.designs as Project[]) : null;
  } catch {
    return null;
  }
}

export async function saveDesigns(designs: Project[]): Promise<void> {
  if (!dir.exists) dir.create({ intermediates: true });
  await file.write(JSON.stringify({ version: 1, designs }));
}

/** Copy a picked photo into app storage and return it with its new, lasting URI. */
export async function keepPhoto(photo: Photo): Promise<Photo> {
  if (photo.sample || !photo.uri.startsWith('file:')) return photo;
  try {
    if (!photos.exists) photos.create({ intermediates: true });
    const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${photo.uri.match(/\.\w+$/)?.[0] ?? '.jpg'}`;
    const dest = new File(photos, name);
    await new File(photo.uri).copy(dest);
    return { ...photo, uri: dest.uri };
  } catch {
    return photo;
  }
}
