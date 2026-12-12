import { halfExtents, type Frame, type Project } from '../../core';

/**
 * The assistant eval set (PRD 5.5): realistic requests on small canvases, each with a check
 * on the resulting design, not on the exact commands. Any provider that can turn words into
 * commands can be scored with it: the built-in rules in tests, the real model on a Mac
 * (scripts/eval.ts with llama-server), or on the phone later.
 */
export type Category = 'position' | 'size' | 'rotate' | 'layers' | 'delete & copy' | 'swap' | 'by content' | 'text' | 'canvas' | 'layout' | 'unclear';

export interface EvalCase {
  id: string;
  category: Category;
  fixture: keyof typeof FIXTURES;
  selected?: string;
  message: string;
  /** Returns null when the result is right, otherwise what was wrong. */
  check: (before: Project, after: Project, reply: string) => string | null;
}

const W = 1080;
const H = 1350;
const photo = (uri: string, description: string, tags: string[]) => ({ uri, width: 1000, height: 1250, description, tags });
const box = (id: string, x: number, y: number, w: number, h: number, p: Frame['photo'], rotation = 0): Frame => ({ id, x, y, width: w, height: h, rotation, photo: p });

const beach = photo('beach.jpg', 'Waves on a sandy beach at sunset', ['beach', 'sea', 'sunset', 'sand']);
const city = photo('city.jpg', 'Tall buildings in a city at night', ['city', 'buildings', 'night', 'lights']);
const dog = photo('dog.jpg', 'A brown dog running on grass', ['dog', 'pet', 'grass', 'brown']);
const cake = photo('cake.jpg', 'Birthday cake with candles', ['cake', 'birthday', 'candles', 'party']);

const project = (frames: Frame[], extra: Partial<Project> = {}): Project => ({ id: 'p', name: 'Eval', width: W, height: H, background: '#ffffff', frames, ...extra });
const title = (content: string, y = 160): Frame => ({
  id: 't1', x: W / 2, y, width: 860, height: 110, rotation: 0, photo: null,
  text: { content, font: 'editorial', size: 90, color: '#111113', align: 'center' },
});

export const FIXTURES = {
  /** Three photos: beach top left, city top right, dog bottom centre. */
  three: project([box('a', 300, 380, 440, 560, beach), box('b', 780, 380, 440, 560, city), box('c', 540, 1000, 520, 520, dog)]),
  /** One photo in the middle. */
  single: project([box('a', 540, 675, 600, 750, beach)]),
  /** Two overlapping, tilted photos and a title. */
  titled: project([box('a', 400, 760, 460, 600, cake, -4), box('b', 700, 700, 460, 600, dog, 5), title('Happy birthday')]),
  /** Nothing yet. */
  empty: project([]),
  /** Four photos, tilted and overlapping on a dark background, like a first rough collage. */
  messy: project([box('a', 380, 420, 500, 600, beach, -8), box('b', 640, 520, 480, 560, city, 6), box('c', 420, 900, 460, 520, dog, 4), box('d', 720, 980, 420, 500, cake, -5)], { background: '#1c1c1e' }),
};

// ---- checks ---------------------------------------------------------------------------
const get = (p: Project, id: string) => p.frames.find((f) => f.id === id);
const area = (f: Frame) => f.width * f.height;
const same = (a: Project, b: Project) => JSON.stringify(a.frames) === JSON.stringify(b.frames) && a.background === b.background && a.width === b.width && a.height === b.height;
const all = (...rs: (string | null)[]) => rs.find((r) => r) ?? null;
const need = (ok: boolean, why: string) => (ok ? null : why);

