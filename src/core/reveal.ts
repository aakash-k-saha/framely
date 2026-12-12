import type { Frame, Project } from './types';

/**
 * Before and after reveal: a ~6 second video that starts on the plain photo, full screen, then
 * builds the finished design layer by layer. Pure maths: for a time t it returns where every
 * layer is, so the app draws each video frame with the same renderer as the canvas.
 *
 * Motion presets (all defined here, no keyframe files):
 * - shrink: the main photo starts full-bleed (the "before") and shrinks into its frame.
 * - slide:  a photo slides in from the nearer side.
 * - drop:   a photo drops in from above with a little bounce and twist.
 * - write:  text writes on from left to right.
 */
export const REVEAL_SECONDS = 6;
export const REVEAL_FPS = 30;
export type RevealPreset = 'shrink' | 'slide' | 'drop' | 'write';

export interface RevealLayer {
  /** The frame as drawn at this moment (position, size, rotation animated). */
  frame: Frame;
  opacity: number;
  /** For text: how much is written, 0 to 1 (a clip from the left). */
  reveal: number;
  /** A second copy of a photo laid over the design (the "before" picture in fade and swipe). */
  cover?: boolean;
  /** Only this part of the canvas shows the layer (canvas units). */
  clip?: { x: number; y: number; width: number; height: number };
  /** Draw a white line on the clip's left edge (the swipe line). */
  edge?: boolean;
  /** One piece of a frame (a shard): a key suffix, and the part shown, in the frame's own units around its centre. */
  part?: string;
  local?: { x: number; y: number; width: number; height: number };
  /** A plain colour over the frame's rect instead of its content (the flash). */
  fill?: string;
  /** A soft drop shadow under the layer, 0 to 1 (pieces lifted off the page). */
  shadow?: number;
  /** For a fill: the corner radius (canvas units). A fill turns with frame.rotation. */
  round?: number;
}

interface Cue { id: string; preset: RevealPreset; start: number; dur: number }

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOut = (v: number) => 1 - Math.pow(1 - v, 3);
const easeInOut = (v: number) => (v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2);
const easeBack = (v: number) => { const c = 1.4; return 1 + (c + 1) * Math.pow(v - 1, 3) + c * Math.pow(v - 1, 2); };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** The main photo: the biggest one. It is the "before" picture. */
export function revealHero(p: Project): Frame | null {
  const photos = p.frames.filter((f) => f.photo && !f.text);
  return photos.reduce<Frame | null>((best, f) => (!best || f.width * f.height > best.width * best.height ? f : best), null);
}

/** When each layer comes in, and how. */
export function revealCues(p: Project, seconds = REVEAL_SECONDS): Cue[] {
  const hero = revealHero(p);
  const band = p.height * 0.15;
  const byReading = (a: Frame, b: Frame) => Math.round(a.y / band) - Math.round(b.y / band) || a.x - b.x;
  const others = p.frames.filter((f) => !f.text && f !== hero).sort(byReading);
  const texts = p.frames.filter((f) => f.text).sort(byReading);
  const cues: Cue[] = hero ? [{ id: hero.id, preset: 'shrink', start: 0.5, dur: 1.1 }] : [];
  const first = hero ? 1.3 : 0.4;
  const last = seconds - 1.2; // keep the finished design on screen at the end
  const entries = [...others, ...texts];
  const dur = 0.65;
  const step = entries.length > 1 ? Math.min(0.32, Math.max(0.08, (last - first - dur) / (entries.length - 1))) : 0;
  entries.forEach((f, i) => {
    const preset: RevealPreset = f.text ? 'write' : i % 2 ? 'drop' : 'slide';
    cues.push({ id: f.id, preset, start: first + i * step, dur: f.text ? 0.9 : dur });
  });
  return cues;
}

