import { newId } from './ids';
import { estimateTextHeight } from './executor';
import { newProject } from './store';
import type { FontId, Frame, Project, TextContent } from './types';

/**
 * Collage templates: layouts of empty frames (and sometimes a title) for each format.
 * Rects are in canvas pixels, computed from the format so gutters stay even.
 */
export type TemplateFormat = 'portrait' | 'square' | 'story';

export const TEMPLATE_FORMATS: { id: TemplateFormat; label: string; width: number; height: number }[] = [
  { id: 'portrait', label: 'Post 4:5', width: 1080, height: 1350 },
  { id: 'square', label: 'Square 1:1', width: 1080, height: 1080 },
  { id: 'story', label: 'Story 9:16', width: 1080, height: 1920 },
];

export interface Slot {
  x: number;
  y: number;
  w: number;
  h: number;
  r?: number;
}
export interface TemplateText {
  content: string;
  font: FontId;
  size: number;
  color: string;
  /** Centre y. */
  y: number;
  x?: number;
  width?: number;
  align?: TextContent['align'];
}
export interface Template {
  id: string;
  name: string;
  format: TemplateFormat;
  width: number;
  height: number;
  background: string;
  slots: Slot[];
  texts: TemplateText[];
}

export type R = [number, number, number, number]; // left, top, width, height

/** Splits a box into columns (weights) with a gap. */
export const cols = ([l, t, w, h]: R, weights: number[], gap: number): R[] => {
  const sum = weights.reduce((a, b) => a + b, 0);
  const free = w - gap * (weights.length - 1);
  let x = l;
  return weights.map((k) => {
    const cw = (free * k) / sum;
    const r: R = [x, t, cw, h];
    x += cw + gap;
    return r;
  });
};
export const rows = ([l, t, w, h]: R, weights: number[], gap: number): R[] =>
  cols([t, l, h, w], weights, gap).map(([y, x, hh, ww]) => [x, y, ww, hh]);
export const slot = ([l, t, w, h]: R, r = 0): Slot => ({ x: Math.round(l + w / 2), y: Math.round(t + h / 2), w: Math.round(w), h: Math.round(h), r });

function build(format: TemplateFormat): Template[] {
  const { width: W, height: H } = TEMPLATE_FORMATS.find((f) => f.id === format)!;
  const g = 16; // gutter
  const m = 48; // margin for framed layouts
  const full: R = [0, 0, W, H];
  const inset: R = [m, m, W - 2 * m, H - 2 * m];
  const tall = H / W > 1.5;
  const t = (id: string, name: string, slots: Slot[], extra: Partial<Template> = {}): Template => ({
    id: `${format}-${id}`, name, format, width: W, height: H, background: '#FFFFFF', slots, texts: [], ...extra,
  });
  const title = (content: string, y: number, font: FontId = 'display', size = 120, color = '#111113'): TemplateText => ({ content, font, size, color, y });

  const list: Template[] = [
    t('single', 'Full bleed', [slot(full)]),
    t('matte', 'Gallery matte', [slot([m * 1.5, m * 1.5, W - m * 3, H - m * 5])], { background: '#F4F1EC', texts: [title('Untitled, 2026', H - m * 1.9, 'editorial', 44, '#3A3A3F')] }),
    t('duo-v', 'Side by side', cols(tall ? inset : full, [1, 1], g).map((r) => slot(r))),
    t('duo-h', 'Stacked pair', rows(full, [1, 1], g).map((r) => slot(r))),
    t('trio-l', 'Hero + two', (() => { const [a, b] = cols(full, [3, 2], g); return [slot(a), ...rows(b, [1, 1], g).map((r) => slot(r))]; })()),
    t('trio-t', 'Top hero', (() => { const [a, b] = rows(full, [tall ? 3 : 2, 2], g); return [slot(a), ...cols(b, [1, 1], g).map((r) => slot(r))]; })()),
    t('strips', tall ? 'Three rows' : 'Three columns', (tall ? rows(full, [1, 1, 1], g) : cols(full, [1, 1, 1], g)).map((r) => slot(r))),
    t('grid4', 'Grid of four', rows(full, [1, 1], g).flatMap((r) => cols(r, [1, 1], g)).map((r) => slot(r))),
    t('hero3', 'Hero + strip', (() => { const [a, b] = rows(full, [tall ? 4 : 3, 1.3], g); return [slot(a), ...cols(b, [1, 1, 1], g).map((r) => slot(r))]; })()),
    t('mosaic5', 'Mosaic of five', (() => { const [a, b] = rows(full, [1, 1], g); return [...cols(a, [1, 1], g), ...cols(b, [1, 1, 1], g)].map((r) => slot(r)); })()),
    t('grid6', 'Contact sheet', (tall ? rows(full, [1, 1, 1], g).flatMap((r) => cols(r, [1, 1], g)) : rows(full, [1, 1], g).flatMap((r) => cols(r, [1, 1, 1], g))).map((r) => slot(r))),
    t('scatter', 'Scattered prints', [
      slot([W * 0.08, H * 0.1, W * 0.5, H * (tall ? 0.3 : 0.42)], -6),
      slot([W * 0.44, H * (tall ? 0.33 : 0.3), W * 0.48, H * (tall ? 0.28 : 0.4)], 5),
      slot([W * 0.12, H * (tall ? 0.58 : 0.56), W * 0.46, H * (tall ? 0.28 : 0.38)], -2),
    ], { background: '#EFEBE4' }),
    t('editorial', 'Editorial cover', [slot([m, H * (tall ? 0.22 : 0.26), W - 2 * m, H * (tall ? 0.62 : 0.66)])], {
      background: '#F4F1EC',
      texts: [title('Weekend\nnotes', H * (tall ? 0.12 : 0.13), 'editorial', tall ? 120 : 96, '#111113')],
    }),
    t('poster', 'Bold poster', (() => { const [a] = rows(full, [tall ? 3.2 : 2.6, 1], 0); return [slot(a)]; })(), {
      background: '#111113',
      texts: [title('GOOD DAYS', H - (H / (tall ? 4.2 : 3.6)) / 2, 'display', tall ? 190 : 150, '#FFFFFF')],
    }),
  ];
  return list;
}

export const TEMPLATES: Record<TemplateFormat, Template[]> = {
  portrait: build('portrait'),
  square: build('square'),
  story: build('story'),
};

/** A new design from a template: empty frames to fill, plus any title text. */
export function projectFromTemplate(tpl: Template, name = tpl.name): Project {
  const p = newProject(tpl.width, tpl.height, name);
  const frames: Frame[] = tpl.slots.map((s) => ({ id: newId('f'), x: s.x, y: s.y, width: s.w, height: s.h, rotation: s.r ?? 0, photo: null }));
  const texts: Frame[] = tpl.texts.map((x) => {
    const text: TextContent = { content: x.content, font: x.font, size: x.size, color: x.color, align: x.align ?? 'center' };
    const width = x.width ?? Math.round(tpl.width * 0.86);
    return { id: newId('t'), x: x.x ?? tpl.width / 2, y: x.y, width, height: estimateTextHeight(text, width), rotation: 0, photo: null, text };
  });
  return { ...p, background: tpl.background, frames: [...frames, ...texts] };
}