const exists = (id: string) => (_b: Project, a: Project) => need(!!get(a, id), `frame ${id} is gone`);
const movedBy = (id: string, dx: -1 | 0 | 1, dy: -1 | 0 | 1, min = 40) => (b: Project, a: Project) => {
  const f0 = get(b, id);
  const f1 = get(a, id);
  if (!f0 || !f1) return `frame ${id} missing`;
  const mx = f1.x - f0.x;
  const my = f1.y - f0.y;
  return all(
    dx ? need(Math.sign(mx) === dx && Math.abs(mx) >= min, `x moved ${Math.round(mx)}`) : need(Math.abs(mx) < min, `x moved ${Math.round(mx)} but should stay`),
    dy ? need(Math.sign(my) === dy && Math.abs(my) >= min, `y moved ${Math.round(my)}`) : need(Math.abs(my) < min, `y moved ${Math.round(my)} but should stay`),
  );
};
/** Where a frame ended up, by thirds of the canvas: 'left' | 'center' | 'right' and 'top' | 'middle' | 'bottom'. */
const region = (f: Frame, p: Project) => ({
  h: f.x < p.width / 3 ? 'left' : f.x > (2 * p.width) / 3 ? 'right' : 'center',
  v: f.y < p.height / 3 ? 'top' : f.y > (2 * p.height) / 3 ? 'bottom' : 'middle',
});
const inRegion = (id: string, h?: string, v?: string) => (_b: Project, a: Project) => {
  const f = get(a, id);
  if (!f) return `frame ${id} missing`;
  const r = region(f, a);
  return all(h ? need(r.h === h, `ended ${r.h}, wanted ${h}`) : null, v ? need(r.v === v, `ended ${r.v}, wanted ${v}`) : null);
};
const insideCanvas = (id: string) => (_b: Project, a: Project) => {
  const f = get(a, id);
  if (!f) return `frame ${id} missing`;
  const e = halfExtents(f);
  return need(f.x - e.hw >= -2 && f.x + e.hw <= a.width + 2 && f.y - e.hh >= -2 && f.y + e.hh <= a.height + 2, 'frame hangs off the canvas');
};
const scaled = (id: string, min: number, max: number) => (b: Project, a: Project) => {
  const f0 = get(b, id);
  const f1 = get(a, id);
  if (!f0 || !f1) return `frame ${id} missing`;
  const k = area(f1) / area(f0);
  return need(k >= min && k <= max, `area changed ×${k.toFixed(2)}, wanted ${min}–${max}`);
};
const rotatedTo = (id: string, deg: number) => (_b: Project, a: Project) => {
  const f = get(a, id);
  if (!f) return `frame ${id} missing`;
  const d = ((((f.rotation - deg) % 360) + 540) % 360) - 180;
  return need(Math.abs(d) <= 1, `rotation is ${f.rotation}°, wanted ${deg}°`);
};
const atIndex = (id: string, where: 'front' | 'back') => (_b: Project, a: Project) => {
  const i = a.frames.findIndex((f) => f.id === id);
  return need(where === 'front' ? i === a.frames.length - 1 : i === 0, `frame ${id} is at layer ${i + 1} of ${a.frames.length}`);
};
const deleted = (id: string) => (b: Project, a: Project) => need(!get(a, id) && a.frames.length === b.frames.length - 1, `frame ${id} should be the only one removed`);
const count = (n: number) => (_b: Project, a: Project) => need(a.frames.length === n, `${a.frames.length} frames, wanted ${n}`);
const swapped = (x: string, y: string) => (b: Project, a: Project) => {
  const [x0, y0, x1, y1] = [get(b, x), get(b, y), get(a, x), get(a, y)];
  if (!x0 || !y0 || !x1 || !y1) return 'a frame is missing';
  const photos = x1.photo?.uri === y0.photo?.uri && y1.photo?.uri === x0.photo?.uri;
  const places = Math.hypot(x1.x - y0.x, x1.y - y0.y) < 5 && Math.hypot(y1.x - x0.x, y1.y - x0.y) < 5;
  return need(photos || places, 'photos did not trade places');
};
const unchanged = () => (b: Project, a: Project, reply: string) => all(need(same(b, a), 'the design changed'), need(reply.trim().length > 0, 'no reply'));
const hasText = (pred: (t: NonNullable<Frame['text']>) => boolean, why: string) => (_b: Project, a: Project) =>
  need(a.frames.some((f) => f.text && pred(f.text)), why);
