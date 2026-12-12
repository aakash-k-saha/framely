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
export type RevealStyle = 'build' | 'fade' | 'swipe' | 'pop' | 'slideshow' | 'zoom' | 'explode';
export const REVEAL_STYLES: { id: RevealStyle; name: string; blurb: string }[] = [
  { id: 'build', name: 'Build', blurb: 'Your photo first, then the design builds in piece by piece.' },
  { id: 'fade', name: 'Fade', blurb: 'Your photo fades into the finished design.' },
  { id: 'swipe', name: 'Swipe', blurb: 'A line sweeps across: photo on one side, design on the other.' },
  { id: 'pop', name: 'Pop', blurb: 'Everything springs in with a playful bounce.' },
  { id: 'slideshow', name: 'Slides', blurb: 'Each photo full screen, one by one, then all fly into place.' },
  { id: 'zoom', name: 'Zoom', blurb: 'Starts close on one photo, then pulls back to the whole design.' },
  { id: 'explode', name: 'Explode', blurb: 'The design bursts apart, floats, then snaps back together.' },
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
 * Explode: every element flies out from the middle with a spin, as if the layers came apart in
 * depth (front layers grow, back ones shrink), drifts for a beat, then springs back into place.
 */
function explodePlayer(p: Project): (t: number) => RevealLayer[] {
  const W = p.width;
  const H = p.height;
  const n = p.frames.length;
  // A fixed scatter per element (no randomness, so every play and the video match).
  const rnd = (i: number, k: number) => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  const scatter = p.frames.map((f, i) => {
    let dx = f.x - W / 2;
    let dy = f.y - H / 2;
    const len = Math.hypot(dx, dy);
    if (len < W * 0.04) { const a = rnd(i, 1) * Math.PI * 2; dx = Math.cos(a); dy = Math.sin(a); } else { dx /= len; dy /= len; }
    const dist = W * (0.22 + 0.2 * rnd(i, 2));
    const depth = n > 1 ? i / (n - 1) : 0.5; // drawing order stands in for depth
    return {
      dx: dx * dist, dy: dy * dist,
      spin: (rnd(i, 3) > 0.5 ? 1 : -1) * (14 + 22 * rnd(i, 4)),
      scale: 0.8 + 0.4 * depth,
      bob: rnd(i, 5) * Math.PI * 2,
    };
  });
  // amount: 0 is the finished design, 1 fully burst.
  const amount = EXPLODE_STARTS_FINISHED
    ? (t: number) => t < 0.7 ? 0 : t < 1.9 ? easeOut((t - 0.7) / 1.2) : t < 3.0 ? 1 : t < 4.4 ? 1 - easeBack((t - 3.0) / 1.4) : 0
    : (t: number) => t < 1.6 ? 1 : t < 3.4 ? 1 - easeBack((t - 1.6) / 1.8) : 0;
  return (t) => {
    const a = amount(t);
    if (a === 0) return all(p);
    return p.frames.map((f, i) => {
      const s = scatter[i];
      const drift = a * W * 0.012 * Math.sin(t * 2.4 + s.bob);
      const k = lerp(1, s.scale, a);
      return {
        frame: { ...scaled(f, k), x: f.x + s.dx * a + drift, y: f.y + s.dy * a + drift * 0.7, rotation: f.rotation + s.spin * a },
        opacity: 1, reveal: 1,
      };
    });
  };
}

/** Overshoots past 1 and settles, like a spring. */
const springy = (v: number) => 1 - Math.exp(-6 * v) * Math.cos(v * Math.PI * 2.6);
const scaled = (f: Frame, s: number): Frame => ({ ...f, width: f.width * s, height: f.height * s, ...(f.text ? { text: { ...f.text, size: f.text.size * s } } : {}) });

export const revealFrameCount = (seconds = REVEAL_SECONDS, fps = REVEAL_FPS) => Math.round(seconds * fps);
