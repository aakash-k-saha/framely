import { Design, DesignsResponse, type DesignInput } from '@framely/shared';
import type { Photo, Project } from '../core';
import { api } from './client';
import { ApiError, asApiError } from './errors';
import { photoUri, uploadPhoto } from './photos';

/**
 * Designs through the API (PRD 5, 7.2). The server's list is the only list: the app keeps it in
 * memory, sends each change as a save of the whole design, and never saves on the phone.
 */

type Synced = { version: number; json: string; deleted: boolean };
/** What the server last confirmed for each design, so a save names the version it started from. */
const synced = new Map<string, Synced>();
/** Server photo id of each picked file this session, so a design saves once its photos are up. */
const uploadedIds = new Map<string, string>();

function toInput(p: Project): DesignInput {
  return {
    name: p.name.trim() || 'Untitled',
    width: Math.round(p.width),
    height: Math.round(p.height),
    background: p.background,
    slides: p.slides && p.slides > 1 ? p.slides : null,
    post: p.post ?? null,
    frames: p.frames.map((f) => ({
      id: f.id, x: f.x, y: f.y, width: f.width, height: f.height, rotation: f.rotation,
      // What the AI read in a photo is saved with the photo (saveAnnotation), not with each design.
      photo: f.photo ? { photoId: f.photo.id ?? uploadedIds.get(f.photo.uri) ?? '', width: Math.round(f.photo.width), height: Math.round(f.photo.height) } : null,
      ...(f.text ? { text: f.text } : {}),
    })),
  };
}

/**
 * A design as the app holds it, with each photo's thumb size downloaded for the Home cards; the preview
 * is downloaded when the design is opened (loadPreviews). A photo whose size can't be downloaded (its
 * sizes failed, or the connection dropped) shows as an empty spot; the error goes to onPhotoError.
 */
async function toProject(d: Design, onPhotoError: (e: ApiError) => void): Promise<Project> {
  const frames = await Promise.all(d.frames.map(async (f) => {
    let photo: Photo | null = null;
    if (f.photo) {
      const thumb = await photoUri(f.photo.photoId, 'thumb').catch((e: unknown) => {
        onPhotoError(asApiError(e));
        return null;
      });
      photo = { id: f.photo.photoId, uri: '', ...(thumb ? { thumbUri: thumb } : {}), width: f.photo.width, height: f.photo.height, ...(f.photo.description ? { description: f.photo.description } : {}), ...(f.photo.tags ? { tags: f.photo.tags } : {}) };
    }
    return { id: f.id, x: f.x, y: f.y, width: f.width, height: f.height, rotation: f.rotation, photo, ...(f.text ? { text: f.text } : {}) };
  }));
  return { id: d.id, name: d.name, width: d.width, height: d.height, background: d.background, ...(d.slides ? { slides: d.slides } : {}), ...(d.post ? { post: d.post } : {}), frames };
}

/** The preview of each server photo in an opened design, by photo id (those not ready yet are left out). */
export async function loadPreviews(p: Project, onPhotoError: (e: ApiError) => void): Promise<Record<string, string>> {
  const ids = [...new Set(p.frames.flatMap((f) => (f.photo?.id && !f.photo.uri ? [f.photo.id] : [])))];
  const out: Record<string, string> = {};
  await Promise.all(ids.map(async (id) => {
    try {
      const uri = await photoUri(id, 'preview');
      if (uri) out[id] = uri;
    } catch (e) {
      onPhotoError(asApiError(e));
    }
  }));
  return out;
}

function remember(d: Design) {
  synced.set(d.id, { version: d.version, json: '', deleted: !!d.deletedAt });
}

/** The account's designs, newest first, with each photo's preview downloaded to the cache. */
export async function loadDesigns(onPhotoError: (e: ApiError) => void): Promise<Project[]> {
  const { designs } = await api('GET', '/designs', { schema: DesignsResponse });
  synced.clear();
  const projects = await Promise.all(designs.map(async (d) => {
    const p = await toProject(d, onPhotoError);
    remember(d);
    synced.get(d.id)!.json = JSON.stringify(toInput(p));
    return p;
  }));
  return projects;
}

/** One design as the server has it now (after a change on another device). */
export async function fetchDesign(id: string, onPhotoError: (e: ApiError) => void): Promise<Project> {
  const d = await api('GET', `/designs/${id}`, { schema: Design });
  const p = await toProject(d, onPhotoError);
  remember(d);
  synced.get(d.id)!.json = JSON.stringify(toInput(p));
  return p;
}

export const knownVersion = (id: string) => synced.get(id)?.version ?? 0;

async function save(p: Project) {
  // Photos picked on this phone go up first; the design refers to them by id.
  for (const f of p.frames) {
    if (f.photo && !f.photo.id && !uploadedIds.has(f.photo.uri)) uploadedIds.set(f.photo.uri, await uploadPhoto(f.photo.uri));
  }
  const input = toInput(p);
  const json = JSON.stringify(input);
  const s = synced.get(p.id);
  if (s && !s.deleted && s.json === json) return;
  if (s?.deleted) {
    const back = await api('POST', `/designs/${p.id}/restore`, { schema: Design });
    remember(back);
  }
  const saved = await api('PUT', `/designs/${p.id}`, { body: { baseVersion: synced.get(p.id)?.version ?? 0, design: input }, schema: Design });
  synced.set(p.id, { version: saved.version, json, deleted: false });
}

async function remove(id: string) {
  const s = synced.get(id);
  if (!s || s.deleted) return;
  const d = await api('DELETE', `/designs/${id}`, { schema: Design });
  synced.set(id, { ...s, version: d.version, deleted: true });
}

let chain: Promise<void> = Promise.resolve();

/**
 * Brings the server in line with the list on screen: saves what changed, deletes what was
 * removed, restores what came back (Undo). Runs one sync at a time, in order. Errors go to
 * `onError`; a design changed on another device is never overwritten.
 */
export function syncDesigns(list: Project[], onError: (e: ApiError) => void): Promise<void> {
  chain = chain.then(async () => {
    const ids = new Set(list.map((p) => p.id));
    for (const p of list) {
      try { await save(p); } catch (e) { onError(asApiError(e)); }
    }
    for (const [id, s] of synced) {
      if (!ids.has(id) && !s.deleted) {
        try { await remove(id); } catch (e) { onError(asApiError(e)); }
      }
    }
  });
  return chain;
}

/** Deleted on another device: nothing to send for it here. */
export function markDeleted(id: string) {
  const s = synced.get(id);
  if (s) synced.set(id, { ...s, deleted: true });
}

/** Sign-out: forget the account's designs. */
export function forgetDesigns() {
  synced.clear();
  uploadedIds.clear();
}