const textCount = (n: number) => (_b: Project, a: Project) => need(a.frames.filter((f) => f.text).length === n, `${a.frames.filter((f) => f.text).length} text boxes, wanted ${n}`);
const background = (pred: (hex: string) => boolean, why: string) => (_b: Project, a: Project) => need(pred(a.background.toLowerCase()), `${why} (got ${a.background})`);
const size = (w: number, h: number) => (_b: Project, a: Project) => need(a.width === w && a.height === h, `canvas is ${a.width}×${a.height}, wanted ${w}×${h}`);
const rgb = (hex: string) => {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const isBlackish = (hex: string) => rgb(hex).every((c) => c < 60);
const isWhitish = (hex: string) => rgb(hex).every((c) => c > 200);
const isPinkish = (hex: string) => { const [r, g, b] = rgb(hex); return r > 180 && b > 100 && g < r - 30; };
const isBluish = (hex: string) => { const [r, g, b] = rgb(hex); return b > 120 && b > r + 30 && b > g; };
/** A tidy layout: n photo frames, no tilt, no overlaps, all inside the canvas. */
const tidy = (n: number) => (_b: Project, a: Project) => {
  const boxes = a.frames.filter((f) => !f.text);
  if (boxes.length !== n) return `${boxes.length} photo frames, wanted ${n}`;
  if (boxes.some((f) => Math.abs(f.rotation) > 0.5)) return 'some frames are still tilted';
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const [p, q] = [boxes[i], boxes[j]];
      if (Math.abs(p.x - q.x) < (p.width + q.width) / 2 - 2 && Math.abs(p.y - q.y) < (p.height + q.height) / 2 - 2) return 'frames overlap';
    }
  return boxes.every((f) => f.x - f.width / 2 >= -2 && f.x + f.width / 2 <= a.width + 2 && f.y - f.height / 2 >= -2 && f.y + f.height / 2 <= a.height + 2) ? null : 'a frame is off the canvas';
};
const and = (...fs: ((b: Project, a: Project, r: string) => string | null)[]) => (b: Project, a: Project, r: string) => all(...fs.map((f) => f(b, a, r)));

