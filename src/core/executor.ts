import { MIN_FRAME_SIZE, type Command } from './commands';
import { newId } from './ids';
import type { Frame, Project, TextContent } from './types';

/** Rough text height before the UI measures it: lines × size × 1.2. */
export function estimateTextHeight(t: TextContent, width: number): number {
  const perLine = Math.max(1, Math.floor(width / (t.size * 0.55)));
  const lines = t.content.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / perLine)), 0);
  return Math.round(lines * t.size * 1.2);
}

/** Resizing a text box scales its type with it, so the words keep their look. */
function resized(f: Frame, width: number, height: number): Frame {
  if (!f.text) return { ...f, width: clampSize(width), height: clampSize(height) };
  const k = width / f.width;
  const text = { ...f.text, size: Math.max(12, Math.min(600, Math.round(f.text.size * k * 10) / 10)) };
  const w = clampSize(width);
  return { ...f, width: w, height: clampSize(estimateTextHeight(text, w)), text };
}

const clampSize = (v: number) => Math.max(MIN_FRAME_SIZE, v);
const normDeg = (d: number) => ((d % 360) + 540) % 360 - 180;

function mapFrame(p: Project, id: string, fn: (f: Frame) => Frame): Project {
  return { ...p, frames: p.frames.map((f) => (f.id === id ? fn(f) : f)) };
}

/** Applies one validated command and returns a new project. Never mutates the input. */
export function applyCommand(p: Project, c: Command): Project {
  switch (c.type) {
    case 'add_frame': {
      const fmt = { width: p.width, height: p.height };
      const width = c.width ?? Math.round(fmt.width * 0.5);
      const ratio = c.photo ? c.photo.height / c.photo.width : 1.25;
      const height = c.height ?? Math.round(width * ratio);
      const frame: Frame = {
        id: c.id ?? newId('f'),
        x: c.x ?? fmt.width / 2,
        y: c.y ?? fmt.height / 2,
        width,
        height,
        rotation: c.rotation ?? 0,
        photo: c.photo ?? null,
      };
      return { ...p, frames: [...p.frames, frame] };
    }
    case 'move':
      return mapFrame(p, c.id, (f) => ({ ...f, x: c.x, y: c.y }));
    case 'move_by':
      return mapFrame(p, c.id, (f) => ({ ...f, x: f.x + c.dx, y: f.y + c.dy }));
    case 'resize':
      return mapFrame(p, c.id, (f) => resized(f, c.width, c.height));
    case 'scale':
      return mapFrame(p, c.id, (f) => resized(f, f.width * c.factor, f.height * c.factor));
    case 'rotate':
      return mapFrame(p, c.id, (f) => ({ ...f, rotation: normDeg(c.degrees) }));
    case 'rotate_by':
      return mapFrame(p, c.id, (f) => ({ ...f, rotation: normDeg(f.rotation + c.degrees) }));
    case 'delete':
      return { ...p, frames: p.frames.filter((f) => f.id !== c.id) };
    case 'duplicate': {
      const i = p.frames.findIndex((f) => f.id === c.id);
      if (i < 0) return p;
      const src = p.frames[i];
      const copy: Frame = { ...src, id: c.newId ?? newId('f'), x: src.x + 48, y: src.y + 48 };
      const frames = [...p.frames];
      frames.splice(i + 1, 0, copy);
      return { ...p, frames };
    }
    case 'set_photo':
      return mapFrame(p, c.id, (f) => (f.text ? f : { ...f, photo: c.photo }));
    case 'add_text': {
      const width = c.width ?? Math.round(p.width * 0.8);
      const text: TextContent = {
        content: c.content,
        font: c.font ?? 'editorial',
        size: c.size ?? Math.round(Math.min(p.width, p.height) * 0.085),
        color: c.color ?? '#111113',
        align: c.align ?? 'center',
      };
      const frame: Frame = {
        id: c.id ?? newId('t'),
        x: c.x ?? p.width / 2,
        y: c.y ?? p.height / 2,
        width,
        height: clampSize(estimateTextHeight(text, width)),
        rotation: c.rotation ?? 0,
        photo: null,
        text,
      };
      return { ...p, frames: [...p.frames, frame] };
    }
    case 'set_text':
      return mapFrame(p, c.id, (f) => {
        if (!f.text) return f;
        const text: TextContent = {
          content: c.content ?? f.text.content,
          font: c.font ?? f.text.font,
          size: c.size ?? f.text.size,
          color: c.color ?? f.text.color,
          align: c.align ?? f.text.align,
        };
        return { ...f, text, height: clampSize(estimateTextHeight(text, f.width)) };
      });
    case 'swap': {
      const a = p.frames.find((f) => f.id === c.a);
      const b = p.frames.find((f) => f.id === c.b);
      if (!a || !b) return p;
      return {
        ...p,
        frames: a.text || b.text ? p.frames : p.frames.map((f) => (f.id === a.id ? { ...f, photo: b.photo } : f.id === b.id ? { ...f, photo: a.photo } : f)),
      };
    }
    case 'reorder': {
      const i = p.frames.findIndex((f) => f.id === c.id);
      if (i < 0) return p;
      const frames = [...p.frames];
      const [f] = frames.splice(i, 1);
      const to =
        c.to === 'front' ? frames.length : c.to === 'back' ? 0 : c.to === 'forward' ? Math.min(frames.length, i + 1) : Math.max(0, i - 1);
      frames.splice(to, 0, f);
      return { ...p, frames };
    }
    case 'set_background':
      return { ...p, background: c.color };
    case 'set_post':
      return { ...p, post: { caption: c.caption, hashtags: [...c.hashtags] } };
    case 'set_slides': {
      // Slides are added or removed on the right; nothing moves. Photos past the new end stay in the design, off canvas.
      const sw = p.width / Math.max(1, p.slides ?? 1);
      return { ...p, slides: c.count, width: Math.round(sw * c.count), height: c.height ?? p.height };
    }
    case 'set_size': {
      // Keep frames in the same relative place when the canvas changes shape.
      const sx = c.width / p.width;
      const sy = c.height / p.height;
      return { ...p, width: c.width, height: c.height, frames: p.frames.map((f) => ({ ...f, x: f.x * sx, y: f.y * sy })) };
    }
  }
}

export function applyCommands(p: Project, cs: Command[]): Project {
  return cs.reduce(applyCommand, p);
}
