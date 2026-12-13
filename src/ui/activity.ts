import type { Activity } from '../core';

/**
 * Touches anywhere in the app (PRD 5.7): photo reading waits until nobody has touched the screen for
 * IDLE_MS and stops on the next touch, so the AI never competes with the person for the phone.
 * The root view calls `noteTouch` on every touch start.
 */
export const IDLE_MS = 3000;

let lastTouch = 0;
const listeners = new Set<() => void>();

export function noteTouch(): void {
  lastTouch = Date.now();
  listeners.forEach((l) => l());
}

export const touchActivity: Activity = {
  async whenIdle() {
    for (;;) {
      const left = lastTouch + IDLE_MS - Date.now();
      if (left <= 0) return;
      await new Promise((r) => setTimeout(r, left));
    }
  },
  onTouch(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