/** Every layer at time t (seconds), in drawing order. Layers that have not started are left out. */
export function revealAt(p: Project, t: number, cues = revealCues(p)): RevealLayer[] {
  const byId = new Map(cues.map((c) => [c.id, c]));
  const out: RevealLayer[] = [];
  let heroLayer: RevealLayer | null = null;
  for (const f of p.frames) {
    const c = byId.get(f.id);
    if (!c) { out.push({ frame: f, opacity: 1, reveal: 1 }); continue; }
    const k = clamp01((t - c.start) / c.dur);
    if (c.preset === 'shrink') {
      // Before: the photo fills the screen, straight. After: its place in the design.
      const e = easeInOut(k);
      heroLayer = { frame: { ...f, x: lerp(p.width / 2, f.x, e), y: lerp(p.height / 2, f.y, e), width: lerp(p.width, f.width, e), height: lerp(p.height, f.height, e), rotation: lerp(0, f.rotation, e) }, opacity: 1, reveal: 1 };
      continue;
    }
    if (t < c.start) continue;
    if (c.preset === 'write') {
      out.push({ frame: f, opacity: clamp01(k * 4), reveal: easeOut(k) });
    } else if (c.preset === 'slide') {
      const fromLeft = f.x < p.width / 2;
      const dx = (fromLeft ? -1 : 1) * (p.width * 0.55);
      out.push({ frame: { ...f, x: f.x + dx * (1 - easeOut(k)) }, opacity: clamp01(k * 2.5), reveal: 1 });
    } else {
      const e = easeBack(k);
      out.push({ frame: { ...f, y: f.y - p.height * 0.45 * (1 - e), rotation: f.rotation + 14 * (1 - e) }, opacity: clamp01(k * 2.5), reveal: 1 });
    }
  }
  // The main photo stays on top while it is still the "before" picture, then takes its own place.
  if (heroLayer) {
    const hero = revealHero(p)!;
    const done = t >= (byId.get(hero.id)!.start + byId.get(hero.id)!.dur);
    if (done) {
      // Back to its own place in the drawing order: after every layer drawn below it.
      const heroIndex = p.frames.indexOf(hero);
      const below = out.filter((l) => p.frames.findIndex((f) => f.id === l.frame.id) < heroIndex).length;
      out.splice(below, 0, heroLayer);
    }
    else out.push(heroLayer);
  }
  return out;
}

/** The looks a reveal can have. "build" is the default: the step-by-step build above. */
export type RevealStyle = 'build' | 'fade' | 'swipe' | 'pop' | 'slideshow' | 'zoom' | 'explode' | 'rise' | 'unbox';
export const REVEAL_STYLES: { id: RevealStyle; name: string; blurb: string }[] = [
  { id: 'build', name: 'Build', blurb: 'Your photo first, then the design builds in piece by piece.' },
  { id: 'fade', name: 'Fade', blurb: 'Your photo fades into the finished design.' },
  { id: 'swipe', name: 'Swipe', blurb: 'A line sweeps across: photo on one side, design on the other.' },
  { id: 'pop', name: 'Pop', blurb: 'Everything springs in with a playful bounce.' },
  { id: 'slideshow', name: 'Slides', blurb: 'Each photo full screen, one by one, then all fly into place.' },
  { id: 'zoom', name: 'Zoom', blurb: 'Starts close on one photo, then pulls back to the whole design.' },
  { id: 'explode', name: 'Explode', blurb: 'The design bursts apart, floats, then snaps back together.' },
  { id: 'rise', name: 'Rise', blurb: 'Pieces shoot up from the bottom, spin, and fall into place.' },
  { id: 'unbox', name: 'Unbox', blurb: 'A gift box pops open and the pieces fly out into place.' },
];

/**
 * Explode runs finished, burst, float, snap back. Set false to flip it: start burst apart, float,
 * then snap together into the design (no finished design at the start).
 */
export const EXPLODE_STARTS_FINISHED = true;

const full = (p: Project, f: Frame): Frame => ({ ...f, x: p.width / 2, y: p.height / 2, width: p.width, height: p.height, rotation: 0 });
const towards = (a: Frame, b: Frame, e: number): Frame => ({
  ...b, x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), width: lerp(a.width, b.width, e), height: lerp(a.height, b.height, e), rotation: lerp(a.rotation, b.rotation, e),
});
const all = (p: Project): RevealLayer[] => p.frames.map((frame) => ({ frame, opacity: 1, reveal: 1 }));
const isPhoto = (f: Frame) => !f.text;

/**
 * A reveal in any style: returns a function from time (seconds) to the layers to draw.
 * Every style ends on the finished design by REVEAL_SECONDS - 1.2, and holds it after that.
 */
