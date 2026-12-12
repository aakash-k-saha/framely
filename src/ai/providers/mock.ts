import type { AiService, CanvasSnapshot, DesignPlan, DesignPlanInput } from '../../core';

/**
 * A rule-based stand-in for the model. It understands a few common phrasings so the
 * chat works in the web preview and in tests, without loading a model.
 */
type Snap = CanvasSnapshot['frames'][number];

const ORDINALS: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6 };
const COLORS: Record<string, string> = {
  white: '#ffffff', black: '#111111', red: '#e4002b', blue: '#2f6fed', green: '#2e9e5b', yellow: '#ffd23f',
  pink: '#ff8fb1', orange: '#ff7a1a', purple: '#7b4bd6', grey: '#9aa0a6', gray: '#9aa0a6', beige: '#efe6d8',
};
const NUM = String.raw`(\d+|one|two|three|four|five|six|first|second|third|fourth|fifth|sixth|last)`;
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };

function toIndex(word: string, count: number): number {
  if (word === 'last') return count;
  return Number(word) || ORDINALS[word] || WORDS[word] || 0;
}

function findFrames(text: string, s: CanvasSnapshot): Snap[] {
  const out: Snap[] = [];
  const re = new RegExp(String.raw`(?:frame|photo|picture|image|pic)\s+${NUM}|${NUM}\s+(?:frame|photo|picture|image|pic)`, 'g');
  for (const m of text.matchAll(re)) {
    const f = s.frames[toIndex(m[1] ?? m[2], s.frames.length) - 1];
    if (f && !out.includes(f)) out.push(f);
  }
  // "frame 1 and 2": the second number shares the first one's noun.
  const pair = text.match(new RegExp(String.raw`(?:frames?|photos?|pictures?|images?|pics?)\s+${NUM}\s+(?:and|&|with)\s+${NUM}\b`));
  if (pair) {
    const f = s.frames[toIndex(pair[2], s.frames.length) - 1];
    if (f && !out.includes(f)) out.push(f);
  }
  // Content references ("the beach photo") use the photo's tags and description.
  const STOP = new Set([
    'photo', 'photos', 'picture', 'pictures', 'image', 'images', 'pic', 'with', 'over', 'above', 'from', 'seen', 'that', 'this', 'frame',
    'the', 'and', 'one', 'two', 'all', 'put', 'its', 'top', 'big', 'set', 'use', 'for', 'bit', 'make', 'move', 'left', 'right',
  ]);
  const words = new Set(text.split(/\W+/).filter((w) => w.length >= 3 && !STOP.has(w)));
  for (const f of s.frames) {
    const own = [...(f.tags ?? []), ...(f.description?.toLowerCase().split(/\W+/) ?? [])];
    if (own.some((w) => words.has(w.toLowerCase())) && !out.includes(f)) out.push(f);
  }
  // "the title", "the heading": the text box, when there is exactly one.
  const texts = s.frames.filter((f) => f.text);
  if (!out.length && /\b(title|heading|headline|text|caption|words|lettering)\b/.test(text) && texts.length === 1) out.push(texts[0]);
  // "this one", "a little smaller please": whatever is selected.
  if (!out.length) {
    const sel = s.frames.find((f) => f.id === s.selectedId);
    if (sel) out.push(sel);
  }
  if (!out.length && s.frames.length === 1) out.push(s.frames[0]);
  return out;
}

function place(where: string, f: Snap, s: CanvasSnapshot) {
  const { width: W, height: H } = s.canvas;
  const m = 40;
  const centre = /\b(centre|center|middle)\b/.test(where);
  let x = centre ? W / 2 : f.x;
  let y = centre ? H / 2 : f.y;
  if (/left/.test(where)) x = m + f.width / 2;
  if (/right/.test(where)) x = W - m - f.width / 2;
  if (/top/.test(where)) y = m + f.height / 2;
  if (/bottom/.test(where)) y = H - m - f.height / 2;
  return { x: Math.round(x), y: Math.round(y) };
}

