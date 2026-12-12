import type { Project } from './types';

export interface History {
  past: Project[];
  present: Project;
  future: Project[];
}

const LIMIT = 100;

export const createHistory = (present: Project): History => ({ past: [], present, future: [] });

/** Records a new state as one undo step. */
export function push(h: History, next: Project): History {
  if (next === h.present) return h;
  return { past: [...h.past, h.present].slice(-LIMIT), present: next, future: [] };
}

export function undo(h: History): History {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}

export function redo(h: History): History {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}