export function revealPlayer(p: Project, style: RevealStyle = 'build'): (t: number) => RevealLayer[] {
  const hero = revealHero(p);
  if (style === 'explode') return explodePlayer(p);
  if (style === 'rise') return risePlayer(p);
  if (style === 'unbox') return unboxPlayer(p);
  if (style === 'build' || (!hero && style !== 'pop')) {
    const cues = revealCues(p);
    return (t) => revealAt(p, t, cues);
  }
  const W = p.width;
  const H = p.height;
  const before = hero ? full(p, hero) : null;

  if (style === 'fade') {
    // Hold the plain photo, then dissolve it into the design underneath.
    return (t) => {
      const k = easeInOut(clamp01((t - 1.0) / 2.4));
      return k >= 1 ? all(p) : [...all(p), { frame: before!, opacity: 1 - k, reveal: 1, cover: true }];
    };
  }

  if (style === 'swipe') {
    // The design grows from the left behind a white line; the plain photo is what is left on the right.
    return (t) => {
      const line = W * easeInOut(clamp01((t - 0.9) / 2.9));
      if (line >= W) return all(p);
      return [...all(p), { frame: before!, opacity: 1, reveal: 1, cover: true, clip: { x: line, y: 0, width: W - line, height: H }, edge: line > 0 }];
    };
  }

  if (style === 'pop') {
    // Each element springs up from small with an overshoot, in reading order.
    const band = H * 0.15;
    const order = [...p.frames].sort((a, b) => Number(!!a.text) - Number(!!b.text) || Math.round(a.y / band) - Math.round(b.y / band) || a.x - b.x);
    const step = order.length > 1 ? Math.min(0.45, 3.2 / (order.length - 1)) : 0;
    const start = new Map(order.map((f, i) => [f.id, 0.4 + i * step]));
    const DUR = 0.8;
    return (t) => p.frames.flatMap((f) => {
      const k = clamp01((t - start.get(f.id)!) / DUR);
      if (k <= 0) return [];
      const s = k >= 1 ? 1 : lerp(0.15, 1, springy(k));
      const tilt = (1 - k) * 10 * (f.x < W / 2 ? -1 : 1);
      return [{ frame: { ...scaled(f, s), rotation: f.rotation + tilt }, opacity: clamp01(k * 5), reveal: 1 }];
    });
  }

  if (style === 'slideshow') {
    // Photos one by one full screen (in drawing order, so the last one shown is the top one),
    // then the stack deals out, top photo first, into the layout. Text writes on last.
    const photos = p.frames.filter(isPhoto);
    const n = photos.length;
    const shown = Math.min(0.8, Math.max(0.3, 2.4 / n));
    const S = 0.2 + n * shown;
    const FLY = 0.9;
    const stag = n > 1 ? Math.min(0.18, 0.9 / (n - 1)) : 0;
    const flyStart = new Map(photos.map((f, i) => [f.id, S + (n - 1 - i) * stag]));
    const textStart = S + (n - 1) * stag + FLY * 0.7;
    return (t) => {
      const out: RevealLayer[] = [];
      for (const f of p.frames) {
        if (f.text) {
          const k = clamp01((t - textStart) / 0.8);
          if (k > 0) out.push({ frame: f, opacity: clamp01(k * 4), reveal: easeOut(k) });
          continue;
        }
        const i = photos.indexOf(f);
        const appear = 0.2 + i * shown;
        if (t < appear) continue;
        const k = easeInOut(clamp01((t - flyStart.get(f.id)!) / FLY));
        out.push({ frame: towards(full(p, f), f, k), opacity: i === 0 ? 1 : clamp01((t - appear) / 0.18), reveal: 1 });
      }
      return out;
    };
  }

  // zoom: a camera that starts filling the screen with the main photo (straightened) and pulls back.
  const h = hero!;
  const Z = Math.max(W / h.width, H / h.height);
  return (t) => {
    const e = easeInOut(clamp01((t - 0.8) / 3.2));
    if (e >= 1) return all(p);
    const k = lerp(Z, 1, e);
    const cx = lerp(h.x, W / 2, e);
    const cy = lerp(h.y, H / 2, e);
    const a = lerp(-h.rotation, 0, e);
    const rad = (a * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return p.frames.map((f) => {
      const dx = (f.x - cx) * k;
      const dy = (f.y - cy) * k;
      return { frame: { ...scaled(f, k), x: W / 2 + dx * cos - dy * sin, y: H / 2 + dx * sin + dy * cos, rotation: f.rotation + a }, opacity: 1, reveal: 1 };
    });
  };
}

/**
 * Explode, in five beats over 6 seconds:
 *   0.0  the finished design
 *   0.6  anticipation: the whole design squeezes in a touch
 *   0.9  impact: a white flash, and every photo shatters into shards that burst outward with
 *        spin, lifted off the page with soft shadows (front layers come closer, back ones recede)
 *   1.5  the pieces keep drifting outward and turning, never still
 *   2.9  snap: everything rushes back with an overshoot, a second flash and a small camera shake
 *   3.7  the finished design again, held to the end
 * Set EXPLODE_STARTS_FINISHED to false to start already burst apart and only snap together.
 */
function explodePlayer(p: Project): (t: number) => RevealLayer[] {
  const W = p.width;
  const H = p.height;
  const n = p.frames.length;
  // A fixed scatter (no randomness, so every play and the video match).
  const rnd = (i: number, k: number) => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  interface Piece { f: Frame; part?: string; local?: RevealLayer['local']; ox: number; oy: number; dx: number; dy: number; spin: number; depth: number; bob: number }
  const pieces: Piece[] = [];
  p.frames.forEach((f, i) => {
    const depth = n > 1 ? i / (n - 1) : 0.5; // drawing order stands in for depth
    // Photos break into a grid of shards (more for big ones); text and empty frames fly whole.
    const big = f.width * f.height > W * H * 0.2;
    const [cols, rows] = !f.photo || f.text ? [1, 1] : big ? [3, 3] : [2, 2];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const j = i * 16 + r * cols + c;
      const w = f.width / cols;
      const h = f.height / rows;
      const ox = -f.width / 2 + w * (c + 0.5); // piece centre, frame-local
      const oy = -f.height / 2 + h * (r + 0.5);
      // Its centre on the canvas, then outward from the middle of the canvas.
      const rad = (f.rotation * Math.PI) / 180;
      const px = f.x + ox * Math.cos(rad) - oy * Math.sin(rad);
      const py = f.y + ox * Math.sin(rad) + oy * Math.cos(rad);
      let ux = px - W / 2 + (rnd(j, 6) - 0.5) * W * 0.2;
      let uy = py - H / 2 + (rnd(j, 7) - 0.5) * H * 0.2;
      const len = Math.hypot(ux, uy) || 1;
      ux /= len; uy /= len;
      const dist = W * (0.08 + 0.16 * rnd(j, 2)) * (0.85 + 0.5 * depth);
      pieces.push({
        f, ox, oy, dx: ux * dist, dy: uy * dist,
        spin: (rnd(j, 3) > 0.5 ? 1 : -1) * (8 + 26 * rnd(j, 4)),
        depth, bob: rnd(j, 5) * Math.PI * 2,
        ...(cols * rows > 1 ? { part: `${r}-${c}`, local: { x: ox - w / 2, y: oy - h / 2, width: w, height: h } } : {}),
      });
    }
  });

  // How far apart (0 together, 1 burst), the squeeze, the flash and the shake at time t.
  const START = EXPLODE_STARTS_FINISHED;
  const burstAt = START ? 0.9 : -1;
  const snapAt = START ? 2.9 : 1.9;
  const SNAP = 0.8;
  // Never still: a fast burst plus a steady outward drift that runs until the snap.
  const drift = (t: number) => 0.3 * Math.max(0, t - burstAt) / (snapAt - burstAt);
  const apart = (t: number) => {
    if (t < snapAt) return START ? (t < burstAt ? 0 : easeOut(Math.min(1, (t - burstAt) / 0.6)) + drift(t)) : 1 + 0.3 * (t / snapAt);
    const k = (t - snapAt) / SNAP;
    return k >= 1 ? 0 : 1.3 * (1 - easeBack(Math.pow(k, 1.5)));
  };
  const squeeze = (t: number) => (START && t > 0.6 && t < burstAt ? 1 - 0.05 * Math.sin(((t - 0.6) / (burstAt - 0.6)) * Math.PI / 2) : 1);
  const flash = (t: number) => {
    const at = (t0: number, peak: number) => (t >= t0 && t < t0 + 0.35 ? peak * (t < t0 + 0.05 ? (t - t0) / 0.05 : 1 - (t - t0 - 0.05) / 0.3) : 0);
    return Math.max(START ? at(burstAt, 0.75) : 0, at(snapAt + SNAP - 0.05, 0.35));
  };
  const shake = (t: number) => {
    const k = (t - snapAt - SNAP + 0.05) / 0.45;
    if (k < 0 || k >= 1) return { x: 0, y: 0 };
    const amp = W * 0.012 * (1 - k);
    return { x: amp * Math.sin(k * 40), y: amp * 0.7 * Math.cos(k * 33) };
  };

  return (t) => {
    const a = apart(t);
    const sq = squeeze(t);
    const sh = shake(t);
    const fl = flash(t);
    let out: RevealLayer[];
    if (a === 0) {
      out = all(p);
      if (sq !== 1 || sh.x || sh.y) {
        out = out.map((l) => ({ ...l, frame: { ...scaled(l.frame, sq), x: W / 2 + (l.frame.x - W / 2) * sq + sh.x, y: H / 2 + (l.frame.y - H / 2) * sq + sh.y } }));
      }
    } else {
      out = pieces.map((pc) => {
        const drift = a * W * 0.018 * Math.sin(t * 2.2 + pc.bob);
        const k = lerp(1, 0.82 + 0.4 * pc.depth, Math.min(1, a));
        const rot = pc.f.rotation + pc.spin * a * (1 + 0.6 * Math.max(0, t - burstAt));
        const rad = (rot * Math.PI) / 180;
        // Where this piece's centre should be, then the frame centre that puts it there.
        const home = { x: pc.f.x + pc.ox * Math.cos((pc.f.rotation * Math.PI) / 180) - pc.oy * Math.sin((pc.f.rotation * Math.PI) / 180), y: pc.f.y + pc.ox * Math.sin((pc.f.rotation * Math.PI) / 180) + pc.oy * Math.cos((pc.f.rotation * Math.PI) / 180) };
        const cx = W / 2 + (home.x + pc.dx * a + drift - W / 2) * 1 + sh.x;
        const cy = H / 2 + (home.y + pc.dy * a + drift * 0.6 - H / 2) * 1 + sh.y;
        const ox = pc.ox * k;
        const oy = pc.oy * k;
        const frame = { ...scaled(pc.f, k), rotation: rot, x: cx - (ox * Math.cos(rad) - oy * Math.sin(rad)), y: cy - (ox * Math.sin(rad) + oy * Math.cos(rad)) };
        const local = pc.local && { x: pc.local.x * k, y: pc.local.y * k, width: pc.local.width * k, height: pc.local.height * k };
        return { frame, opacity: 1, reveal: 1, shadow: Math.max(0, Math.min(1, a)), ...(pc.part ? { part: pc.part, local } : {}) };
      });
    }
    if (fl > 0) out.push({ frame: { ...full(p, p.frames[0] ?? ({ id: 'flash' } as Frame)), id: 'flash' }, opacity: fl, reveal: 1, fill: '#FFFFFF', part: 'flash' });
    return out;
  };
}

