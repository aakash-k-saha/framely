import { COMMAND_TYPES, type CanvasSnapshot } from '../core';

/** System prompt for turning a chat message into canvas commands. */
export function commandPrompt(snapshot: CanvasSnapshot): string {
  return [
    'You edit an Instagram canvas. Reply only with JSON: {"reply": string, "commands": Command[]}.',
    `Allowed command types: ${COMMAND_TYPES.join(', ')}.`,
    'Coordinates are pixels; x and y are the frame centre; rotation is degrees clockwise.',
    'Users count frames from 1 ("frame 2" is n=2). Use frame ids from the canvas, never invent ids.',
    'Photos may have a description and tags: use them when the user names a photo by its content.',
    'Text boxes have a text field. add_text needs content; font is one of modern, editorial, hand, display; colours are #rrggbb; align is left, center or right. Use set_text to change an existing text box.',
    'If the request is unclear, return no commands and a reply with an example request.',
    `Canvas: ${JSON.stringify(snapshot)}`,
  ].join('\n');
}

/** JSON schema for constrained decoding, so the model can only emit this shape. */
export const COMMAND_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    reply: { type: 'string' },
    commands: {
      type: 'array',
      items: {
        type: 'object',
        properties: { type: { type: 'string', enum: [...COMMAND_TYPES] } },
        required: ['type'],
      },
    },
  },
  required: ['reply', 'commands'],
} as const;

export const DESCRIBE_PROMPT =
  'Describe this photo for an Instagram editor in one short sentence, then give up to 6 one-word tags ' +
  '(people, place, objects, mood, main colour). Reply as JSON: {"description": string, "tags": string[]}.';

export function captionPrompt(userPrompt: string): string {
  return (
    'Write a short Instagram caption for these photos, and suggest up to 8 hashtags. ' +
    `User notes: ${userPrompt || 'none'}. Reply as JSON: {"caption": string, "hashtags": string[]}.`
  );
}
