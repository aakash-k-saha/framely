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

/** Files used since the app started: screens may be showing them, so a trim leaves them. */
const inUse = new Set<string>();

export function cachedUri(key: string): string | null {
  const f = new File(cache, key);
  if (!f.exists) return null;
  inUse.add(key);
  return f.uri;
}

/** The most the photo cache may hold (PRD 7.3); past it the least recently downloaded files go first. */
export const CACHE_LIMIT_BYTES = 500 * 1024 * 1024;
/** Kept after a trim, so trimming doesn't run on every download. */
const TRIM_TO_BYTES = 400 * 1024 * 1024;

export async function download(url: string, key: string): Promise<string> {
  if (!cache.exists) cache.create({ intermediates: true });
  const f = new File(cache, key);
  if (f.exists) return f.uri;
  const uri = (await File.downloadFileAsync(url, f)).uri;
  inUse.add(key);
  trimCache();
  return uri;
}

/**
 * Keeps the cache under CACHE_LIMIT_BYTES, removing the oldest files first. Files used since the app
 * started stay (a screen may show them). A removed size is downloaded again when it is next shown.
 */
export function trimCache(limit = CACHE_LIMIT_BYTES, target = TRIM_TO_BYTES): number {
  if (!cache.exists) return 0;
  const files = cache.list().filter((x): x is File => x instanceof File).map((x) => ({ file: x, size: x.size ?? 0, time: x.modificationTime ?? 0 }));
  let total = files.reduce((n, x) => n + x.size, 0);
  if (total <= limit) return 0;
  let removed = 0;
  for (const x of files.sort((p, q) => p.time - q.time)) {
    if (total <= target) break;
    if (inUse.has(x.file.name)) continue;
    x.file.delete();
    total -= x.size;
    removed++;
  }
  return removed;
}

/** On sign-out nothing of the account stays on the phone (PRD 10). */
export function clearCache() {
  inUse.clear();
  if (cache.exists) cache.delete();
}

/** The web version reads the file first; on the phone the file is already on disk. */
export async function prepareFile(_uri: string) {}
