import type { AiService, CanvasSnapshot } from '../../core';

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
  const STOP = new Set(['photo', 'picture', 'image', 'with', 'over', 'above', 'from', 'seen', 'that', 'this', 'frame']);
  const words = new Set(text.split(/\W+/).filter((w) => w.length > 3 && !STOP.has(w)));
  for (const f of s.frames) {
    const own = [...(f.tags ?? []), ...(f.description?.toLowerCase().split(/\W+/) ?? [])];
    if (own.some((w) => words.has(w.toLowerCase())) && !out.includes(f)) out.push(f);
  }
  if (!out.length && /\b(it|this|that|selected)\b/.test(text)) {
    const sel = s.frames.find((f) => f.id === s.selectedId);
    if (sel) out.push(sel);
  }
  if (!out.length && s.frames.length === 1) out.push(s.frames[0]);
  return out;
}

function place(where: string, f: Snap, s: CanvasSnapshot) {
  const { width: W, height: H } = s.canvas;
  const m = 40;
  let x = W / 2;
  let y = H / 2;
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

  // "make it a 3-photo grid", "grid of 4", "arrange them side by side", "hero layout", "make a collage".
  const LAYOUT_WORDS = /\b(grid|layout|collage|arrange|side by side|columns|rows|stacked|hero)\b/;
  if (LAYOUT_WORDS.test(t) && !/\bmove\b/.test(t)) {
    const WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
    const m = t.match(/\b(\d+|one|two|three|four|five|six)[\s-]*(?:photos?|pics?|pictures?|images?|frames?|slots?|up)?[\s-]*(?:grid|layout|collage)/) ?? t.match(/\b(?:grid|layout|collage) (?:of|with|for) (\d+|one|two|three|four|five|six)\b/);
    const count = m ? (WORDS[m[1]] ?? Number(m[1])) : /side by side/.test(t) ? 2 : undefined;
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

  if (/background|bg/.test(t)) {
    const c = Object.keys(COLORS).find((k) => t.includes(k));
    const hex = t.match(/#[0-9a-f]{6}\b/)?.[0];
    const color = hex ?? (c ? COLORS[c] : undefined);
    if (color) return { commands: [{ type: 'set_background', color }], reply: `Background set to ${c ?? color}.` };
  }
  if (/\b(swap|switch|exchange)\b/.test(t)) {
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
  if (/\b(bigger|larger|enlarge|grow|increase)\b/.test(t)) {
    if (!f) return need();
    return { commands: [{ type: 'scale', id: f.id, factor: 1.25 }], reply: `Made ${n(f)} bigger.` };
  }
  if (/\b(smaller|shrink|reduce|decrease)\b/.test(t)) {
    if (!f) return need();
    return { commands: [{ type: 'scale', id: f.id, factor: 0.8 }], reply: `Made ${n(f)} smaller.` };
  }
  if (/\b(straighten|level)\b/.test(t)) {
    if (!f) return need();
    return { commands: [{ type: 'rotate', id: f.id, degrees: 0 }], reply: `Straightened ${n(f)}.` };
  }
  if (/\b(rotate|turn|tilt)\b/.test(t)) {
    if (!f) return need();
    const deg = Number(t.match(/(-?\d+)\s*(?:deg|°|degrees)?/)?.[1] ?? 15);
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
