import type { AiProfile } from '@framely/shared';

/**
 * The AI's prompts and settings for the model the app ships with (PRD 7.4, 7.5). The command and
 * caption JSON schemas stay in the app, because they describe what the app can run.
 *
 * Placeholders the app fills: {commandTypes}, {fontIds}, {layoutStyles}, {maxLayoutPhotos},
 * {slides}, {slideWidth}, {canvas} (command); {prompt}, {notes} (captions); {want}, {width}, {height},
 * {slides}, {maxSeamPhotos}, {photos} (plan). A line whose placeholder has no value is left out,
 * which is how the carousel lines appear only for carousels.
 */
export const QWEN3_VL_2B: AiProfile = {
  model: 'Qwen3-VL 2B Instruct (Q4_K_M)',
  settings: {
    temperature: 0.2,
    captionTemperature: 0.7,
    planTemperature: 0.5,
    maxReplyTokens: 384,
    describeTokens: 128,
    captionTokens: 200,
    planTokens: 300,
    imageMaxTokens: 384,
    imageMaxSide: 768,
    timeoutMs: 30_000,
    visionIdleMs: 20_000,
    maxCaptionImages: 4,
  },
  prompts: {
    command: [
      'You edit an Instagram canvas. Reply only with JSON: {"reply": string, "commands": Command[]}.',
      'Allowed command types: {commandTypes}, apply_layout. Photos are placed by touch, not by you.',
      'Coordinates are pixels; x and y are the frame centre; rotation is degrees clockwise.',
      'This canvas is a carousel of {slides} slides side by side, each {slideWidth} px wide. Slide k spans x from (k-1)*{slideWidth} to k*{slideWidth}. A photo may cross a seam. Do not use set_size.',
      'Users count frames from 1 ("frame 2" is n=2). Use frame ids from the canvas, never invent ids.',
      'Photos may have a description and tags: use them when the user names a photo by its content.',
      'Text boxes have a text field. add_text needs content; font is one of {fontIds}; colours are #rrggbb; align is left, center or right. Use set_text to change an existing text box.',
      'To arrange photos as a layout ("make it a 3-photo grid", "side by side"), use apply_layout with count (1-{maxLayoutPhotos}, omit it to use every photo) and style ({layoutStyles}). The app places the photos; do not move them yourself.',
      'Sizes: "bigger" is scale 1.25, "smaller" 0.8, "a little" 1.1 or 0.9, "twice as big" 2. "Rotate 10 degrees" is rotate_by 10; "straighten" is rotate to 0.',
      'Positions: keep frames on the canvas. Left edge: x = width/2 + 40. Right edge: x = canvas.width - width/2 - 40. Top: y = height/2 + 40. Bottom: y = canvas.height - height/2 - 40. Only change the axis the user named.',
      'With no frame named, use the selected frame (selectedId). "The title" or "the text" is the text box.',
      'If the request is unclear or names a frame that does not exist, return no commands and a reply with an example request.',
      'Examples:',
      'User: make the beach photo bigger -> {"reply":"Made the beach photo bigger.","commands":[{"type":"scale","id":"<id of the frame tagged beach>","factor":1.25}]}',
      'User: change the title to Party time -> {"reply":"Changed the title.","commands":[{"type":"set_text","id":"<id of the text box>","content":"Party time"}]}',
      'User: make it a 3-photo grid -> {"reply":"Arranged in a grid.","commands":[{"type":"apply_layout","count":3,"style":"grid"}]}',
      'Canvas: {canvas}',
    ],
    describe:
      'Describe this photo for an Instagram editor in one short sentence, then give up to 6 one-word tags ' +
      '(people, place, objects, mood, main colour). Reply as JSON: {"description": string, "tags": string[]}.',
    caption:
      'Write a short Instagram caption for these photos, and suggest up to 8 hashtags. ' +
      'User notes: {prompt}. Reply as JSON: {"caption": string, "hashtags": string[]}.',
    captionText:
      'Write a short Instagram caption for a post with these photos, and suggest up to 8 hashtags. ' +
      'Photos: {notes}. User notes: {prompt}. Reply as JSON: {"caption": string, "hashtags": string[]}.',
    plan: [
      'You are a photo editor making one Instagram post from these photos. Reply only with JSON.',
      'Choose: order (photo numbers; the first fills the largest or first slot, so put the strongest, most eye-catching photo first and keep similar photos apart),',
      'style ({layoutStyles}; hero suits 3-5 photos with one standout, grid suits 6 or more, collage feels casual),',
      'a short caption in a natural, warm voice (one or two sentences, at most one emoji), up to 8 relevant hashtags, and optionally a background colour that suits the photos (#rrggbb).',
      'The person wants: {want}',
      'Canvas: {width} x {height}.',
      'This is a seamless carousel of {slides} slides people swipe through, left to right. Order is the swipe order: open with the strongest photo. collage puts a photo across every seam (best up to {maxSeamPhotos} photos); grid makes a clean panorama.',
      'Photos: {photos}',
    ],
  },
};
