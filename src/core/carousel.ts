import { cols, rows, slot, type R, type Slot, type Template } from './templates';
import { newDesignId } from './ids';
import { ratioLabel } from './sizes';
import type { Project } from './types';

/**
 * Seamless carousels: one wide canvas, N slides side by side (each 1080 px wide). Photos may
 * cross a seam, so swiping on Instagram reveals the rest of the picture on the next slide.
 * Export cuts the canvas into N images, one per slide, in order.
 */
export const CAROUSEL_MIN = 2;
export const CAROUSEL_MAX = 10;
export const SLIDE_WIDTH = 1080;
export type SlideShape = 'portrait' | 'square';
export const SLIDE_HEIGHT: Record<SlideShape, number> = { portrait: 1350, square: 1080 };

export const slideCount = (p: Pick<Project, 'slides'>) => Math.max(1, p.slides ?? 1);
export const isCarousel = (p: Pick<Project, 'slides'>) => slideCount(p) > 1;
export const slideWidth = (p: Pick<Project, 'width' | 'slides'>) => p.width / slideCount(p);
export const slideShape = (p: Pick<Project, 'height'>): SlideShape => (p.height <= 1200 ? 'square' : 'portrait');

/** x positions of the seams between slides (not the outer edges). */
export function seams(p: Pick<Project, 'width' | 'slides'>): number[] {
  const n = slideCount(p);
  const w = slideWidth(p);
  return Array.from({ length: n - 1 }, (_, i) => Math.round((i + 1) * w));
}

/** Which slide (0-based) a canvas x falls on. */
export const slideAt = (p: Pick<Project, 'width' | 'slides'>, x: number) =>
  Math.max(0, Math.min(slideCount(p) - 1, Math.floor(x / slideWidth(p))));

export function isValidSlides(count: unknown): count is number {
  return typeof count === 'number' && Number.isInteger(count) && count >= CAROUSEL_MIN && count <= CAROUSEL_MAX;
}

/** A new, empty carousel. */
export function newCarousel(slides: number, shape: SlideShape = 'portrait', name = 'Carousel'): Project {
  const n = Math.max(CAROUSEL_MIN, Math.min(CAROUSEL_MAX, Math.round(slides)));
  return { id: newDesignId(), name, width: n * SLIDE_WIDTH, height: SLIDE_HEIGHT[shape], background: '#ffffff', slides: n, frames: [] };
}

const wobble = (i: number) => Math.sin(i * 12.9898 + 4.1414) * 0.5 + Math.sin(i * 3.7) * 0.5;

/**
 * Layouts for a carousel. Slots are returned left to right, so photo order follows the swipe.
 * - 'grid', 'columns', 'rows' with many photos: a clean panorama grid across the whole strip
 *   whose columns do not line up with the seams, so tiles carry over from slide to slide.
 * - Otherwise a "seam" collage: a print straddling every seam (the swipe reveal), and the
 *   other photos centred on slides, tilted a little.
 */
export function carouselLayout(p: Pick<Project, 'width' | 'height' | 'slides'>, count: number, style: string = 'collage'): Template {
  const S = slideCount(p);
  const W = p.width;
  const H = p.height;
  const sw = W / S;
  const clean = style === 'grid' || style === 'columns' || style === 'rows';
  let slots: Slot[];
  if (count > 2 * S - 1 || (clean && count >= 2 * S)) {
    // Panorama grid: two rows when there are enough photos, the second row offset (brick) so tiles cross seams.
    const g = 16;
    const m = Math.round(H * 0.06);
    const perRow = count >= 4 ? [Math.ceil(count / 2), Math.floor(count / 2)] : [count];
    const bands = rows([m, m, W - 2 * m, H - 2 * m], perRow.map(() => 1), g);
    slots = bands.flatMap((b, ri) => {
      const n = perRow[ri];
      // Brick offset: uneven weights on the second row so its gutters fall between the first row's.
      const weights = ri % 2 ? Array.from({ length: n }, (_, i) => (i === 0 || i === n - 1 ? 1.5 : 1)) : Array(n).fill(1);
      return cols(b as R, weights, g).map((c) => slot(c));
    });
  } else if (clean) {
    // Clean panorama, one row: tiles spread evenly so their edges miss the seams.
    const g = 16;
    const m = Math.round(H * 0.12);
    slots = cols([m * 0.5, m, W - m, H - 2 * m], Array(count).fill(1), g).map((c) => slot(c));
  } else {
    // Seam collage on a lattice of 2S-1 positions: slide centres and seams. Seams fill first.
    const seamIdx = Array.from({ length: S - 1 }, (_, j) => j);
    const bridges = count <= S - 1 ? spread(seamIdx, count) : seamIdx;
    const mains = spread(Array.from({ length: S }, (_, i) => i), Math.max(0, count - bridges.length));
    const out: { x: number; s: Slot }[] = [];
    mains.forEach((i, k) => {
      const w = sw * 0.56;
      const h = Math.min(H * 0.5, w * 1.3);
      const x = (i + 0.5) * sw + wobble(k) * sw * 0.03;
      out.push({ x, s: { x: Math.round(x), y: Math.round(H * (0.5 + wobble(k + 5) * 0.03)), w: Math.round(w), h: Math.round(h), r: Math.round(wobble(k + 9) * 3) } });
    });
    bridges.forEach((j, k) => {
      const w = sw * 0.66;
      const h = Math.min(H * 0.46, w * 1.2);
      const x = (j + 1) * sw;
      const up = k % 2 === 0;
      out.push({ x, s: { x: Math.round(x), y: Math.round(H * (up ? 0.3 : 0.7)), w: Math.round(w), h: Math.round(h), r: up ? -4 : 4 } });
    });
    // Mains first (drawn under), bridges on top, but the order photos fill them goes left to right.
    slots = out.sort((a, b) => a.x - b.x).map((o) => o.s);
  }
  return {
    id: `carousel-${clean ? 'grid' : 'seam'}-${count}`,
    name: clean ? `Panorama of ${count}` : `Seamless ${count}`,
    format: 'portrait', width: W, height: H,
    background: clean ? '#FFFFFF' : '#F1ECE4',
    slots, texts: [],
  };
}

/** k items picked evenly from a list. */
function spread<T>(list: T[], k: number): T[] {
  if (k <= 0) return [];
  if (k >= list.length) return list;
  return Array.from({ length: k }, (_, i) => list[Math.round(((i + 0.5) * list.length) / k - 0.5)]);
}

/** "4:5", or for a carousel "5 slides · 4:5". */
export function formatLabel(p: Pick<Project, 'width' | 'height' | 'slides'>): string {
  const n = slideCount(p);
  if (n === 1) return ratioLabel(p.width, p.height);
  return `${n} slides · ${ratioLabel(Math.round(p.width / n), p.height)}`;
}
/** "1080×1350", or for a carousel "1080×1350 each". */
export function pixelLabel(p: Pick<Project, 'width' | 'height' | 'slides'>): string {
  const n = slideCount(p);
  return n === 1 ? `${p.width}×${p.height}` : `${Math.round(p.width / n)}×${p.height} each`;
}
