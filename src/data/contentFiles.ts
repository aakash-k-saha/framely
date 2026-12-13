import { Directory, File, Paths } from 'expo-file-system';
import { API_URL } from './client';
import { ApiError } from './errors';

/** Pictures and fonts of a content release, named by the hash of their bytes (PRD 7.4). */
export const contentFileUrl = (name: string) => `${API_URL}/content/files/${name}`;

const dir = new Directory(Paths.cache, 'framely-content');

/**
 * A local copy of a content file, downloaded once. The name is the hash of the bytes, so a cached copy
 * is never out of date; the system may clear the cache, and then it is downloaded again.
 */
export async function contentFile(name: string): Promise<string> {
  const f = new File(dir, name);
  if (f.exists) return f.uri;
  try {
    dir.create({ intermediates: true, idempotent: true });
    return (await File.downloadFileAsync(contentFileUrl(name), f, { idempotent: true })).uri;
  } catch (e) {
    throw ApiError.local('CONTENT_UNAVAILABLE', null, { file: name, reason: e instanceof Error ? e.message : String(e) });
  }
}
