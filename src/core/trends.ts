import { coreContent } from './content';
import type { Template } from './templates';

/**
 * Trend packs: seasonal templates from the content release (PRD 7.4). Each pack stays hidden until
 * its start date, shows in "Trending" while it runs, then moves to "Seasonal". All free.
 */
export interface TrendPack {
  id: string;
  name: string;
  /** Short line under the name on Home and in the notification. */
  blurb: string;
  /** Local dates, inclusive: YYYY-MM-DD. */
  from: string;
  to: string;
  templates: Template[];
}

export type PackStatus = 'upcoming' | 'live' | 'past';

const day = (s: string, end = false) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, end ? 23 : 0, end ? 59 : 0, end ? 59 : 0).getTime();
};
export const packStart = (p: TrendPack) => day(p.from);
export const packEnd = (p: TrendPack) => day(p.to, true);

export function packStatus(p: TrendPack, now = Date.now()): PackStatus {
  return now < packStart(p) ? 'upcoming' : now > packEnd(p) ? 'past' : 'live';
}
/** Packs running now (Trending), soonest ending first. */
export const livePacks = (now = Date.now(), packs = coreContent().packs) => packs.filter((p) => packStatus(p, now) === 'live').sort((a, b) => packEnd(a) - packEnd(b));
/** Packs that have ended (Seasonal), newest first. */
export const pastPacks = (now = Date.now(), packs = coreContent().packs) => packs.filter((p) => packStatus(p, now) === 'past').sort((a, b) => packEnd(b) - packEnd(a));
/** Packs not yet shown, for the start-day notifications. */
export const upcomingPacks = (now = Date.now(), packs = coreContent().packs) => packs.filter((p) => packStatus(p, now) === 'upcoming');

/** "Ends Jan 7" / "Ends today". */
export function endsLabel(p: TrendPack, now = Date.now()): string {
  const end = new Date(packEnd(p));
  const today = new Date(now);
  if (end.toDateString() === today.toDateString()) return 'Ends today';
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `Until ${M[end.getMonth()]} ${end.getDate()}`;
}
