import { cols, rows, slot, type R, type Template, type TemplateFormat } from './templates';

/**
 * Trend packs: seasonal templates that ship inside the app ahead of time. Each pack stays
 * hidden until its start date, shows in "Trending" while it runs, then moves to "Seasonal".
 * There is no server: an app update adds the next few months of packs. All free.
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
export const livePacks = (now = Date.now(), packs = TREND_PACKS) => packs.filter((p) => packStatus(p, now) === 'live').sort((a, b) => packEnd(a) - packEnd(b));
/** Packs that have ended (Seasonal), newest first. */
export const pastPacks = (now = Date.now(), packs = TREND_PACKS) => packs.filter((p) => packStatus(p, now) === 'past').sort((a, b) => packEnd(b) - packEnd(a));
/** Packs not yet shown, for the start-day notifications. */
export const upcomingPacks = (now = Date.now(), packs = TREND_PACKS) => packs.filter((p) => packStatus(p, now) === 'upcoming');

/** "Ends Jan 7" / "Ends today". */
export function endsLabel(p: TrendPack, now = Date.now()): string {
  const end = new Date(packEnd(p));
  const today = new Date(now);
  if (end.toDateString() === today.toDateString()) return 'Ends today';
  const M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `Until ${M[end.getMonth()]} ${end.getDate()}`;
}

// ---- The packs ---------------------------------------------------------------------------

const SIZE: Record<TemplateFormat, [number, number]> = { portrait: [1080, 1350], square: [1080, 1080], story: [1080, 1920] };
const G = 16;
type T = Template['texts'][number];
function tpl(id: string, name: string, format: TemplateFormat, background: string, boxes: (W: number, H: number) => { slots: Template['slots']; texts: T[] }): Template {
  const [W, H] = SIZE[format];
  return { id, name, format, width: W, height: H, background, ...boxes(W, H) };
}
const grid = (box: R, perRow: number[]) => rows(box, perRow.map(() => 1), G).flatMap((r, i) => cols(r, Array(perRow[i]).fill(1), G)).map((c) => slot(c));
const prints = (cells: R[], tilt: number[]) => cells.map(([l, t, w, h], i) => slot([l + w * 0.06, t + h * 0.06, w * 0.88, h * 0.88], tilt[i % tilt.length]));

export const TREND_PACKS: TrendPack[] = [
  {
    id: 'diwali-2026', name: 'Diwali', blurb: 'Lights, sweets and family.', from: '2026-10-28', to: '2026-11-15',
    templates: [
      tpl('diwali-glow', 'Diya glow', 'portrait', '#2A0E3B', (W, H) => ({
        slots: [slot([60, 300, W - 120, 620]), ...cols([60, 300 + 620 + G, W - 120, H - 300 - 620 - G - 60], [1, 1], G).map((c) => slot(c))],
        texts: [{ content: 'happy diwali', font: 'hand', size: 104, color: '#F7A81B', y: 150 }, { content: 'festival of lights', font: 'modern', size: 30, color: '#F3D9A4', y: 238 }],
      })),
      tpl('diwali-story', 'Rangoli story', 'story', '#3B0D1F', (W, H) => ({
        slots: prints(rows([70, 380, W - 140, H - 520], [1, 1, 1], G).flatMap((r) => [r]), [-3, 2, -2]),
        texts: [{ content: 'shubh deepavali', font: 'editorial', size: 84, color: '#F7A81B', y: 220 }],
      })),
    ],
  },
  {
    id: 'year-2026', name: '2026 in photos', blurb: 'Your year, in nine frames.', from: '2026-12-01', to: '2027-01-15',
    templates: [
      tpl('year-nine', 'Nine of 2026', 'portrait', '#141416', (W, H) => ({
        slots: grid([60, 250, W - 120, H - 310], [3, 3, 3]),
        texts: [{ content: '2026', font: 'display', size: 150, color: '#FFFFFF', y: 135 }],
      })),
      tpl('year-story', 'Year recap story', 'story', '#F4F1EC', (W, H) => ({
        slots: grid([60, 360, W - 120, H - 520], [2, 3, 2]),
        texts: [{ content: 'my 2026\nin photos', font: 'editorial', size: 92, color: '#141416', y: 200 }, { content: 'the highlights', font: 'hand', size: 58, color: '#FF6A1F', y: H - 90 }],
      })),
    ],
  },
  {
    id: 'christmas-2026', name: 'Merry & bright', blurb: 'Cosy frames for the holidays.', from: '2026-12-10', to: '2026-12-27',
    templates: [
      tpl('xmas-prints', 'Polaroid tree', 'portrait', '#B3261E', (W, H) => ({
        slots: prints(rows([70, 280, W - 140, H - 340], [1, 1], G).flatMap((r) => cols(r, [1, 1], G)), [-4, 3, 2, -3]),
        texts: [{ content: 'merry & bright', font: 'hand', size: 110, color: '#FFF4E6', y: 150 }],
      })),
      tpl('xmas-square', 'Holiday square', 'square', '#0F3D2E', (W, H) => ({
        slots: [slot([60, 230, W * 0.58, H - 290]), ...rows([60 + W * 0.58 + G, 230, W - 120 - W * 0.58 - G, H - 290], [1, 1], G).map((c) => slot(c))],
        texts: [{ content: 'happy holidays', font: 'editorial', size: 88, color: '#F3E3C3', y: 120 }],
      })),
    ],
  },
  {
    id: 'newyear-2027', name: 'Hello 2027', blurb: 'Ring it in.', from: '2026-12-26', to: '2027-01-08',
    templates: [
      tpl('ny-gold', 'Gold countdown', 'portrait', '#10131F', (W, H) => ({
        slots: [slot([60, 320, W - 120, 640]), ...cols([60, 320 + 640 + G, W - 120, H - 320 - 640 - G - 60], [1, 1, 1], G).map((c) => slot(c))],
        texts: [{ content: 'hello 2027', font: 'display', size: 150, color: '#F2C14E', y: 170 }],
      })),
      tpl('ny-story', 'Resolutions story', 'story', '#F2C14E', (W, H) => ({
        slots: prints(rows([80, 420, W - 160, H - 560], [1, 1], G), [-2, 3]),
        texts: [{ content: 'new year,\nnew frames', font: 'editorial', size: 96, color: '#10131F', y: 230 }],
      })),
    ],
  },
  {
    id: 'valentines-2027', name: "Valentine's", blurb: 'For your favourite person.', from: '2027-02-01', to: '2027-02-15',
    templates: [
      tpl('val-pair', 'Two of us', 'portrait', '#F9D5DC', (W, H) => ({
        slots: prints(cols([60, 300, W - 120, H - 420], [1, 1], G), [-4, 4]),
        texts: [{ content: 'be mine', font: 'hand', size: 130, color: '#C2185B', y: 160 }, { content: 'xoxo', font: 'hand', size: 60, color: '#C2185B', y: H - 70 }],
      })),
    ],
  },
  {
    id: 'holi-2027', name: 'Holi', blurb: 'All the colours.', from: '2027-03-12', to: '2027-03-26',
    templates: [
      tpl('holi-burst', 'Colour burst', 'portrait', '#FFE14D', (W, H) => ({
        slots: prints(rows([60, 260, W - 120, H - 320], [1, 1], G).flatMap((r, i) => cols(r, i ? [1, 1] : [1, 1, 1], G)), [-5, 3, -2, 4, -3]),
        texts: [{ content: 'happy holi', font: 'display', size: 140, color: '#E91E63', y: 140 }],
      })),
    ],
  },
];
