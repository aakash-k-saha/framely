import type { Frame } from './types';

export interface Guides {
  /** x positions of vertical guide lines. */
  v: number[];
  /** y positions of horizontal guide lines. */
  h: number[];
}

/** Half width and height of a frame's axis-aligned bounding box, rotation included. */
export function halfExtents(f: Pick<Frame, 'width' | 'height' | 'rotation'>): { hw: number; hh: number } {
  const r = (f.rotation * Math.PI) / 180;
  const c = Math.abs(Math.cos(r));
  const s = Math.abs(Math.sin(r));
  return { hw: (f.width * c + f.height * s) / 2, hh: (f.width * s + f.height * c) / 2 };
}

function snapAxis(pos: number, half: number, targets: number[], threshold: number): { pos: number; guide: number | null } {
  let best: { d: number; pos: number; guide: number } | null = null;
  for (const off of [-half, 0, half]) {
    for (const tgt of targets) {
      const d = Math.abs(tgt - (pos + off));
      if (d <= threshold && (!best || d < best.d)) best = { d, pos: tgt - off, guide: tgt };
    }
  }
  return best ? { pos: best.pos, guide: best.guide } : { pos, guide: null };
}

/**
 * Snaps a frame being dragged so its edges or centre line up with the canvas edges, the canvas
 * centre, or another frame's edges and centre, when within `threshold` canvas pixels.
 * Returns the snapped centre and the guide lines to draw.
 */
export function snapMove(
  frame: Pick<Frame, 'id' | 'width' | 'height' | 'rotation'>,
  x: number,
  y: number,
  others: Frame[],
  canvas: { width: number; height: number; slides?: number },
  threshold: number,
): { x: number; y: number; guides: Guides } {
  const { hw, hh } = halfExtents(frame);
  const xs = [0, canvas.width / 2, canvas.width];
  const ys = [0, canvas.height / 2, canvas.height];
  // A carousel also snaps to each seam and each slide's centre.
  const n = Math.max(1, canvas.slides ?? 1);
  for (let i = 1; i < n; i++) xs.push((canvas.width * i) / n);
  for (let i = 0; i < n && n > 1; i++) xs.push((canvas.width * (i + 0.5)) / n);
  for (const o of others) {
    if (o.id === frame.id) continue;
    const e = halfExtents(o);
    xs.push(o.x - e.hw, o.x, o.x + e.hw);
    ys.push(o.y - e.hh, o.y, o.y + e.hh);
  }
  const sx = snapAxis(x, hw, xs, threshold);
  const sy = snapAxis(y, hh, ys, threshold);
  return { x: sx.pos, y: sy.pos, guides: { v: sx.guide === null ? [] : [sx.guide], h: sy.guide === null ? [] : [sy.guide] } };
}