// ---- cases ----------------------------------------------------------------------------
export const CASES: EvalCase[] = [
  // position
  { id: 'pos-1', category: 'position', fixture: 'three', message: 'move frame 3 to the top left', check: and(inRegion('c', 'left', 'top'), insideCanvas('c')) },
  { id: 'pos-2', category: 'position', fixture: 'three', message: 'Put the dog photo in the bottom right corner', check: and(inRegion('c', 'right', 'bottom'), insideCanvas('c')) },
  { id: 'pos-3', category: 'position', fixture: 'single', message: 'nudge it up a bit', check: movedBy('a', 0, -1, 10) },
  { id: 'pos-4', category: 'position', fixture: 'three', selected: 'b', message: 'move this one left by 100 pixels', check: movedBy('b', -1, 0, 80) },
  { id: 'pos-5', category: 'position', fixture: 'three', message: 'center the first photo', check: inRegion('a', 'center', 'middle') },
  { id: 'pos-6', category: 'position', fixture: 'three', message: 'move the city picture down', check: movedBy('b', 0, 1) },
  { id: 'pos-7', category: 'position', fixture: 'titled', message: 'move the cake photo to the right', check: movedBy('a', 1, 0) },
  // size
  { id: 'size-1', category: 'size', fixture: 'three', message: 'make frame 2 bigger', check: scaled('b', 1.1, 4) },
  { id: 'size-2', category: 'size', fixture: 'three', message: 'shrink the beach photo', check: scaled('a', 0.2, 0.92) },
  { id: 'size-3', category: 'size', fixture: 'single', message: 'make it twice as big', check: scaled('a', 3, 5) },
  { id: 'size-4', category: 'size', fixture: 'three', selected: 'c', message: 'a little smaller please', check: scaled('c', 0.5, 0.95) },
  { id: 'size-5', category: 'size', fixture: 'single', message: 'make the photo fill the whole canvas', check: (b, a) => { const f = get(a, 'a'); return f ? need(f.width >= a.width - 4 && f.height >= a.height - 4, `photo is ${f.width}×${f.height}`) : 'missing'; } },
  // rotate
  { id: 'rot-1', category: 'rotate', fixture: 'three', message: 'rotate frame 1 by 15 degrees', check: rotatedTo('a', 15) },
  { id: 'rot-2', category: 'rotate', fixture: 'messy', message: 'straighten the beach photo', check: rotatedTo('a', 0) },
  { id: 'rot-3', category: 'rotate', fixture: 'single', message: 'turn it upside down', check: rotatedTo('a', 180) },
  { id: 'rot-4', category: 'rotate', fixture: 'three', selected: 'b', message: 'tilt it slightly to the left', check: (b, a) => { const f = get(a, 'b'); return f ? need(f.rotation < -1 && f.rotation >= -20, `rotation ${f.rotation}`) : 'missing'; } },
  // layers
  { id: 'layer-1', category: 'layers', fixture: 'messy', message: 'bring the beach photo to the front', check: atIndex('a', 'front') },
  { id: 'layer-2', category: 'layers', fixture: 'messy', message: 'send the last photo to the back', check: atIndex('d', 'back') },
  { id: 'layer-3', category: 'layers', fixture: 'messy', selected: 'b', message: 'put this behind everything', check: atIndex('b', 'back') },
  // delete & copy
  { id: 'del-1', category: 'delete & copy', fixture: 'three', message: 'delete the city photo', check: deleted('b') },
  { id: 'del-2', category: 'delete & copy', fixture: 'three', message: 'remove frame 3', check: deleted('c') },
  { id: 'del-3', category: 'delete & copy', fixture: 'three', message: 'duplicate the dog', check: and(count(4), exists('c')) },
  { id: 'del-4', category: 'delete & copy', fixture: 'titled', message: 'get rid of the title', check: and(textCount(0), count(2)) },
  // swap
  { id: 'swap-1', category: 'swap', fixture: 'three', message: 'swap frame 1 and 2', check: swapped('a', 'b') },
  { id: 'swap-2', category: 'swap', fixture: 'three', message: 'switch the beach and the dog photos', check: swapped('a', 'c') },
  { id: 'swap-3', category: 'swap', fixture: 'titled', message: 'swap the two pictures', check: swapped('a', 'b') },
  // by content (needs the photo descriptions)
  { id: 'content-1', category: 'by content', fixture: 'three', message: 'make the sunset one bigger', check: scaled('a', 1.1, 4) },
  { id: 'content-2', category: 'by content', fixture: 'three', message: 'delete the night photo', check: deleted('b') },
  // The dog photo starts at 5°, so "rotate 10 degrees" can fairly mean to 10° or by 10° (15°).
  { id: 'content-3', category: 'by content', fixture: 'titled', message: 'rotate the pet picture 10 degrees', check: (b, a) => (rotatedTo('b', 10)(b, a) && rotatedTo('b', 15)(b, a)) },
  { id: 'content-4', category: 'by content', fixture: 'messy', message: 'move the birthday photo to the top', check: inRegion('d', undefined, 'top') },
  // text
  { id: 'text-1', category: 'text', fixture: 'three', message: 'add a title that says Summer trip', check: hasText((t) => /summer trip/i.test(t.content), 'no "Summer trip" text') },
  { id: 'text-2', category: 'text', fixture: 'titled', message: 'change the title to Happy 30th!', check: and(textCount(1), hasText((t) => /happy 30th/i.test(t.content), 'title not changed')) },
  { id: 'text-3', category: 'text', fixture: 'titled', message: 'make the title orange', check: hasText((t) => { const [r, g, b] = rgb(t.color); return r > 200 && g > 60 && g < 190 && b < 100; }, 'title is not orange') },
  { id: 'text-4', category: 'text', fixture: 'titled', message: 'use a handwritten font for the title', check: hasText((t) => t.font === 'hand', 'font is not handwritten') },
  { id: 'text-5', category: 'text', fixture: 'titled', message: 'make the heading bigger', check: hasText((t) => t.size > 95, 'title did not grow') },
  { id: 'text-6', category: 'text', fixture: 'empty', message: 'write "Good vibes only" in the middle', check: hasText((t) => /good vibes only/i.test(t.content), 'text missing') },
  // canvas
  { id: 'canvas-1', category: 'canvas', fixture: 'three', message: 'make the background black', check: background(isBlackish, 'background is not black') },
  { id: 'canvas-2', category: 'canvas', fixture: 'three', message: 'pastel pink background please', check: background(isPinkish, 'background is not pink') },
  { id: 'canvas-3', category: 'canvas', fixture: 'titled', message: 'turn this into a story', check: size(1080, 1920) },
  { id: 'canvas-4', category: 'canvas', fixture: 'single', message: 'make it square', check: size(1080, 1080) },
  { id: 'canvas-5', category: 'canvas', fixture: 'empty', message: 'set the background to navy blue', check: background(isBluish, 'background is not blue') },
  { id: 'canvas-6', category: 'canvas', fixture: 'messy', message: 'white background', check: background(isWhitish, 'background is not white') },
  // layout
  { id: 'layout-1', category: 'layout', fixture: 'messy', message: 'make it a 4-photo grid', check: tidy(4) },
  { id: 'layout-2', category: 'layout', fixture: 'messy', message: 'arrange them in a neat grid', check: tidy(4) },
  { id: 'layout-3', category: 'layout', fixture: 'titled', message: 'put the photos side by side', check: and(tidy(2), textCount(1)) },
  { id: 'layout-4', category: 'layout', fixture: 'messy', message: 'make it a 3 photo collage', check: (b, a) => need(a.frames.filter((f) => f.photo).length === 3, 'should keep 3 photos') },
  { id: 'layout-5', category: 'layout', fixture: 'three', message: 'one big photo and two small ones', check: (b, a) => { const r = tidy(3)(b, a); if (r) return r; const areas = a.frames.filter((f) => !f.text).map(area).sort((x, y) => y - x); return need(areas[0] > areas[1] * 1.3, 'no hero photo'); } },
  // unclear: nothing should change, and the reply should help
  { id: 'unclear-1', category: 'unclear', fixture: 'three', message: 'make it pop', check: unchanged() },
  { id: 'unclear-2', category: 'unclear', fixture: 'three', message: 'bake me a cake', check: unchanged() },
  { id: 'unclear-3', category: 'unclear', fixture: 'empty', message: 'move the photo left', check: unchanged() },
  { id: 'unclear-4', category: 'unclear', fixture: 'three', message: 'delete frame 7', check: unchanged() },
];

