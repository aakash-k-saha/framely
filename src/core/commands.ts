import { CAROUSEL_MAX, CAROUSEL_MIN, isCarousel, isValidSlides, SLIDE_WIDTH } from './carousel';
import { isValidSize } from './sizes';
import { FONT_IDS, type Photo, type Project, type TextContent } from './types';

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
  | { type: 'set_size'; width: number; height: number }
  | { type: 'set_post'; caption: string; hashtags: string[] }
  | { type: 'set_slides'; count: number; height?: number }
  | { type: 'add_text'; id?: string; content: string; x?: number; y?: number; width?: number; rotation?: number; font?: TextContent['font']; size?: number; color?: string; align?: TextContent['align'] }
  | { type: 'set_text'; id: string; content?: string; font?: TextContent['font']; size?: number; color?: string; align?: TextContent['align'] };

export const COMMAND_TYPES = [
  'add_frame', 'move', 'move_by', 'resize', 'scale', 'rotate', 'rotate_by', 'delete', 'duplicate',
  'set_photo', 'swap', 'reorder', 'set_background', 'set_size', 'add_text', 'set_text', 'set_post', 'set_slides',
] as const;

export const MAX_TEXT_LENGTH = 500;
export const TEXT_SIZE_RANGE = [12, 600] as const;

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
  const textIds = new Set(project.frames.filter((f) => f.text).map((f) => f.id));
  /** Checks the optional style fields shared by add_text and set_text. */
  const badStyle = (c: Record<string, unknown>): string | null => {
    if (c.content !== undefined && (typeof c.content !== 'string' || c.content.length > MAX_TEXT_LENGTH)) return `text must be at most ${MAX_TEXT_LENGTH} characters`;
    if (c.font !== undefined && !FONT_IDS.includes(c.font as never)) return `font must be one of ${FONT_IDS.join(', ')}`;
    if (c.size !== undefined && (!isNum(c.size) || c.size < TEXT_SIZE_RANGE[0] || c.size > TEXT_SIZE_RANGE[1])) return 'text size out of range';
    if (c.color !== undefined && !isColor(c.color)) return 'colour must look like #rrggbb';
    if (c.align !== undefined && !['left', 'center', 'right'].includes(c.align as string)) return 'align must be left, center or right';
    return null;
  };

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
      case 'add_text': {
        if (typeof c.content !== 'string' || !c.content.trim()) return fail('text is empty');
        const why = badStyle(c);
        if (why) return fail(why);
        if (c.x !== undefined && !inX(c.x)) return fail('x out of range');
        if (c.y !== undefined && !inY(c.y)) return fail('y out of range');
        if (c.width !== undefined && !okW(c.width)) return fail('width out of range');
        if (c.rotation !== undefined && !isNum(c.rotation)) return fail('rotation must be a number');
        if (c.id !== undefined) {
          if (!isStr(c.id) || ids.has(c.id)) return fail('id is taken');
          ids.add(c.id);
          textIds.add(c.id);
        }
        break;
      }
      case 'set_text': {
        if (!hasFrame(c.id)) return fail('no such frame');
        if (!textIds.has(c.id as string)) return fail('that frame is not a text box');
        if (c.content !== undefined && (typeof c.content !== 'string' || !c.content.trim())) return fail('text is empty');
        const why = badStyle(c);
        if (why) return fail(why);
        break;
      }
      case 'set_photo': {
        if (!hasFrame(c.id)) return fail('no such frame');
        if (textIds.has(c.id as string)) return fail('a text box cannot hold a photo');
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
      case 'set_slides':
        if (!isCarousel(project)) return fail('only a carousel has slides');
        if (!isValidSlides(c.count)) return fail(`a carousel has ${CAROUSEL_MIN} to ${CAROUSEL_MAX} slides`);
        if (c.height !== undefined && !isValidSize(SLIDE_WIDTH, c.height)) return fail('bad slide height');
        break;
      case 'set_size':
        if (isCarousel(project)) return fail('this is a carousel: change its slides instead of its size');
        if (!isValidSize(c.width, c.height)) return fail('size must be 320 to 4096 px on each side');
        break;
      case 'set_post':
        if (typeof c.caption !== 'string' || c.caption.length > 2200) return fail('caption must be text, at most 2,200 characters');
        if (!Array.isArray(c.hashtags) || c.hashtags.length > 30 || c.hashtags.some((h) => typeof h !== 'string' || !/^#\S{1,60}$/.test(h)))
          return fail('hashtags must be up to 30 words starting with #');
        break;
    }
    commands.push(c as unknown as Command);
  });

  return { commands, errors };
}
