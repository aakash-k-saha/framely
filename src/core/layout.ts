import { TEMPLATE_FORMATS, TEMPLATES, type Template } from './templates';
import type { Frame, Project } from './types';

/**
 * "Make it a 3-photo grid": the assistant asks for a layout by photo count and style, and core
 * turns that into ordinary move / resize / rotate / add / delete commands using the templates,
 * so the whole change is one undo step and goes through the usual validation.
 *
 * The rule for photos and slots:
 * - Photos fill the slots in reading order (top to bottom, then left to right), so the
 *   arrangement keeps the order the person sees.
 * - Fewer photos than slots: the rest of the slots become empty frames to tap and fill.
 * - More photos than slots: the extra ones are taken off the canvas in the same step (empty
 *   frames go first), and the reply names them, so one Undo brings them all back.
 * - Text boxes are never moved or removed by a layout.
 */
export const LAYOUT_STYLES = ['grid', 'hero', 'columns', 'rows', 'collage'] as const;
export type LayoutStyle = (typeof LAYOUT_STYLES)[number];
export const MAX_LAYOUT_PHOTOS = 6;

export interface LayoutRequest {
  type: 'apply_layout';
  /** How many photos the layout holds. Defaults to the photos on the canvas. */
  count?: number;
  style?: LayoutStyle;
}

const PREFERENCE: Record<LayoutStyle, string[]> = {
  grid: ['single', 'duo-v', 'strips', 'grid4', 'mosaic5', 'grid6', 'trio-l'],
  hero: ['single', 'duo-v', 'trio-l', 'trio-t', 'hero3', 'mosaic5', 'grid6'],
  columns: ['single', 'duo-v', 'strips', 'grid4', 'mosaic5', 'grid6'],
  rows: ['single', 'duo-h', 'strips', 'trio-t', 'hero3', 'grid4', 'mosaic5', 'grid6'],
  collage: ['single', 'duo-v', 'scatter', 'grid4', 'mosaic5', 'grid6'],
};

/** The template family closest to the canvas's shape. */
function formatFor(p: Pick<Project, 'width' | 'height'>) {
  const r = p.height / p.width;
  return TEMPLATE_FORMATS.reduce((a, b) => (Math.abs(b.height / b.width - r) < Math.abs(a.height / a.width - r) ? b : a));
}

export function pickLayout(p: Pick<Project, 'width' | 'height'>, count: number, style: LayoutStyle = 'grid'): Template | null {
  const list = TEMPLATES[formatFor(p).id].filter((t) => t.slots.length === count && !t.texts.length);
  const want = (id: string) => list.find((t) => t.id.endsWith(`-${id}`));
  for (const id of PREFERENCE[style]) {
    const t = want(id);
    if (t) return t;
  }
  return list[0] ?? null;
}

/** Frames in the order a person reads them: by row (a band of 15% of the height), then left to right. */
export function readingOrder(frames: Frame[], height: number): Frame[] {
  const band = height * 0.15;
  return [...frames].sort((a, b) => Math.round(a.y / band) - Math.round(b.y / band) || a.x - b.x);
}

export function isLayoutRequest(c: unknown): c is LayoutRequest {
  return !!c && typeof c === 'object' && (c as { type?: unknown }).type === 'apply_layout';
}

/** Expands one layout request against the project. */
export function expandLayout(p: Project, req: LayoutRequest): { commands: unknown[]; note: string } | { error: string } {
  const boxes = p.frames.filter((f) => !f.text);
  const photos = boxes.filter((f) => f.photo).length;
  const count = req.count ?? Math.max(1, Math.min(photos || boxes.length, MAX_LAYOUT_PHOTOS));
  if (!Number.isInteger(count) || count < 1 || count > MAX_LAYOUT_PHOTOS) return { error: `layouts hold 1 to ${MAX_LAYOUT_PHOTOS} photos` };
  if (req.style !== undefined && !LAYOUT_STYLES.includes(req.style)) return { error: `style must be one of ${LAYOUT_STYLES.join(', ')}` };
  const tpl = pickLayout(p, count, req.style);
  if (!tpl) return { error: `no layout for ${count} photos` };

  const sx = p.width / tpl.width;
  const sy = p.height / tpl.height;
  const slots = tpl.slots.map((s) => ({ x: Math.round(s.x * sx), y: Math.round(s.y * sy), w: Math.round(s.w * sx), h: Math.round(s.h * sy), r: s.r ?? 0 }));
  // Photos first, in reading order; empty frames after them, so empties are the first to go.
  const ordered = [...readingOrder(boxes.filter((f) => f.photo), p.height), ...readingOrder(boxes.filter((f) => !f.photo), p.height)];
  const numberOf = new Map(p.frames.map((f, i) => [f.id, i + 1]));

  const commands: unknown[] = [];
  slots.forEach((s, i) => {
    const f = ordered[i];
    if (f) {
      commands.push({ type: 'resize', id: f.id, width: s.w, height: s.h }, { type: 'move', id: f.id, x: s.x, y: s.y }, { type: 'rotate', id: f.id, degrees: s.r });
    } else {
      commands.push({ type: 'add_frame', x: s.x, y: s.y, width: s.w, height: s.h, rotation: s.r });
    }
  });
  const extra = ordered.slice(slots.length);
  extra.forEach((f) => commands.push({ type: 'delete', id: f.id }));
  // Keep text boxes on top of the new arrangement.
  p.frames.filter((f) => f.text).forEach((f) => commands.push({ type: 'reorder', id: f.id, to: 'front' }));

  const parts = [`Arranged as “${tpl.name}”.`];
  const removedPhotos = extra.filter((f) => f.photo);
  const removedEmpty = extra.length - removedPhotos.length;
  if (removedPhotos.length) {
    const names = removedPhotos.map((f) => `photo ${numberOf.get(f.id)}`).join(', ');
    parts.push(`It holds ${count}, so I took ${removedPhotos.length === 1 ? 'the extra photo' : `the ${removedPhotos.length} extra photos`} off the canvas (${names}). Tap Undo to bring ${removedPhotos.length === 1 ? 'it' : 'them'} back.`);
  } else if (removedEmpty) {
    parts.push(`Removed ${removedEmpty === 1 ? 'an empty frame' : `${removedEmpty} empty frames`}.`);
  }
  const empties = Math.max(0, slots.length - ordered.filter((f) => f.photo).length);
  if (empties) parts.push(`Tap the empty ${empties === 1 ? 'frame' : 'frames'} to add photos.`);
  return { commands, note: parts.join(' ') };
}

/** Replaces layout requests in a batch with plain commands. Notes describe what happened. */
export function expandMacros(p: Project, input: unknown[]): { commands: unknown[]; notes: string[]; errors: string[] } {
  const commands: unknown[] = [];
  const notes: string[] = [];
  const errors: string[] = [];
  for (const c of input) {
    if (!isLayoutRequest(c)) {
      commands.push(c);
      continue;
    }
    const r = expandLayout(p, c);
    if ('error' in r) errors.push(`apply_layout: ${r.error}`);
    else {
      commands.push(...r.commands);
      notes.push(r.note);
    }
  }
  return { commands, notes, errors };
}
