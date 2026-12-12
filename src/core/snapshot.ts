import type { Project } from './types';

/** What the AI sees (PRD section 6): compact, numbered the way users talk ("frame 2"). */
export interface CanvasSnapshot {
  /** slides: set for a carousel, which is that many slides side by side, each width / slides wide. */
  canvas: { width: number; height: number; background: string; slides?: number };
  frames: Array<{
    n: number;
    id: string;
    x: number;
    y: number;
    width: number;
    height: number;
    rotation: number;
    hasPhoto: boolean;
    /** Where it sits, in words ("top left"), so the model can match "the one on the left". */
    where: string;
    /** Present for text boxes. */
    text?: { content: string; font: string; size: number; color: string; align: string };
    description?: string;
    tags?: string[];
  }>;
  selectedId?: string;
}

export function toSnapshot(p: Project, selectedId?: string): CanvasSnapshot {
  const f = { width: p.width, height: p.height };
  return {
    canvas: { width: f.width, height: f.height, background: p.background, ...((p.slides ?? 1) > 1 ? { slides: p.slides } : {}) },
    frames: p.frames.map((fr, i) => ({
      n: i + 1,
      id: fr.id,
      x: Math.round(fr.x),
      y: Math.round(fr.y),
      width: Math.round(fr.width),
      height: Math.round(fr.height),
      rotation: Math.round(fr.rotation),
      hasPhoto: !!fr.photo,
      where: (p.slides ?? 1) > 1
        ? `slide ${Math.min(p.slides!, Math.floor(fr.x / (p.width / p.slides!)) + 1)}, ${whereIs(fr.x % (p.width / p.slides!), fr.y, p.width / p.slides!, p.height)}`
        : whereIs(fr.x, fr.y, p.width, p.height),
      ...(fr.text ? { text: { ...fr.text, size: Math.round(fr.text.size) } } : {}),
      ...(fr.photo?.description ? { description: fr.photo.description } : {}),
      ...(fr.photo?.tags ? { tags: fr.photo.tags } : {}),
    })),
    selectedId,
  };
}

function whereIs(x: number, y: number, w: number, h: number): string {
  const col = x < w / 3 ? 'left' : x > (2 * w) / 3 ? 'right' : 'centre';
  const row = y < h / 3 ? 'top' : y > (2 * h) / 3 ? 'bottom' : 'middle';
  return row === 'middle' && col === 'centre' ? 'centre' : row === 'middle' ? `middle ${col}` : col === 'centre' ? `${row} centre` : `${row} ${col}`;
}