/**
 * Rise: a fountain. Every photo is cut into shards; the shards shoot up from below the bottom
 * edge (lowest pieces first), climb past their place spinning, then fall onto it. Something is
 * always in the air from 0.3 s until the last piece lands at about 4 s, which sets off a flash
 * and a small camera shake. Then the finished design holds to the end.
 */
function risePlayer(p: Project): (t: number) => RevealLayer[] {
  const W = p.width;
  const H = p.height;
  const n = p.frames.length;
  const rnd = (i: number, k: number) => { const x = Math.sin((i + 1) * 91.17 + k * 47.89) * 24634.6345; return x - Math.floor(x); };
  interface Piece { f: Frame; part?: string; local?: RevealLayer['local']; ox: number; oy: number; hx: number; hy: number; x0: number; lift: number; spin: number; depth: number; start: number }
  const pieces: Piece[] = [];
  p.frames.forEach((f, i) => {
    const depth = n > 1 ? i / (n - 1) : 0.5;
    const big = f.width * f.height > W * H * 0.2;
    const [cols, rows] = !f.photo || f.text ? [1, 1] : big ? [3, 3] : [2, 2];
    const rad = (f.rotation * Math.PI) / 180;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const j = i * 16 + r * cols + c;
      const w = f.width / cols;
      const h = f.height / rows;
      const ox = -f.width / 2 + w * (c + 0.5);
      const oy = -f.height / 2 + h * (r + 0.5);
      const hx = f.x + ox * Math.cos(rad) - oy * Math.sin(rad);
      const hy = f.y + ox * Math.sin(rad) + oy * Math.cos(rad);
      pieces.push({
        f, ox, oy, hx, hy, depth, start: 0,
        x0: hx + (rnd(j, 1) - 0.5) * W * 0.5, // launched from a bit to one side
        lift: H * (0.1 + 0.18 * rnd(j, 2)), // how far above its place it climbs
        spin: (rnd(j, 3) > 0.5 ? 1 : -1) * (180 + 300 * rnd(j, 4)),
        ...(cols * rows > 1 ? { part: `${r}-${c}`, local: { x: ox - w / 2, y: oy - h / 2, width: w, height: h } } : {}),
      });
    }
  });
  // Lowest pieces launch first, text last, all within 0.3 to 1.9 s.
  const order = [...pieces].sort((a, b) => Number(!!a.f.text) - Number(!!b.f.text) || b.hy - a.hy);
  const FLIGHT = 2.1;
  order.forEach((pc, i) => { pc.start = 0.3 + (order.length > 1 ? (i / (order.length - 1)) * 1.6 : 0); });
  const landAt = 0.3 + 1.6 + FLIGHT;
  const flash = (t: number) => (t >= landAt && t < landAt + 0.35 ? 0.4 * (t < landAt + 0.05 ? (t - landAt) / 0.05 : 1 - (t - landAt - 0.05) / 0.3) : 0);
  const shake = (t: number) => {
    const k = (t - landAt) / 0.45;
    if (k < 0 || k >= 1) return { x: 0, y: 0 };
    const amp = W * 0.012 * (1 - k);
    return { x: amp * Math.sin(k * 38), y: amp * Math.cos(k * 31) };
  };

  return (t) => {
    const sh = shake(t);
    const fl = flash(t);
    let out: RevealLayer[];
    if (t >= landAt) {
      out = all(p).map((l) => (sh.x || sh.y ? { ...l, frame: { ...l.frame, x: l.frame.x + sh.x, y: l.frame.y + sh.y } } : l));
    } else {
      out = [];
      for (const pc of pieces) {
        const k = (t - pc.start) / FLIGHT;
        if (k <= 0) continue;
        const apex = pc.hy - pc.lift;
        const y0 = H + Math.max(pc.f.width, pc.f.height) * 0.6; // just below the bottom edge
        let cy: number;
        if (k >= 1) cy = pc.hy;
        else if (k < 0.55) cy = lerp(y0, apex, easeOut(k / 0.55)); // shoot up, slowing
        else cy = lerp(apex, pc.hy, Math.pow((k - 0.55) / 0.45, 2)); // fall, speeding up
        const cx = k >= 1 ? pc.hx : lerp(pc.x0, pc.hx, easeInOut(k));
        const kk = Math.min(1, k);
        const rot = pc.f.rotation + pc.spin * Math.pow(1 - kk, 2);
        const size = lerp(0.85 + 0.35 * pc.depth, 1, easeInOut(kk));
        const rad = (rot * Math.PI) / 180;
        const ox = pc.ox * size;
        const oy = pc.oy * size;
        const frame = { ...scaled(pc.f, size), rotation: rot, x: cx - (ox * Math.cos(rad) - oy * Math.sin(rad)), y: cy - (ox * Math.sin(rad) + oy * Math.cos(rad)) };
        const local = pc.local && { x: pc.local.x * size, y: pc.local.y * size, width: pc.local.width * size, height: pc.local.height * size };
        out.push({ frame, opacity: 1, reveal: 1, shadow: 1 - kk * kk, ...(pc.part ? { part: pc.part, local } : {}) });
      }
      // Pieces that have landed sit under the ones still flying.
      out.sort((a, b) => (a.shadow ?? 0) - (b.shadow ?? 0));
    }
    if (fl > 0) out.push({ frame: { ...full(p, p.frames[0] ?? ({ id: 'flash' } as Frame)), id: 'flash' }, opacity: fl, reveal: 1, fill: '#FFFFFF', part: 'flash' });
    return out;
  };
}

