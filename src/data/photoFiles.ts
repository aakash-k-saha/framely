import { Directory, File, Paths } from 'expo-file-system';

/**
 * Photo bytes on the phone: reading a picked photo in parts for upload, and the cache of sizes
 * downloaded from the server (PRD 7.3). A size never changes, so a cached file is never stale.
 */
const cache = new Directory(Paths.cache, 'framely-photos');

export function fileSize(uri: string): number {
  const size = new File(uri).size;
  if (size == null) throw new Error(`Can't read the photo at ${uri}`);
  return size;
}

/** Reads `length` bytes from `offset`: one upload part, without loading the whole photo. */
export async function readPart(uri: string, offset: number, length: number): Promise<Uint8Array> {
  const handle = new File(uri).open();
  try {
    handle.offset = offset;
    return await handle.readBytes(length);
  } finally {
    handle.close();
  }
}

export function cachedUri(key: string): string | null {
  const f = new File(cache, key);
  return f.exists ? f.uri : null;
}

export async function download(url: string, key: string): Promise<string> {
  if (!cache.exists) cache.create({ intermediates: true });
  const f = new File(cache, key);
  if (f.exists) return f.uri;
  return (await File.downloadFileAsync(url, f)).uri;
}

/** On sign-out nothing of the account stays on the phone (PRD 10). */
export function clearCache() {
  if (cache.exists) cache.delete();
}

/** The web version reads the file first; on the phone the file is already on disk. */
export async function prepareFile(_uri: string) {}
