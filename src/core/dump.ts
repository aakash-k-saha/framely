import type { Command } from './commands';
import { newId } from './ids';
import { generatedLayout } from './layout';
import type { AiService } from './ai';
import type { Editor } from './store';
import type { Photo, Project } from './types';

/**
 * Photo dump generator: "make a photo dump from my weekend". Gathers photos from a stretch of
 * time (or ones the person picks), keeps up to 10 spread across it, drops near-duplicates
 * from bursts, and lays them out as loose prints with a hand-written title. All on the phone.
 */
export const DUMP_MAX = 10;
export const DUMP_MIN = 2;
export type DumpRange = 'weekend' | 'week' | 'month';
export const DUMP_RANGES: DumpRange[] = ['weekend', 'week', 'month'];

export interface TimedPhoto extends Photo {
  /** When it was taken, in ms since 1970. */
  time: number;
}

const DAY = 24 * 60 * 60 * 1000;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The time span for a range, in local time. "weekend" is the latest Saturday and Sunday (this one if it is the weekend now). */
export function dumpSpan(range: DumpRange, now = new Date()): { from: number; to: number; label: string; title: string } {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (range === 'weekend') {
    const dow = now.getDay(); // 0 Sunday ... 6 Saturday
    const back = dow === 6 ? 0 : dow === 0 ? 1 : dow + 1; // days back to the latest Saturday
    const sat = midnight - back * DAY;
    return { from: sat, to: Math.min(sat + 2 * DAY, now.getTime()), label: 'This weekend', title: 'weekend dump' };
  }
  if (range === 'week') return { from: midnight - 6 * DAY, to: now.getTime(), label: 'Last 7 days', title: 'this week' };
  return { from: new Date(now.getFullYear(), now.getMonth(), 1).getTime(), to: now.getTime(), label: 'This month', title: `${MONTHS[now.getMonth()].toLowerCase()} dump` };
}

/**
 * Up to `max` photos spread evenly over time, oldest first. Photos taken within `burstMs` of
 * the one before are treated as the same moment, and only one of them is kept.
 */
export function pickForDump<T extends { time: number }>(items: T[], max = DUMP_MAX, burstMs = 20_000): T[] {
  const sorted = [...items].sort((a, b) => a.time - b.time);
  const moments: T[] = [];
  for (const it of sorted) {
    const last = moments[moments.length - 1];
    if (last && it.time - last.time < burstMs) continue;
    moments.push(it);
  }
  if (moments.length <= max) return moments;
  return Array.from({ length: max }, (_, i) => moments[Math.round(((i + 0.5) * moments.length) / max - 0.5)]);
}

/** "make a photo dump from my weekend" → 'weekend'; "dump of this month" → 'month'. null if not a dump request. */
export function dumpRequest(message: string): DumpRange | null {
  const t = message.toLowerCase();
  if (!/\bdump\b/.test(t)) return null;
  if (/\bmonth\b/.test(t)) return 'month';
  if (/\b(week|7 days|seven days)\b/.test(t) && !/\bweekend\b/.test(t)) return 'week';
  return 'weekend';
}

/**
 * The commands that turn a design into a photo dump: every photo and empty frame goes, the
 * new photos go in as tilted prints, and a title goes on top. Text boxes stay. One undo step.
 */
export function dumpCommands(p: Project, photos: Photo[], title: string): Command[] {
  const list = photos.slice(0, DUMP_MAX);
  const tpl = generatedLayout(p, Math.max(1, list.length), 'dump');
  const sx = p.width / tpl.width;
  const sy = p.height / tpl.height;
  const cmds: Command[] = p.frames.filter((f) => !f.text).map((f) => ({ type: 'delete', id: f.id }) as Command);
  cmds.push({ type: 'set_background', color: tpl.background });
  list.forEach((photo, i) => {
    const s = tpl.slots[i];
    // Fit the print to the photo's own shape inside its slot, so nothing important is cropped away.
    const r = photo.width / Math.max(1, photo.height);
    const w = Math.min(s.w * sx, s.h * sy * r);
    const h = w / r;
    cmds.push({ type: 'add_frame', id: newId('f'), photo, x: Math.round(s.x * sx), y: Math.round(s.y * sy), width: Math.round(w), height: Math.round(h), rotation: s.r ?? 0 } as Command);
  });
  if (title && !p.frames.some((f) => f.text)) {
    cmds.push({ type: 'add_text', id: newId('t'), content: title, font: 'hand', size: Math.round(p.width * 0.085), color: '#1C1C1E', x: Math.round(p.width / 2), y: Math.round(p.height * 0.085), width: Math.round(p.width * 0.8), align: 'center' });
  }
  return cmds;
}

/**
 * Writes the post caption for a finished dump in the background (no undo step), from what the photos
 * show. Throws the AI's error for the caller to show: the dump itself is already made.
 */
export async function captionDump(editor: Editor, ai: AiService, title: string): Promise<void> {
  const photos = editor.project.frames.flatMap((f) => (f.photo ? [f.photo] : []));
  if (!photos.length) return;
  const notes = photos.map((p) => [p.description, p.tags?.join(', ')].filter(Boolean).join(' · ')).filter(Boolean);
  const cap = await ai.writeCaption({ photoUris: photos.slice(0, 4).map((p) => p.uri), prompt: `Write a caption for a casual Instagram photo dump: ${title}`, notes });
  if (cap.caption) editor.setPostQuietly({ caption: cap.caption, hashtags: cap.hashtags });
}

/** "weekend dump" → "Weekend dump", for the design's name. */
export const dumpName = (title: string) => title.charAt(0).toUpperCase() + title.slice(1);