export function mockParse(message: string, s: CanvasSnapshot): { commands: unknown[]; reply: string } {
  const t = message.toLowerCase();
  const frames = findFrames(t, s);
  const f = frames[0];
  const n = (fr: Snap) => `frame ${fr.n}`;
  const need = () => ({ commands: [], reply: 'Which frame? Try "frame 2" or tap one first.' });

  // "one big photo and two small ones": a hero layout.
  const hero = t.match(/\bone (?:big|large|main|hero)\b.*\b(one|two|three|four|five|\d) (?:small|little|smaller)/);
  if (hero) {
    const NUMS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };
    return { commands: [{ type: 'apply_layout', count: 1 + (NUMS[hero[1]] ?? Number(hero[1])), style: 'hero' }], reply: 'Done.' };
  }
  // "make it a 3-photo grid", "grid of 4", "arrange them side by side", "hero layout", "make a collage".
  const LAYOUT_WORDS = /\b(grid|layout|collage|arrange|side by side|columns|rows|stacked|hero)\b/;
  if (LAYOUT_WORDS.test(t) && !/\bmove\b/.test(t)) {
    const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
    const m = t.match(/\b(\d+|one|two|three|four|five|six)[\s-]*(?:photos?|pics?|pictures?|images?|frames?|slots?|up)?[\s-]*(?:grid|layout|collage)/) ?? t.match(/\b(?:grid|layout|collage) (?:of|with|for) (\d+|one|two|three|four|five|six)\b/);
    // "two by two", "3x2": rows times columns.
    const grid = t.match(/\b(\d|one|two|three)\s*(?:by|x|×)\s*(\d|one|two|three)\b/);
    const count = grid ? (WORDS[grid[1]] ?? Number(grid[1])) * (WORDS[grid[2]] ?? Number(grid[2])) : m ? (WORDS[m[1]] ?? Number(m[1])) : /side by side/.test(t) ? 2 : undefined;
    const style = /\bhero|big one|feature\b/.test(t) ? 'hero' : /\bcollage|scatter/.test(t) ? 'collage' : /\bside by side|columns\b/.test(t) ? 'columns' : /\brows|stacked\b/.test(t) ? 'rows' : 'grid';
    return { commands: [{ type: 'apply_layout', ...(count ? { count } : {}), style }], reply: 'Done.' };
  }

  const SIZES: Record<string, [number, number]> = { story: [1080, 1920], square: [1080, 1080], portrait: [1080, 1350], post: [1080, 1350], landscape: [1080, 566] };
  const fmt = t.match(/\b(story|square|portrait|post|landscape)\b/);
  if (fmt && /\b(make|change|switch|turn|format|resize)\b/.test(t) && !/\bframe|photo\b/.test(t)) {
    const [width, height] = SIZES[fmt[1]];
    return { commands: [{ type: 'set_size', width, height }], reply: `Canvas is now ${fmt[1]} size (${width} × ${height}).` };
  }

  // "add text Summer in Rome", "add a title 'Weekend'": a text box in the upper third.
  const add = message.match(/\badd\s+(?:a\s+)?(?:text|title|caption|heading|words?)\s*(?:saying|that says|:)?\s*["'“‘]?([^"'”’]+?)["'”’]?\s*$/i);
  if (add && add[1].trim()) {
    const content = add[1].trim();
    return {
      commands: [{ type: 'add_text', content, y: Math.round(s.canvas.height * (s.frames.some((fr) => fr.text && fr.y < s.canvas.height * 0.4) ? 0.88 : 0.16)), color: isDarkHex(s.canvas.background) ? '#FFFFFF' : '#111113' }],
      reply: `Added the text "${content}". Tap it to change the font, size or colour.`,
    };
  }

  // write "Good vibes only" in the middle
  const write = message.match(/\b(?:write|put|type)\s+["“'‘](.+?)["”'’]/i);
  if (write) {
    const where = /\b(middle|centre|center)\b/.test(t) ? 0.5 : /\bbottom\b/.test(t) ? 0.88 : 0.16;
    return {
      commands: [{ type: 'add_text', content: write[1].trim(), y: Math.round(s.canvas.height * where), color: isDarkHex(s.canvas.background) ? '#FFFFFF' : '#111113' }],
      reply: `Added the text "${write[1].trim()}".`,
    };
  }

  // Text styling: colour, font and wording of the text box.
  const tf = f?.text ? f : undefined;
  if (tf && !/background|bg/.test(t)) {
    const colour = Object.keys(COLORS).find((k) => new RegExp(`\\b${k}\\b`).test(t)) ?? undefined;
    const hex = t.match(/#[0-9a-f]{6}\b/)?.[0];
    if (colour || hex) return { commands: [{ type: 'set_text', id: tf.id, color: hex ?? COLORS[colour!] }], reply: `Made the text ${colour ?? hex}.` };
    const FONTS: [RegExp, string, string][] = [
      [/\b(handwrit\w*|script|cursive)\b/, 'hand', 'handwritten'],
      [/\b(serif|elegant|italic|classic|fancy)\b/, 'editorial', 'editorial'],
      [/\b(bold|block|poster|display|condensed|loud)\b/, 'display', 'display'],
      [/\b(modern|clean|simple|sans)\b/, 'modern', 'modern'],
    ];
    const fnt = FONTS.find(([re]) => re.test(t));
    if (fnt && /\b(font|type|typeface|style|lettering|title|heading|text)\b/.test(t)) return { commands: [{ type: 'set_text', id: tf.id, font: fnt[1] }], reply: `Switched to the ${fnt[2]} font.` };
    const to = message.match(/\b(?:change|set|rename|edit|make)\b.*?\b(?:title|heading|headline|text|caption|it)\b.*?\bto\s+["“'‘]?(.+?)["”'’]?\s*$/i);
    if (to && to[1].trim()) return { commands: [{ type: 'set_text', id: tf.id, content: to[1].trim() }], reply: `Changed the text to "${to[1].trim()}".` };
  }

  // Size words that are not just "bigger" / "smaller".
  if (f && /\b(fill|cover)\b.*\b(canvas|screen|page|everything|whole)\b|\bfull[ -]?(bleed|screen|size)\b/.test(t)) {
    const { width: W, height: H } = s.canvas;
    return { commands: [{ type: 'resize', id: f.id, width: W, height: H }, { type: 'move', id: f.id, x: W / 2, y: H / 2 }, { type: 'rotate', id: f.id, degrees: 0 }], reply: `${n(f)} now fills the canvas.` };
  }
  if (f && /\b(twice|double)\b/.test(t)) return { commands: [{ type: 'scale', id: f.id, factor: 2 }], reply: `Made ${n(f)} twice as big.` };
  if (f && /\bhalf\b/.test(t)) return { commands: [{ type: 'scale', id: f.id, factor: 0.5 }], reply: `Made ${n(f)} half the size.` };

  if (/background|bg/.test(t)) {
    const c = Object.keys(COLORS).find((k) => t.includes(k));
    const hex = t.match(/#[0-9a-f]{6}\b/)?.[0];
    const color = hex ?? (c ? COLORS[c] : undefined);
    if (color) return { commands: [{ type: 'set_background', color }], reply: `Background set to ${c ?? color}.` };
  }
  if (/\b(swap|switch|exchange)\b/.test(t)) {
    const photos = s.frames.filter((fr) => fr.hasPhoto);
    if (frames.length < 2 && photos.length === 2 && /\b(two|both|them|pictures|photos|images)\b/.test(t)) frames.splice(0, frames.length, ...photos);
    if (frames.length < 2) return { commands: [], reply: 'Name two frames, like "swap frame 1 and frame 2".' };
    return { commands: [{ type: 'swap', a: frames[0].id, b: frames[1].id }], reply: `Swapped the photos in ${n(frames[0])} and ${n(frames[1])}.` };
  }
  if (/\b(duplicate|copy|clone)\b/.test(t)) {
    if (!f) return need();
    return { commands: [{ type: 'duplicate', id: f.id }], reply: `Duplicated ${n(f)}.` };
  }
  if (/\b(delete|remove|get rid of)\b/.test(t)) {
    if (!f) return need();
    return { commands: frames.map((fr) => ({ type: 'delete', id: fr.id })), reply: `Deleted ${frames.map(n).join(' and ')}.` };
  }
  if (/\b(front|top layer|forward)\b/.test(t) && /\b(bring|move|put)\b/.test(t) && f)
    return { commands: [{ type: 'reorder', id: f.id, to: 'front' }], reply: `Brought ${n(f)} to the front.` };
  if (/\b(back|behind|backward)\b/.test(t) && /\b(send|move|put)\b/.test(t) && f)
    return { commands: [{ type: 'reorder', id: f.id, to: 'back' }], reply: `Sent ${n(f)} to the back.` };
  const little = /\b(little|bit|slightly|touch)\b/.test(t);
  if (/\b(bigger|larger|enlarge|grow|increase)\b/.test(t)) {
    if (!f) return need();
    return { commands: [{ type: 'scale', id: f.id, factor: little ? 1.1 : 1.25 }], reply: `Made ${n(f)} bigger.` };
  }
  if (/\b(smaller|shrink|reduce|decrease)\b/.test(t)) {
    if (!f) return need();
    return { commands: [{ type: 'scale', id: f.id, factor: little ? 0.9 : 0.8 }], reply: `Made ${n(f)} smaller.` };
  }
  if (/\b(straighten|level)\b/.test(t)) {
    if (!f) return need();
    return { commands: [{ type: 'rotate', id: f.id, degrees: 0 }], reply: `Straightened ${n(f)}.` };
  }
  if (/\b(rotate|turn|tilt)\b/.test(t)) {
    if (!f) return need();
    if (/upside down/.test(t)) return { commands: [{ type: 'rotate_by', id: f.id, degrees: 180 }], reply: `Turned ${n(f)} upside down.` };
    const deg = Number(t.match(/(-?\d+)\s*(?:deg|°)/)?.[1] ?? (little ? 5 : 15));
    const sign = /\b(left|anti|counter)/.test(t) ? -1 : 1;
    return { commands: [{ type: 'rotate_by', id: f.id, degrees: sign * Math.abs(deg) }], reply: `Rotated ${n(f)} by ${sign * Math.abs(deg)}°.` };
  }
  if (/\b(centre|center|middle)\b/.test(t) || /\b(move|put|place|drag)\b.*\b(top|bottom)?\s*(left|right|top|bottom|corner)\b/.test(t)) {
    if (!f) return need();
    const where = t.replace(/.*\b(to|in|at|into)\b/, '');
    const isTo = /\b(to|in|at|into)\b/.test(t) || /\b(centre|center|middle)\b/.test(t);
    if (isTo) {
      const p = place(where, f, s);
      return { commands: [{ type: 'move', id: f.id, ...p }], reply: `Moved ${n(f)}.` };
    }
  }
  const dir = t.match(/\b(left|right|up|down)\b/);
  if (dir && /\b(move|nudge|shift|push|drag)\b/.test(t)) {
    if (!f) return need();
    const amt = Number(t.match(/(\d+)\s*(?:px|pixels)/)?.[1] ?? 100);
    const [dx, dy] = ({ left: [-amt, 0], right: [amt, 0], up: [0, -amt], down: [0, amt] } as Record<string, number[]>)[dir[1]];
    return { commands: [{ type: 'move_by', id: f.id, dx, dy }], reply: `Moved ${n(f)} ${dir[1]}.` };
  }
  return {
    commands: [],
    reply: 'Sorry, I didn\'t get that. Try "move frame 1 to the top right", "make frame 2 bigger", "rotate it 10 degrees" or "swap frame 1 and 2".',
  };
}

// One object, so useSyncExternalStore sees a stable value.
const PREVIEW_STATUS = { state: 'preview', detail: 'Preview: simple built-in rules, no model' } as const;

export function createMockAiService(latencyMs = 0): AiService {
  return {
    name: 'Mock assistant (no model)',
    status: () => PREVIEW_STATUS,
    onStatus: () => () => {},
    async parseCommands({ snapshot, message }) {
      // A short pause so the UI's thinking state is visible, roughly like a fast on-device model.
      await new Promise((r) => setTimeout(r, latencyMs));
      return mockParse(message, snapshot);
    },
    async describePhoto() {
      // No model, so nothing to say about a photo the user picked.
      return { description: '', tags: [] };
    },
    async writeCaption({ prompt, notes = [] }) {
      await new Promise((r) => setTimeout(r, latencyMs));
      return mockCaption(prompt, notes);
    },
    async planDesign(input) {
      await new Promise((r) => setTimeout(r, latencyMs));
      return mockPlan(input);
    },
    async dispose() {},
  };
}

function isDarkHex(hex: string): boolean {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 128;
}

/** A caption built from the photos' stored descriptions, so the preview shows the flow. */
export function mockCaption(prompt: string, notes: string[]): { caption: string; hashtags: string[] } {
  const words = notes.join(' ').toLowerCase().split(/\W+/);
  const pick = (opts: [RegExp, string][]) => opts.find(([re]) => words.some((w) => re.test(w)))?.[1];
  const scene =
    pick([
      [/^(blossom|tulips?|flowers?)$/, 'Chasing blooms'],
      [/^(waterfall|lake|water)$/, 'Slow days by the water'],
      [/^(greenhouse|plants?|fern|cactus|leaf|bamboo)$/, 'Lost in the green'],
      [/^(dress|red)$/, 'Red, always'],
    ]) ?? 'Little moments';
  const tags = new Set<string>();
  for (const [re, tag] of [
    [/^(blossom|tulips?|flowers?|spring)$/, '#springvibes'],
    [/^(greenhouse|plants?|fern|cactus|leaf|bamboo|green)$/, '#plantlife'],
    [/^(waterfall|lake|water|nature)$/, '#naturelovers'],
    [/^(portrait|woman|person|face)$/, '#portrait'],
    [/^(dress|red)$/, '#ootd'],
  ] as [RegExp, string][]) if (words.some((w) => re.test(w))) tags.add(tag);
  tags.add('#photodump');
  // The rules cannot follow free-form notes, so only an explicit mood word changes the tone.
  const mood = prompt.toLowerCase().match(/\b(funny|cosy|cozy|dreamy|moody|short)\b/)?.[1];
  const tail = mood === 'funny' ? ' Plants are my therapists.' : mood === 'dreamy' ? ' Soft light, slow hours.' : '';
  return { caption: `${scene}.${tail} ✨`, hashtags: [...tags].slice(0, 6) };
}

/**
 * Rule-based "Make it for me": people and portraits lead (they make the best hero), similar
 * photos are spread apart, the style follows the count, and the caption comes from the notes.
 */
export function mockPlan(input: DesignPlanInput): DesignPlan {
  const score = (p: DesignPlanInput['photos'][number]) => {
    const words = `${p.description ?? ''} ${(p.tags ?? []).join(' ')}`.toLowerCase();
    return (/(woman|man|person|portrait|face|girl|boy|people)/.test(words) ? 3 : 0) + (p.shape === 'portrait' ? 1 : 0) + (p.description ? 0.5 : 0);
  };
  const sorted = [...input.photos].sort((a, b) => score(b) - score(a) || a.n - b.n);
  // Spread photos that share a first tag, so two greenhouse shots do not sit side by side.
  const order: number[] = [];
  const pool = [...sorted];
  while (pool.length) {
    const last = input.photos.find((p) => p.n === order[order.length - 1]);
    const i = pool.findIndex((p) => !last || (p.tags?.[0] ?? p.n) !== (last.tags?.[0] ?? -1));
    order.push(pool.splice(i < 0 ? 0 : i, 1)[0].n);
  }
  const count = input.photos.length;
  const slides = input.canvas.slides ?? 1;
  // A carousel looks best with prints across the seams, while they fit; a plain post by count.
  const style: DesignPlan['style'] = slides > 1 ? (count <= 2 * slides - 1 ? 'collage' : 'grid') : count === 2 ? 'columns' : count <= 5 ? 'hero' : 'grid';
  const cap = mockCaption(input.prompt ?? '', input.photos.map((p) => [p.description, p.tags?.join(' ')].filter(Boolean).join(' ')));
  return { order, style, caption: cap.caption, hashtags: cap.hashtags };
}
