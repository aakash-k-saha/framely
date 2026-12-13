import type { AiProfile } from '@framely/shared';
import { COMMAND_TYPES, FONT_IDS, LAYOUT_STYLES, MAX_LAYOUT_PHOTOS, type CanvasSnapshot, type DesignPlanInput } from '../core';

/**
 * The prompt text comes from the content release (PRD 7.4, `AiProfile.prompts`); this file fills in
 * its `{name}` placeholders. A line with a placeholder that has no value here is left out (that is how
 * the carousel lines appear only for carousels). The JSON schemas stay in the app: they describe the
 * commands the app can run.
 */
export type Prompts = AiProfile['prompts'];
type Vars = Record<string, string | number | undefined>;

export function fill(text: string, vars: Vars): string | null {
  let missing = false;
  const out = text.replace(/\{([a-zA-Z]+)\}/g, (m, k: string) => {
    if (!(k in vars)) return m;
    const v = vars[k];
    if (v === undefined || v === '') missing = true;
    return String(v ?? '');
  });
  return missing ? null : out;
}
const lines = (list: string[], vars: Vars) => list.map((l) => fill(l, vars)).filter((l): l is string => l !== null).join('\n');

/** System prompt for turning a chat message into canvas commands. */
export function commandPrompt(p: Prompts, snapshot: CanvasSnapshot): string {
  const slides = snapshot.canvas.slides;
  return lines(p.command, {
    commandTypes: COMMAND_TYPES.filter((c) => c !== 'set_photo' && c !== 'set_post' && c !== 'set_slides').join(', '),
    fontIds: FONT_IDS.join(', '),
    layoutStyles: LAYOUT_STYLES.join(', '),
    maxLayoutPhotos: MAX_LAYOUT_PHOTOS,
    slides,
    slideWidth: slides ? Math.round(snapshot.canvas.width / slides) : undefined,
    canvas: JSON.stringify(snapshot),
  });
}

/**
 * JSON schema for constrained decoding, built per request: each command type has its own
 * fields, and frame ids can only be ones that exist on the canvas. A small model then cannot
 * invent ids or fields, and core still validates every value afterwards.
 * set_photo is left out: choosing a photo from the library is done by touch.
 */
export function commandSchema(snapshot: CanvasSnapshot) {
  const ids = snapshot.frames.map((f) => f.id);
  const textIds = snapshot.frames.filter((f) => f.text).map((f) => f.id);
  const num = { type: 'number' };
  const id = ids.length ? { type: 'string', enum: ids } : null;
  const textId = textIds.length ? { type: 'string', enum: textIds } : null;
  const color = { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' };
  const font = { type: 'string', enum: [...FONT_IDS] };
  const align = { type: 'string', enum: ['left', 'center', 'right'] };
  const cmd = (type: string, props: Record<string, object | null>, required: string[]) => {
    if (Object.values(props).some((p) => p === null)) return null; // needs a frame and there is none
    return { type: 'object', properties: { type: { const: type }, ...props }, required: ['type', ...required], additionalProperties: false };
  };
  const variants = [
    cmd('move', { id, x: num, y: num }, ['id', 'x', 'y']),
    cmd('move_by', { id, dx: num, dy: num }, ['id', 'dx', 'dy']),
    cmd('resize', { id, width: num, height: num }, ['id', 'width', 'height']),
    cmd('scale', { id, factor: num }, ['id', 'factor']),
    cmd('rotate', { id, degrees: num }, ['id', 'degrees']),
    cmd('rotate_by', { id, degrees: num }, ['id', 'degrees']),
    cmd('delete', { id }, ['id']),
    cmd('duplicate', { id }, ['id']),
    ids.length > 1 ? cmd('swap', { a: id, b: id }, ['a', 'b']) : null,
    cmd('reorder', { id, to: { type: 'string', enum: ['front', 'back', 'forward', 'backward'] } }, ['id', 'to']),
    cmd('add_frame', { x: num, y: num, width: num, height: num, rotation: num }, []),
    cmd('set_background', { color }, ['color']),
    cmd('set_size', { width: num, height: num }, ['width', 'height']),
    cmd('add_text', { content: { type: 'string' }, x: num, y: num, width: num, font, size: num, color, align }, ['content']),
    cmd('apply_layout', { count: { type: 'integer', minimum: 1, maximum: MAX_LAYOUT_PHOTOS }, style: { type: 'string', enum: [...LAYOUT_STYLES] } }, []),
    cmd('set_text', { id: textId, content: { type: 'string' }, font, size: num, color, align }, ['id']),
  ].filter((v): v is NonNullable<typeof v> => v !== null);
  return {
    type: 'object',
    properties: { reply: { type: 'string' }, commands: { type: 'array', maxItems: 12, items: { anyOf: variants } } },
    required: ['reply', 'commands'],
    additionalProperties: false,
  };
}

export const describePrompt = (p: Prompts) => fill(p.describe, {}) ?? p.describe;

export function captionPrompt(p: Prompts, userPrompt: string): string {
  return fill(p.caption, { prompt: userPrompt || 'none' }) ?? p.caption;
}

/** Caption from the stored photo descriptions, for a request with no photos to read. */
export function captionTextPrompt(p: Prompts, userPrompt: string, notes: string[]): string {
  return fill(p.captionText, { prompt: userPrompt || 'none', notes: notes.length ? notes.map((n, i) => `${i + 1}. ${n}`).join(' ') : 'unknown' }) ?? p.captionText;
}

/** "Make it for me": one request that plans the whole design. */
export function planPrompt(p: Prompts, input: DesignPlanInput): string {
  const slides = input.canvas.slides;
  return lines(p.plan, {
    layoutStyles: LAYOUT_STYLES.join(', '),
    want: input.prompt || undefined,
    width: input.canvas.width,
    height: input.canvas.height,
    slides,
    maxSeamPhotos: slides ? 2 * slides - 1 : undefined,
    photos: JSON.stringify(input.photos),
  });
}

export function planSchema(count: number) {
  const n = { type: 'integer', minimum: 1, maximum: count };
  return {
    type: 'object',
    properties: {
      order: { type: 'array', items: n, minItems: count, maxItems: count },
      style: { type: 'string', enum: [...LAYOUT_STYLES] },
      caption: { type: 'string' },
      hashtags: { type: 'array', items: { type: 'string' }, maxItems: 8 },
      background: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' },
    },
    required: ['order', 'style', 'caption', 'hashtags'],
    additionalProperties: false,
  };
}
