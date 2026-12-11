import { isValidSize } from './sizes';
import type { Photo, Project } from './types';

/**
 * The fixed set of edits (PRD section 6). Touch gestures and the AI both produce
 * these, so every edit goes through the same validation, executor and undo.
 */
export type Command =
  | { type: 'add_frame'; id?: string; x?: number; y?: number; width?: number; height?: number; rotation?: number; photo?: Photo | null }
  | { type: 'move'; id: string; x: number; y: number }
  | { type: 'move_by'; id: string; dx: number; dy: number }
  | { type: 'resize'; id: string; width: number; height: number }
  | { type: 'scale'; id: string; factor: number }
  | { type: 'rotate'; id: string; degrees: number }
  | { type: 'rotate_by'; id: string; degrees: number }
  | { type: 'delete'; id: string }
  | { type: 'duplicate'; id: string; newId?: string }
  | { type: 'set_photo'; id: string; photo: Photo | null }
  | { type: 'swap'; a: string; b: string }
  | { type: 'reorder'; id: string; to: 'front' | 'back' | 'forward' | 'backward' }
  | { type: 'set_background'; color: string }
  | { type: 'set_size'; width: number; height: number };

export const COMMAND_TYPES = [
  'add_frame', 'move', 'move_by', 'resize', 'scale', 'rotate', 'rotate_by', 'delete', 'duplicate',
  'set_photo', 'swap', 'reorder', 'set_background', 'set_size',
] as const;

export const MIN_FRAME_SIZE = 40;
export const MAX_SCALE_OF_CANVAS = 3;

export interface ValidationResult {
  commands: Command[];
  errors: string[];
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isColor = (v: unknown): v is string => typeof v === 'string' && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v);

/**
 * Checks untrusted commands (from the AI or anywhere else) against the project.
 * Unknown types, missing frames and out-of-range values are rejected with a reason;
 * valid ones pass through unchanged. Frames added earlier in the same batch count as existing.
 */
export function validateCommands(input: unknown, project: Project): ValidationResult {
  const errors: string[] = [];
  const commands: Command[] = [];
  if (!Array.isArray(input)) return { commands, errors: ['Expected a list of commands.'] };

  const format = { width: project.width, height: project.height };
  const maxW = format.width * MAX_SCALE_OF_CANVAS;
  const maxH = format.height * MAX_SCALE_OF_CANVAS;
  const ids = new Set(project.frames.map((f) => f.id));
  const inX = (v: unknown) => isNum(v) && v >= -format.width && v <= format.width * 2;
  const inY = (v: unknown) => isNum(v) && v >= -format.height && v <= format.height * 2;
  const okW = (v: unknown) => isNum(v) && v >= MIN_FRAME_SIZE && v <= maxW;
  const okH = (v: unknown) => isNum(v) && v >= MIN_FRAME_SIZE && v <= maxH;
  const hasFrame = (id: unknown) => isStr(id) && ids.has(id);

  input.forEach((raw, i) => {
    const c = raw as Record<string, unknown>;
    const fail = (why: string) => errors.push(`Command ${i + 1} (${String(c?.type)}): ${why}`);
    if (!c || typeof c !== 'object' || !COMMAND_TYPES.includes(c.type as never)) {
      fail('unknown command');
      return;
    }
    switch (c.type) {
      case 'add_frame':
        if (c.x !== undefined && !inX(c.x)) return fail('x out of range');
        if (c.y !== undefined && !inY(c.y)) return fail('y out of range');
        if (c.width !== undefined && !okW(c.width)) return fail('width out of range');
        if (c.height !== undefined && !okH(c.height)) return fail('height out of range');
        if (c.rotation !== undefined && !isNum(c.rotation)) return fail('rotation must be a number');
        if (c.id !== undefined) {
          if (!isStr(c.id) || ids.has(c.id)) return fail('id is taken');
          ids.add(c.id);
        }
        break;
      case 'move':
        if (!hasFrame(c.id)) return fail('no such frame');
        if (!inX(c.x) || !inY(c.y)) return fail('position out of range');
        break;
      case 'move_by':
        if (!hasFrame(c.id)) return fail('no such frame');
        if (!isNum(c.dx) || !isNum(c.dy) || Math.abs(c.dx) > format.width * 2 || Math.abs(c.dy) > format.height * 2)
          return fail('offset out of range');
        break;
      case 'resize':
        if (!hasFrame(c.id)) return fail('no such frame');
        if (!okW(c.width) || !okH(c.height)) return fail('size out of range');
        break;
      case 'scale':
        if (!hasFrame(c.id)) return fail('no such frame');
        if (!isNum(c.factor) || c.factor <= 0.05 || c.factor > 10) return fail('factor out of range');
        break;
      case 'rotate':
      case 'rotate_by':
        if (!hasFrame(c.id)) return fail('no such frame');
        if (!isNum(c.degrees) || Math.abs(c.degrees) > 3600) return fail('degrees out of range');
        break;
      case 'delete':
        if (!hasFrame(c.id)) return fail('no such frame');
        ids.delete(c.id as string);
        break;
      case 'duplicate':
        if (!hasFrame(c.id)) return fail('no such frame');
        if (c.newId !== undefined) {
          if (!isStr(c.newId) || ids.has(c.newId)) return fail('id is taken');
          ids.add(c.newId);
        }
        break;
      case 'set_photo': {
        if (!hasFrame(c.id)) return fail('no such frame');
        const p = c.photo as Photo | null;
        if (p !== null && (!p || !isStr(p.uri) || !isNum(p.width) || !isNum(p.height))) return fail('bad photo');
        break;
      }
      case 'swap':
        if (!hasFrame(c.a) || !hasFrame(c.b)) return fail('no such frame');
        if (c.a === c.b) return fail('cannot swap a frame with itself');
        break;
      case 'reorder':
        if (!hasFrame(c.id)) return fail('no such frame');
        if (!['front', 'back', 'forward', 'backward'].includes(c.to as string)) return fail('bad position');
        break;
      case 'set_background':
        if (!isColor(c.color)) return fail('colour must look like #rrggbb');
        break;
      case 'set_size':
        if (!isValidSize(c.width, c.height)) return fail('size must be 320 to 4096 px on each side');
        break;
    }
    commands.push(c as unknown as Command);
  });

  return { commands, errors };
}
