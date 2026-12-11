import type { Frame } from '../core';

/** Point in a frame's own unrotated coordinates, centred on the frame. */
export function toLocal(f: Frame, px: number, py: number) {
  const r = (-f.rotation * Math.PI) / 180;
  const dx = px - f.x;
  const dy = py - f.y;
  return { x: dx * Math.cos(r) - dy * Math.sin(r), y: dx * Math.sin(r) + dy * Math.cos(r) };
}

/** Topmost frame under a canvas point, or null. */
export function hitTest(frames: Frame[], px: number, py: number): Frame | null {
  for (let i = frames.length - 1; i >= 0; i--) {
    const f = frames[i];
    const l = toLocal(f, px, py);
    if (Math.abs(l.x) <= f.width / 2 && Math.abs(l.y) <= f.height / 2) return f;
  }
  return null;
}
