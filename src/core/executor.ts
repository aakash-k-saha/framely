import { MIN_FRAME_SIZE, type Command } from './commands';
import { FORMATS } from './formats';
import { newId } from './ids';
import type { Frame, Project } from './types';

const clampSize = (v: number) => Math.max(MIN_FRAME_SIZE, v);
const normDeg = (d: number) => ((d % 360) + 540) % 360 - 180;

function mapFrame(p: Project, id: string, fn: (f: Frame) => Frame): Project {
  return { ...p, frames: p.frames.map((f) => (f.id === id ? fn(f) : f)) };
}

/** Applies one validated command and returns a new project. Never mutates the input. */
export function applyCommand(p: Project, c: Command): Project {
  switch (c.type) {
    case 'add_frame': {
      const fmt = FORMATS[p.format];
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
      return mapFrame(p, c.id, (f) => ({ ...f, width: clampSize(c.width), height: clampSize(c.height) }));
    case 'scale':
      return mapFrame(p, c.id, (f) => ({ ...f, width: clampSize(f.width * c.factor), height: clampSize(f.height * c.factor) }));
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
      return mapFrame(p, c.id, (f) => ({ ...f, photo: c.photo }));
    case 'swap': {
      const a = p.frames.find((f) => f.id === c.a);
      const b = p.frames.find((f) => f.id === c.b);
      if (!a || !b) return p;
      return {
        ...p,
        frames: p.frames.map((f) => (f.id === a.id ? { ...f, photo: b.photo } : f.id === b.id ? { ...f, photo: a.photo } : f)),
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
    case 'set_format': {
      // Keep frames in the same relative place when the canvas changes shape.
      const from = FORMATS[p.format];
      const to = FORMATS[c.format];
      const sy = to.height / from.height;
      return { ...p, format: c.format, frames: p.frames.map((f) => ({ ...f, y: f.y * sy })) };
    }
  }
}

export function applyCommands(p: Project, cs: Command[]): Project {
  return cs.reduce(applyCommand, p);
}
