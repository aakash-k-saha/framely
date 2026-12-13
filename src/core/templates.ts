import { newId } from './ids';
import { estimateTextHeight } from './executor';
import { newProject } from './store';
import type { FontId, Frame, Project, TextContent } from './types';

/**
 * Collage templates: layouts of empty frames (and sometimes a title). They come from the content
 * release (src/core/content.ts, PRD 7.4); the app builds none. The geometry helpers below are used
 * by the generated layouts (layout.ts), which are code, not content.
 */
export type TemplateFormat = 'portrait' | 'square' | 'story';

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
