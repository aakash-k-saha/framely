import { useSyncExternalStore } from 'react';
import type { Guides, TextContent } from '../core';

/**
 * A frame's in-progress change while a finger is down (drag, handles, pinch, the rotation
 * dial). It is drawn on the canvas but not committed; on release one command is sent, so
 * each gesture is a single undo step.
 */
export interface LivePatch {
  id: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rotation?: number;
  /** A text box being resized scales its type too. */
  text?: TextContent;
  /** Alignment guides to draw while dragging (canvas units). */
  guides?: Guides;
}

let current: LivePatch | null = null;
const subs = new Set<() => void>();

export const live = {
  get: () => current,
  set(p: LivePatch | null) {
    current = p;
    subs.forEach((f) => f());
  },
  subscribe(f: () => void) {
    subs.add(f);
    return () => subs.delete(f);
  },
};

export const useLive = () => useSyncExternalStore(live.subscribe, live.get, live.get);

/** Snap an angle to the nearest multiple of 45° when it is within `within` degrees. */
export function snapAngle(deg: number, within = 3) {
  const n = Math.round(deg / 45) * 45;
  return Math.abs(deg - n) <= within ? n : deg;
}

/** Wrap an angle into -180..180. */
export function wrapAngle(deg: number) {
  let d = ((deg + 180) % 360 + 360) % 360 - 180;
  if (d === -180) d = 180;
  return Math.round(d * 10) / 10;
}
