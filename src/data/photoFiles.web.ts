/**
 * The web preview (development only) reads picked photos with fetch and shows server sizes by
 * their signed links, with no cache of its own.
 */
const blobs = new Map<string, Blob>();
const sizes = new Map<string, number>();
const links = new Map<string, string>();

async function blob(uri: string) {
  let b = blobs.get(uri);
  if (!b) {
    b = await (await fetch(uri)).blob();
    blobs.set(uri, b);
    sizes.set(uri, b.size);
  }
  return b;
}

export function fileSize(uri: string): number {
  const n = sizes.get(uri);
  if (n == null) throw new Error('call prepareFile first on the web');
  return n;
}
export async function prepareFile(uri: string) {
  await blob(uri);
}
export async function readPart(uri: string, offset: number, length: number): Promise<Uint8Array> {
  return new Uint8Array(await (await blob(uri)).slice(offset, offset + length).arrayBuffer());
}
export const cachedUri = (key: string) => links.get(key) ?? null;
export async function download(url: string, key: string): Promise<string> {
  links.set(key, url);
  return url;
}
export function clearCache() {
  links.clear();
  blobs.clear();
  sizes.clear();
}
