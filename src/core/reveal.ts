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

export const revealFrameCount = (seconds = REVEAL_SECONDS, fps = REVEAL_FPS) => Math.round(seconds * fps);
