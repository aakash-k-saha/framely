import { cols, rows, slot, TEMPLATE_FORMATS, TEMPLATES, type R, type Slot, type Template } from './templates';
import { carouselLayout, isCarousel } from './carousel';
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
export const MAX_LAYOUT_PHOTOS = 10;

export interface LayoutRequest {
  type: 'apply_layout';
  /** How many photos the layout holds. Defaults to the photos on the canvas. */
  count?: number;
  style?: LayoutStyle;
  /** Frame ids in the order they should fill the slots (first = largest or first slot). Others follow in reading order. */
  order?: string[];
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

/** Photos per row for the bigger layouts (7 to 10), which have no hand-made template. */
const ROWS: Record<number, number[]> = { 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3], 10: [3, 4, 3] };
const ROWS_TALL: Record<number, number[]> = { 7: [2, 1, 2, 2], 8: [2, 2, 2, 2], 9: [3, 3, 3], 10: [2, 3, 3, 2] };

/** Deterministic wobble in [-1, 1] for slot i, so a layout looks hand-placed but is stable. */
const wobble = (i: number) => Math.sin(i * 12.9898 + 4.1414) * 0.5 + Math.sin(i * 3.7) * 0.5;

/** A generated layout of rows of photos, for any count. Used for 7 to 10 photos and for photo dumps. */
export function generatedLayout(p: Pick<Project, 'width' | 'height'>, count: number, style: LayoutStyle | 'dump' = 'grid'): Template {
  const W = p.width;
  const H = p.height;
  const tall = H / W > 1.5;
  const g = 16;
  let slots: Slot[];
  if (style === 'dump' || style === 'collage') {
    // Loose prints: a grid with wide margins, each print smaller than its cell, nudged and tilted.
    const perRow = count <= 4 ? [2, 2].slice(0, Math.ceil(count / 2)) : (tall ? ROWS_TALL : ROWS)[count] ?? splitRows(count, tall ? 2 : 3);
    const fixed = fitCounts(perRow, count);
    const m = Math.round(Math.min(W, H) * 0.07);
    const top = style === 'dump' ? Math.round(H * 0.16) : m;
    const cells = rows([m, top, W - 2 * m, H - top - m], fixed.map(() => 1), g).flatMap((r, ri) => cols(r, Array(fixed[ri]).fill(1), g));
    slots = cells.map(([l, t, w, h], i) => {
      const k = 0.86 + 0.06 * wobble(i + 3);
      const cw = w * k;
      const ch = h * k;
      return slot([l + (w - cw) / 2 + wobble(i) * w * 0.05, t + (h - ch) / 2 + wobble(i + 7) * h * 0.05, cw, ch], Math.round(wobble(i + 11) * 6));
    });
  } else if (style === 'hero') {
    const rest = count - 1;
    const restRows = splitRows(rest, tall ? 2 : 3);
    const [heroBox, restBox] = rows([0, 0, W, H], [1.4, restRows.length], g);
    const cells = rows(restBox, restRows.map(() => 1), g).flatMap((r, ri) => cols(r, Array(restRows[ri]).fill(1), g));
    slots = [slot(heroBox), ...cells.map((c) => slot(c))];
  } else {
    const perRow = fitCounts((tall ? ROWS_TALL : ROWS)[count] ?? splitRows(count, tall ? 2 : 3), count);
    slots = rows([0, 0, W, H], perRow.map(() => 1), g).flatMap((r, ri) => cols(r, Array(perRow[ri]).fill(1), g)).map((c) => slot(c));
  }
  return { id: `gen-${style}-${count}`, name: style === 'dump' ? 'Photo dump' : style === 'hero' ? `Hero + ${count - 1}` : style === 'collage' ? `Collage of ${count}` : `Grid of ${count}`, format: 'portrait', width: W, height: H, background: style === 'dump' ? '#EFEBE4' : '#FFFFFF', slots, texts: [] };
}

/** Rows of at most `max` photos, as even as possible. */
function splitRows(count: number, max: number): number[] {
  const n = Math.max(1, Math.ceil(count / max));
  return Array.from({ length: n }, (_, i) => Math.floor(count / n) + (i < count % n ? 1 : 0));
}
const fitCounts = (perRow: number[], count: number) => (perRow.reduce((a, b) => a + b, 0) === count ? perRow : splitRows(count, 3));

export function pickLayout(p: Pick<Project, 'width' | 'height' | 'slides'>, count: number, style: LayoutStyle = 'grid'): Template | null {
  if (isCarousel(p)) return carouselLayout(p, count, style);
  if (count > 6 || (style === 'collage' && count > 3)) return generatedLayout(p, count, style);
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
  if (req.order !== undefined && (!Array.isArray(req.order) || req.order.some((id) => typeof id !== 'string'))) return { error: 'order must be a list of frame ids' };
  const tpl = pickLayout(p, count, req.style);
  if (!tpl) return { error: `no layout for ${count} photos` };

  const sx = p.width / tpl.width;
  const sy = p.height / tpl.height;
  const slots = tpl.slots.map((s) => ({ x: Math.round(s.x * sx), y: Math.round(s.y * sy), w: Math.round(s.w * sx), h: Math.round(s.h * sy), r: s.r ?? 0 }));
  // Photos first, in reading order; empty frames after them, so empties are the first to go.
  // A carousel reads left to right, slide by slide.
  const order = (fs: Frame[]) => (isCarousel(p) ? [...fs].sort((a, b) => a.x - b.x) : readingOrder(fs, p.height));
  const byReading = [...order(boxes.filter((f) => f.photo)), ...order(boxes.filter((f) => !f.photo))];
  const wanted = (req.order ?? []).map((id) => boxes.find((f) => f.id === id)).filter((f): f is Frame => !!f);
  const ordered = [...new Set([...wanted, ...byReading])];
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