/**
 * Unbox: a gift box. Over 6 seconds:
 *   0.0  an orange gift box with a white ribbon pops up a little below the centre, with a spring
 *   0.4  it wobbles harder and harder, squashing, as if something inside wants out
 *   1.0  the lid blows off, spinning away over the top, and the shards of every photo (text and
 *        frames whole) fly out of the box, small at first, growing as they arc up, spinning, and
 *        land in their places. Back layers come out first, the top ones last.
 *   2.7  the empty box ducks away with a squash
 *   4.0  the last piece lands: a flash and a small camera shake, then the design holds to the end
 * Something is always moving from the first frame until the landing.
 */
function unboxPlayer(p: Project): (t: number) => RevealLayer[] {
  const W = p.width;
  const H = p.height;
  const rnd = (i: number, k: number) => { const x = Math.sin((i + 1) * 37.719 + k * 61.37) * 31758.1234; return x - Math.floor(x); };
  // The box: centred a little below the middle. Its size follows the narrower side.
  const S = Math.min(W, H);
  const BX = W / 2;
  const BY = H * 0.6;
  const BW = S * 0.36;
  const BH = S * 0.27;
  const LW = BW * 1.1;
  const LH = S * 0.075;
  const RIB = BW * 0.14;
  const ORANGE = '#FF6A1F';
  const DARK = '#E2540F';
  const RIBBON = '#FFF6EC';
  const mouthY = BY - BH / 2;

  interface Piece { f: Frame; part?: string; local?: RevealLayer['local']; ox: number; oy: number; hx: number; hy: number; sx: number; cx: number; cy: number; spin: number; start: number }
  const pieces: Piece[] = [];
  p.frames.forEach((f, i) => {
    const big = f.width * f.height > W * H * 0.2;
    const [cols, rows] = !f.photo || f.text ? [1, 1] : big ? [3, 3] : [2, 2];
    const rad = (f.rotation * Math.PI) / 180;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const j = i * 16 + r * cols + c;
      const w = f.width / cols;
      const h = f.height / rows;
      const ox = -f.width / 2 + w * (c + 0.5);
      const oy = -f.height / 2 + h * (r + 0.5);
      const hx = f.x + ox * Math.cos(rad) - oy * Math.sin(rad);
      const hy = f.y + ox * Math.sin(rad) + oy * Math.cos(rad);
      const sx = BX + (rnd(j, 1) - 0.5) * BW * 0.6; // out of the box's mouth
      // The arc's high point: above both the mouth and the home spot, pulled outward a little.
      const top = Math.min(mouthY, hy) - H * (0.12 + 0.16 * rnd(j, 2));
      pieces.push({
        f, ox, oy, hx, hy, sx, start: 0,
        cx: (sx + hx) / 2 + (hx - BX) * 0.35 + (rnd(j, 5) - 0.5) * W * 0.15,
        cy: top,
        spin: (rnd(j, 3) > 0.5 ? 1 : -1) * (220 + 320 * rnd(j, 4)),
        ...(cols * rows > 1 ? { part: `${r}-${c}`, local: { x: ox - w / 2, y: oy - h / 2, width: w, height: h } } : {}),
      });
    }
  });
  // Back layers first, text last, with a little shuffle inside each layer.
  const order = [...pieces].sort((a, b) => Number(!!a.f.text) - Number(!!b.f.text) || p.frames.indexOf(a.f) - p.frames.indexOf(b.f) || rnd(a.ox, a.oy) - rnd(b.ox, b.oy));
  const OPEN = 1.0;
  const SPREAD = 1.4;
  const FLIGHT = 1.6;
  order.forEach((pc, i) => { pc.start = OPEN + 0.04 + (order.length > 1 ? (i / (order.length - 1)) * SPREAD : 0); });
  const landAt = OPEN + 0.04 + SPREAD + FLIGHT;
  const flashAt = (t: number, t0: number, peak: number) => (t >= t0 && t < t0 + 0.35 ? peak * (t < t0 + 0.05 ? (t - t0) / 0.05 : 1 - (t - t0 - 0.05) / 0.3) : 0);
  const shake = (t: number) => {
    const k = (t - landAt) / 0.45;
    if (k < 0 || k >= 1) return { x: 0, y: 0 };
    const amp = W * 0.012 * (1 - k);
    return { x: amp * Math.sin(k * 38), y: amp * Math.cos(k * 31) };
  };

  // One coloured rectangle of the box, at (lx, ly) from a centre (x, y) that is turned by rot.
  const base = p.frames[0] ?? ({ id: 'box', photo: null } as Frame);
  const rect = (id: string, x: number, y: number, rot: number, lx: number, ly: number, w: number, h: number, fill: string, round: number, shadow = 0): RevealLayer => {
    const rad = (rot * Math.PI) / 180;
    return {
      frame: { ...base, id, photo: null, text: undefined, x: x + lx * Math.cos(rad) - ly * Math.sin(rad), y: y + lx * Math.sin(rad) + ly * Math.cos(rad), width: w, height: h, rotation: rot },
      opacity: 1, reveal: 1, fill, round, part: id, ...(shadow ? { shadow } : {}),
    };
  };
  const BOW = (id: string, x: number, y: number, rot: number, ly: number, s: number): RevealLayer[] => [
    rect(`${id}-l`, x, y, rot - 28, -BW * 0.11 * s, ly - LH * 0.25, BW * 0.2 * s, BW * 0.13 * s, RIBBON, BW * 0.06 * s),
    rect(`${id}-r`, x, y, rot + 28, BW * 0.11 * s, ly - LH * 0.25, BW * 0.2 * s, BW * 0.13 * s, RIBBON, BW * 0.06 * s),
    rect(`${id}-k`, x, y, rot, 0, ly - LH * 0.1, BW * 0.09 * s, BW * 0.09 * s, RIBBON, BW * 0.03 * s),
  ];

  // The box body (and, until it opens, the lid on it) at time t.
  const box = (t: number): RevealLayer[] => {
    // Pops in with a spring, then later ducks away.
    const inK = clamp01(t / 0.45);
    let s = t < 0.45 ? lerp(0, 1, springy(inK)) : 1;
    const outK = clamp01((t - 2.7) / 0.45);
    if (outK >= 1) return [];
    if (outK > 0) s *= 1 - easeOut(outK) * 0.999;
    // Wobble that grows until the lid pops; after, a recoil squash that settles.
    let rot = 0;
    let sx = 1;
    let sy = 1;
    if (t < OPEN) {
      const w = clamp01((t - 0.3) / (OPEN - 0.3));
      rot = 7 * w * w * Math.sin(t * 34);
      sx = 1 + 0.06 * w * w * Math.sin(t * 22);
      sy = 2 - sx;
    } else {
      const k = t - OPEN;
      const sq = 0.16 * Math.exp(-k * 5) * Math.cos(k * 18);
      sx = 1 + sq;
      sy = 1 - sq;
      rot = 2 * Math.exp(-k * 4) * Math.sin(k * 25);
    }
    s = Math.max(0, s);
    const w = BW * s * sx;
    const h = BH * s * sy;
    // The body grows from its bottom edge, so it pops up off the floor.
    const y = BY + BH / 2 - h / 2;
    const out = [
      rect('box-body', BX, y, rot, 0, 0, w, h, ORANGE, w * 0.05, 1),
      rect('box-rib', BX, y, rot, 0, 0, RIB * s * sx, h, RIBBON, 0),
      rect('box-shade', BX, y, rot, 0, -h / 2 + h * 0.06, w, h * 0.12, DARK, 0),
    ];
    if (t < OPEN) {
      const lw = LW * s * sx;
      const lh = LH * s * sy;
      const ly = -h / 2 - lh / 2 + lh * 0.1;
      out.push(
        rect('lid', BX, y, rot, 0, ly, lw, lh, ORANGE, lh * 0.25, 0.6),
        rect('lid-rib', BX, y, rot, 0, ly, RIB * s * sx, lh, RIBBON, 0),
        ...BOW('bow', BX, y, rot, ly - lh / 2, s),
      );
    }
    return out;
  };
  // After it pops: the lid flies up and away over the top, spinning.
  const lid = (t: number): RevealLayer[] => {
    const k = t - OPEN;
    if (k < 0 || k > 1.4) return [];
    const x = BX + W * 0.32 * k;
    const y = mouthY - LH / 2 - H * 1.5 * k + H * 0.55 * k * k;
    if (y < -LW) return [];
    const rot = 300 * k;
    return [
      rect('lid', x, y, rot, 0, 0, LW, LH, ORANGE, LH * 0.25, 1),
      rect('lid-rib', x, y, rot, 0, 0, RIB, LH, RIBBON, 0),
      ...BOW('bow', x, y, rot, -LH / 2, 1),
    ];
  };

  return (t) => {
    const sh = shake(t);
    const fl = Math.max(flashAt(t, OPEN, 0.45), flashAt(t, landAt, 0.4));
    let out: RevealLayer[];
    if (t >= landAt) {
      out = all(p).map((l) => (sh.x || sh.y ? { ...l, frame: { ...l.frame, x: l.frame.x + sh.x, y: l.frame.y + sh.y } } : l));
    } else {
      const landed: RevealLayer[] = [];
      const flying: { l: RevealLayer; k: number }[] = [];
      for (const pc of pieces) {
        const k = (t - pc.start) / FLIGHT;
        if (k <= 0) continue;
        const kk = Math.min(1, k);
        // A thrown arc (a curve through the high point), so it climbs fast and falls onto its place.
        const u = kk;
        const cx = (1 - u) * (1 - u) * pc.sx + 2 * u * (1 - u) * pc.cx + u * u * pc.hx;
        const cy = (1 - u) * (1 - u) * mouthY + 2 * u * (1 - u) * pc.cy + u * u * pc.hy;
        const rot = pc.f.rotation + pc.spin * Math.pow(1 - kk, 2);
        const size = lerp(0.18, 1, easeOut(Math.min(1, kk * 1.6)));
        const rad = (rot * Math.PI) / 180;
        const ox = pc.ox * size;
        const oy = pc.oy * size;
        const frame = { ...scaled(pc.f, size), rotation: rot, x: cx - (ox * Math.cos(rad) - oy * Math.sin(rad)), y: cy - (ox * Math.sin(rad) + oy * Math.cos(rad)) };
        const local = pc.local && { x: pc.local.x * size, y: pc.local.y * size, width: pc.local.width * size, height: pc.local.height * size };
        const l: RevealLayer = { frame, opacity: 1, reveal: 1, shadow: 1 - kk * kk, ...(pc.part ? { part: pc.part, local } : {}) };
        if (k >= 1) landed.push(l); else flying.push({ l, k });
      }
      // Landed pieces, then the box, then pieces in the air (the newest, still at the mouth, on top of the box).
      flying.sort((a, b) => b.k - a.k);
      out = [...landed, ...box(t), ...flying.map((x) => x.l), ...lid(t)];
    }
    if (fl > 0) out.push({ frame: { ...full(p, p.frames[0] ?? ({ id: 'flash' } as Frame)), id: 'flash' }, opacity: fl, reveal: 1, fill: '#FFFFFF', part: 'flash' });
    return out;
  };
}

/** Overshoots past 1 and settles, like a spring. */
const springy = (v: number) => 1 - Math.exp(-6 * v) * Math.cos(v * Math.PI * 2.6);
const scaled = (f: Frame, s: number): Frame => ({ ...f, width: f.width * s, height: f.height * s, ...(f.text ? { text: { ...f.text, size: f.text.size * s } } : {}) });

export const revealFrameCount = (seconds = REVEAL_SECONDS, fps = REVEAL_FPS) => Math.round(seconds * fps);
