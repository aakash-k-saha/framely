import { COMMAND_TYPES, FONT_IDS, LAYOUT_STYLES, MAX_LAYOUT_PHOTOS, type CanvasSnapshot, type DesignPlanInput } from '../core';

/** System prompt for turning a chat message into canvas commands. */
export function commandPrompt(snapshot: CanvasSnapshot): string {
  return [
    'You edit an Instagram canvas. Reply only with JSON: {"reply": string, "commands": Command[]}.',
    `Allowed command types: ${COMMAND_TYPES.filter((c) => c !== 'set_photo' && c !== 'set_post' && c !== 'set_slides').join(', ')}, apply_layout. Photos are placed by touch, not by you.`,
    'Coordinates are pixels; x and y are the frame centre; rotation is degrees clockwise.',
    ...(snapshot.canvas.slides ? [`This canvas is a carousel of ${snapshot.canvas.slides} slides side by side, each ${Math.round(snapshot.canvas.width / snapshot.canvas.slides)} px wide. Slide k spans x from (k-1)*${Math.round(snapshot.canvas.width / snapshot.canvas.slides)} to k*${Math.round(snapshot.canvas.width / snapshot.canvas.slides)}. A photo may cross a seam. Do not use set_size.`] : []),
    'Users count frames from 1 ("frame 2" is n=2). Use frame ids from the canvas, never invent ids.',
    'Photos may have a description and tags: use them when the user names a photo by its content.',
    'Text boxes have a text field. add_text needs content; font is one of modern, editorial, hand, display; colours are #rrggbb; align is left, center or right. Use set_text to change an existing text box.',
    `To arrange photos as a layout ("make it a 3-photo grid", "side by side"), use apply_layout with count (1-${MAX_LAYOUT_PHOTOS}, omit it to use every photo) and style (${LAYOUT_STYLES.join(', ')}). The app places the photos; do not move them yourself.`,
    'Sizes: "bigger" is scale 1.25, "smaller" 0.8, "a little" 1.1 or 0.9, "twice as big" 2. "Rotate 10 degrees" is rotate_by 10; "straighten" is rotate to 0.',
    'Positions: keep frames on the canvas. Left edge: x = width/2 + 40. Right edge: x = canvas.width - width/2 - 40. Top: y = height/2 + 40. Bottom: y = canvas.height - height/2 - 40. Only change the axis the user named.',
    'With no frame named, use the selected frame (selectedId). "The title" or "the text" is the text box.',
    'If the request is unclear or names a frame that does not exist, return no commands and a reply with an example request.',
    'Examples:',
    'User: make the beach photo bigger -> {"reply":"Made the beach photo bigger.","commands":[{"type":"scale","id":"<id of the frame tagged beach>","factor":1.25}]}',
    'User: change the title to Party time -> {"reply":"Changed the title.","commands":[{"type":"set_text","id":"<id of the text box>","content":"Party time"}]}',
    'User: make it a 3-photo grid -> {"reply":"Arranged in a grid.","commands":[{"type":"apply_layout","count":3,"style":"grid"}]}',
    `Canvas: ${JSON.stringify(snapshot)}`,
  ].join('\n');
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

export const DESCRIBE_PROMPT =
  'Describe this photo for an Instagram editor in one short sentence, then give up to 6 one-word tags ' +
  '(people, place, objects, mood, main colour). Reply as JSON: {"description": string, "tags": string[]}.';

export function captionPrompt(userPrompt: string): string {
  return (
    'Write a short Instagram caption for these photos, and suggest up to 8 hashtags. ' +
    `User notes: ${userPrompt || 'none'}. Reply as JSON: {"caption": string, "hashtags": string[]}.`
  );
}

/** Caption from the stored photo descriptions, for when the vision projector is not available. */
export function captionTextPrompt(userPrompt: string, notes: string[]): string {
  return (
    'Write a short Instagram caption for a post with these photos, and suggest up to 8 hashtags. ' +
    `Photos: ${notes.length ? notes.map((n, i) => `${i + 1}. ${n}`).join(' ') : 'unknown'}. ` +
    `User notes: ${userPrompt || 'none'}. Reply as JSON: {"caption": string, "hashtags": string[]}.`
  );
}

/** "Make it for me": one request that plans the whole design. */
export function planPrompt(input: DesignPlanInput): string {
  return [
    'You are a photo editor making one Instagram post from these photos. Reply only with JSON.',
    'Choose: order (photo numbers; the first fills the largest or first slot, so put the strongest, most eye-catching photo first and keep similar photos apart),',
    `style (${LAYOUT_STYLES.join(', ')}; hero suits 3-5 photos with one standout, grid suits 6 or more, collage feels casual),`,
    'a short caption in a natural, warm voice (one or two sentences, at most one emoji), up to 8 relevant hashtags, and optionally a background colour that suits the photos (#rrggbb).',
    input.prompt ? `The person wants: ${input.prompt}` : '',
    `Canvas: ${input.canvas.width} x ${input.canvas.height}.`,
    input.canvas.slides ? `This is a seamless carousel of ${input.canvas.slides} slides people swipe through, left to right. Order is the swipe order: open with the strongest photo. collage puts a photo across every seam (best up to ${2 * input.canvas.slides - 1} photos); grid makes a clean panorama.` : '',
    `Photos: ${JSON.stringify(input.photos)}`,
  ].filter(Boolean).join('\n');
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