/**
 * Held out: other phrasings of the same kinds of request, written before any tuning and never
 * tuned against. The gap between CASES and HELD_OUT shows how much a score is overfitting.
 */
export const HELD_OUT: EvalCase[] = [
  { id: 'ho-1', category: 'position', fixture: 'three', message: 'could you shift the beach shot over to the right side', check: movedBy('a', 1, 0) },
  { id: 'ho-2', category: 'position', fixture: 'three', message: 'stick the third one at the very top', check: inRegion('c', undefined, 'top') },
  { id: 'ho-3', category: 'size', fixture: 'three', message: 'enlarge the skyline photo', check: scaled('b', 1.1, 4) },
  { id: 'ho-4', category: 'size', fixture: 'single', message: 'scale it down to half', check: scaled('a', 0.15, 0.4) },
  { id: 'ho-5', category: 'rotate', fixture: 'messy', message: 'fix the angle of the city pic so it is straight', check: rotatedTo('b', 0) },
  { id: 'ho-6', category: 'rotate', fixture: 'single', message: 'spin it 90 degrees clockwise', check: rotatedTo('a', 90) },
  { id: 'ho-7', category: 'layers', fixture: 'messy', message: 'the dog should be on top of everything', check: atIndex('c', 'front') },
  { id: 'ho-8', category: 'delete & copy', fixture: 'messy', message: 'I don\'t want the cake picture anymore', check: deleted('d') },
  { id: 'ho-9', category: 'delete & copy', fixture: 'single', message: 'make a copy of this photo', check: count(2) },
  { id: 'ho-10', category: 'swap', fixture: 'three', message: 'trade places between photo 2 and photo 3', check: swapped('b', 'c') },
  { id: 'ho-11', category: 'by content', fixture: 'three', message: 'the one with the buildings should go to the bottom', check: inRegion('b', undefined, 'bottom') },
  { id: 'ho-12', category: 'by content', fixture: 'messy', message: 'shrink the sea photo a bit', check: scaled('a', 0.5, 0.97) },
  { id: 'ho-13', category: 'text', fixture: 'titled', message: 'title should say Party time', check: hasText((t) => /party time/i.test(t.content), 'title not changed') },
  { id: 'ho-14', category: 'text', fixture: 'titled', message: 'can the words be white', check: hasText((t) => isWhitish(t.color), 'text is not white') },
  { id: 'ho-15', category: 'text', fixture: 'three', message: 'put a caption at the bottom saying best day ever', check: hasText((t) => /best day ever/i.test(t.content), 'caption missing') },
  { id: 'ho-16', category: 'canvas', fixture: 'three', message: 'I want a dark background', check: background((h) => rgb(h).every((c) => c < 90), 'background is not dark') },
  { id: 'ho-17', category: 'canvas', fixture: 'three', message: 'switch to instagram story format', check: size(1080, 1920) },
  { id: 'ho-18', category: 'layout', fixture: 'messy', message: 'tidy these up into a grid', check: tidy(4) },
  { id: 'ho-19', category: 'layout', fixture: 'messy', message: 'two by two grid please', check: tidy(4) },
  { id: 'ho-20', category: 'unclear', fixture: 'three', message: 'hmm not sure', check: unchanged() },
  { id: 'ho-21', category: 'unclear', fixture: 'three', message: 'what can you do?', check: unchanged() },
];
