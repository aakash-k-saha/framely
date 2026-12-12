import { dumpCommands, DUMP_MAX } from './dump';
import { applyCommands } from './executor';
import { newProject } from './store';
import type { Photo, Project } from './types';

/**
 * Monthly recap: on the morning of the 1st, last month's photos become a photo dump (the same
 * engine as 5.11), as a 9:16 story by default or a 4:5 post. Made once per month, on the
 * phone, and offered on Home for the first two weeks of the month.
 */
export const RECAP_DAYS = 14;
export const RECAP_MAX = DUMP_MAX;
export type RecapFormat = 'story' | 'post';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function recapFor(now = new Date()) {
  const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const to = new Date(now.getFullYear(), now.getMonth(), 1);
  const month = MONTHS[from.getMonth()];
  return {
    key: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}`,
    from: from.getTime(), to: to.getTime() - 1, month,
    title: `${month.toLowerCase()} in photos`, name: `${month} recap`,
  };
}

/** Time to make last month's recap: the 1st from 6:00, through the first two weeks, and not made yet. */
export function recapDue(now = new Date(), done?: string): boolean {
  const day = now.getDate();
  if (day > RECAP_DAYS || (day === 1 && now.getHours() < 6)) return false;
  return recapFor(now).key !== done;
}

export function recapProject(photos: Photo[], title: string, format: RecapFormat, name: string): Project {
  const p = newProject(1080, format === 'story' ? 1920 : 1350, name);
  return applyCommands(p, dumpCommands(p, photos, title));
}

/** Same photos and title, other size (story ↔ post), keeping the design's id and name. */
export function resizeRecap(p: Project, format: RecapFormat): Project {
  const photos = p.frames.flatMap((f) => (f.photo ? [f.photo] : []));
  const title = p.frames.find((f) => f.text)?.text?.content ?? '';
  return { ...recapProject(photos, title, format, p.name), id: p.id, post: p.post };
}
export const recapFormat = (p: Project): RecapFormat => (p.height > 1500 ? 'story' : 'post');
