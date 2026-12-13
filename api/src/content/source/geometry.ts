import type { Template } from '@framely/shared';

/** Geometry helpers for writing templates: boxes are [left, top, width, height] in canvas pixels. */
export type R = [number, number, number, number];
export type Slot = Template['slots'][number];
export type TemplateFormat = Template['format'];
export type FontId = Template['texts'][number]['font'];

export const FORMATS: { id: TemplateFormat; label: string; width: number; height: number }[] = [
  { id: 'portrait', label: 'Post 4:5', width: 1080, height: 1350 },
  { id: 'square', label: 'Square 1:1', width: 1080, height: 1080 },
  { id: 'story', label: 'Story 9:16', width: 1080, height: 1920 },
];

/** One box per weight; a tuple, so `const [a, b] = cols(box, [3, 2], g)` is typed. */
export type Boxes<W extends readonly number[]> = { [K in keyof W]: R };

/** Splits a box into columns (weights) with a gap. */
export function cols<const W extends readonly number[]>([l, t, w, h]: R, weights: W, gap: number): Boxes<W> {
  const sum = weights.reduce((a, b) => a + b, 0);
  const free = w - gap * (weights.length - 1);
  let x = l;
  return weights.map((k) => {
    const cw = (free * k) / sum;
    const r: R = [x, t, cw, h];
    x += cw + gap;
    return r;
  }) as Boxes<W>;
}
export function rows<const W extends readonly number[]>([l, t, w, h]: R, weights: W, gap: number): Boxes<W> {
  return (cols([t, l, h, w], weights, gap) as R[]).map(([y, x, hh, ww]): R => [x, y, ww, hh]) as Boxes<W>;
}
export const slot = ([l, t, w, h]: R, r = 0): Slot => ({ x: Math.round(l + w / 2), y: Math.round(t + h / 2), w: Math.round(w), h: Math.round(h), r });
