import { ERRORS, PartLinksResponse, type ErrorCode, Photo, PhotoUploadResponse, UploadedPartsResponse, type PhotoSizeName } from '@framely/shared';
import { api } from './client';
import { ApiError } from './errors';
import { cachedUri, download, fileSize, prepareFile, readPart } from './photoFiles';

/**
 * Photos through the API (PRD 7.3): the original is uploaded as the phone holds it, in parts
 * straight to storage; the screens show sizes the server made, from the phone's cache.
 */

const typeOf = (uri: string) => {
  const ext = uri.split('?')[0]!.split('.').pop()?.toLowerCase();
  return ext === 'heic' || ext === 'heif' ? 'image/heic' : ext === 'png' ? 'image/png' : 'image/jpeg';
};

/** One upload per picked file, however many designs use it while it runs. */
const uploads = new Map<string, Promise<string>>();

/** Uploads a picked photo once and returns its server id. A dropped connection resumes from the parts already stored. */
export function uploadPhoto(uri: string): Promise<string> {
  let p = uploads.get(uri);
  if (!p) {
    p = upload(uri);
    uploads.set(uri, p);
    p.catch(() => uploads.delete(uri));
  }
  return p;
}

async function upload(uri: string): Promise<string> {
  await prepareFile(uri);
  const bytes = fileSize(uri);
  const start = await api('POST', '/photos', { body: { contentType: typeOf(uri), bytes }, schema: PhotoUploadResponse });
  const id = start.photo.id;
  const all = Array.from({ length: start.partCount }, (_, i) => i + 1);
  for (let attempt = 0; ; attempt++) {
    const have = (await api('GET', `/photos/${id}/parts`, { schema: UploadedPartsResponse })).parts;
    const missing = all.filter((n) => !have.some((p) => p.partNumber === n));
    if (missing.length) {
      try {
        await sendParts(uri, id, missing, start.partBytes, bytes);
      } catch (e) {
        if (attempt < 2) continue; // resume with the parts that did arrive
        throw e;
      }
    }
    const parts = (await api('GET', `/photos/${id}/parts`, { schema: UploadedPartsResponse })).parts.map(({ partNumber, etag }) => ({ partNumber, etag }));
    await api('POST', `/photos/${id}/complete`, { body: { parts }, schema: Photo });
    return id;
  }
}

async function sendParts(uri: string, id: string, partNumbers: number[], partBytes: number, total: number) {
  const { links } = await api('POST', `/photos/${id}/parts`, { body: { partNumbers }, schema: PartLinksResponse });
  for (const l of links) {
    const offset = (l.partNumber - 1) * partBytes;
    const body = await readPart(uri, offset, Math.min(partBytes, total - offset));
    let res: Response;
    try {
      res = await fetch(l.url, { method: 'PUT', body: body as unknown as BodyInit });
    } catch {
      throw ApiError.local('NETWORK_OFFLINE');
    }
    if (!res.ok) throw ApiError.local('UPLOAD_FAILED', null, { part: l.partNumber, status: res.status });
  }
}

/** The phone's copy of one size of a photo, downloaded once. Null while the server is still making the sizes. */
export async function photoUri(photoId: string, size: PhotoSizeName = 'preview'): Promise<string | null> {
  const key = `${photoId}-${size}.jpg`;
  const cached = cachedUri(key);
  if (cached) return cached;
  const p = await api('GET', `/photos/${photoId}`, { schema: Photo });
  if (p.status === 'failed') {
    const code = p.failureCode && p.failureCode in ERRORS ? (p.failureCode as ErrorCode) : 'PHOTO_PROCESSING_FAILED';
    throw ApiError.local(code, null, { photoId });
  }
  const s = p.sizes[size];
  if (!s) return null;
  return download(s.url, key);
}

/**
 * Saves what the AI read in a photo (PRD 5.7). A photo picked on this phone is uploaded first (the
 * same upload the design waits for). The server keeps one reading per photo for every design.
 */
export async function saveAnnotation(photo: { id?: string; uri: string }, info: { description: string; tags: string[] }, model: string): Promise<void> {
  const id = photo.id ?? (await uploadPhoto(photo.uri));
  await api('PUT', `/photos/${id}/annotation`, { body: { description: info.description.slice(0, 500), tags: info.tags.slice(0, 12).map((t) => t.slice(0, 40)), model }, schema: Photo });
}

/** What the AI read in a photo, as the server has it now (after another device read it). */
export async function photoAnnotation(photoId: string): Promise<{ description: string; tags: string[] } | null> {
  const p = await api('GET', `/photos/${photoId}`, { schema: Photo });
  return p.annotation ? { description: p.annotation.description, tags: p.annotation.tags } : null;
}
