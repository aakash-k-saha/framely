import { CAROUSEL_MAX, CAROUSEL_MIN, SLIDE_WIDTH } from './carousel';
import { newDesignId, newId } from './ids';
import { isValidSize } from './sizes';
import { FONT_IDS, type FontId, type Frame, type Project, type TextAlign } from './types';

/**
 * Share layout: a design's layout (frame positions, text, fonts, colours, background), with no
 * photos, packed into the link itself. There is no server: the receiving phone decodes the
 * link. The code lives after "#" so even the "Get Framely" web page never sends it anywhere.
 */
export const LAYOUT_LINK_BASE = 'https://framely.app/l/';
export const LAYOUT_SCHEME = 'framely://layout';
const VERSION = 1;
const MAX_FRAMES = 30;
const MAX_TEXT = 300;

type Box = [number, number, number, number, number];
type TextRow = [number, number, number, number, string, number, number, string, number];
interface Packed { v: number; w: number; h: number; s?: number; b: string; f: Box[]; t: TextRow[] }

const ALIGNS: TextAlign[] = ['left', 'center', 'right'];
const isColor = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
const num = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;

export function encodeLayout(p: Project): string {
  const packed: Packed = {
    v: VERSION, w: Math.round(p.width), h: Math.round(p.height), ...((p.slides ?? 1) > 1 ? { s: p.slides } : {}),
    b: isColor(p.background) ? p.background.toLowerCase() : '#ffffff',
    f: [], t: [],
  };
  for (const f of p.frames.slice(0, MAX_FRAMES)) {
    if (f.text) {
      packed.t.push([Math.round(f.x), Math.round(f.y), Math.round(f.width), Math.round(f.rotation), f.text.content.slice(0, MAX_TEXT),
        Math.max(0, FONT_IDS.indexOf(f.text.font)), Math.round(f.text.size), f.text.color, Math.max(0, ALIGNS.indexOf(f.text.align))]);
    } else {
      packed.f.push([Math.round(f.x), Math.round(f.y), Math.round(f.width), Math.round(f.height), Math.round(f.rotation)]);
    }
  }
  return toBase64Url(JSON.stringify(packed));
}

export const layoutLink = (p: Project) => `${LAYOUT_LINK_BASE}#${encodeLayout(p)}`;

/** The layout code inside a shared link (https or framely://), or null. */
export function layoutCodeFrom(url: string): string | null {
  const m = url.match(/^(?:https:\/\/framely\.app\/l\/?|framely:\/\/layout\/?)(?:\?[^#]*)?#([A-Za-z0-9_-]{8,20000})$/);
  return m ? m[1] : null;
}

/** A new design from a shared layout: empty photo spots and the text, ready for your own photos. Null if the code is not valid. */
export function decodeLayout(code: string, name = 'Shared layout'): Project | null {
  let d: Packed;
  try {
    d = JSON.parse(fromBase64Url(code));
  } catch {
    return null;
  }
  if (!d || d.v !== VERSION || !Array.isArray(d.f) || !Array.isArray(d.t) || d.f.length + d.t.length > MAX_FRAMES) return null;
  const slides = d.s === undefined ? 1 : d.s;
  if (slides !== 1 && !(Number.isInteger(slides) && slides >= CAROUSEL_MIN && slides <= CAROUSEL_MAX && d.w === slides * SLIDE_WIDTH)) return null;
  if (!isValidSize(slides > 1 ? d.w / slides : d.w, d.h) || !isColor(d.b)) return null;
  const inCanvas = (x: unknown, y: unknown) => num(x, -d.w, d.w * 2) && num(y, -d.h, d.h * 2);
  const frames: Frame[] = [];
  for (const r of d.f) {
    if (!Array.isArray(r) || r.length !== 5 || !inCanvas(r[0], r[1]) || !num(r[2], 1, d.w * 2) || !num(r[3], 1, d.h * 2) || !num(r[4], -360, 360)) return null;
    frames.push({ id: newId('f'), x: r[0], y: r[1], width: r[2], height: r[3], rotation: r[4], photo: null });
  }
  for (const r of d.t) {
    if (!Array.isArray(r) || r.length !== 9 || !inCanvas(r[0], r[1]) || !num(r[2], 1, d.w * 2) || !num(r[3], -360, 360)) return null;
    if (typeof r[4] !== 'string' || !r[4].length || r[4].length > MAX_TEXT || !num(r[5], 0, FONT_IDS.length - 1) || !num(r[6], 6, 600) || !isColor(r[7]) || !num(r[8], 0, 2)) return null;
    frames.push({
      id: newId('t'), x: r[0], y: r[1], width: r[2], height: Math.round(r[6] * 1.3), rotation: r[3], photo: null,
      text: { content: r[4], font: FONT_IDS[r[5]] as FontId, size: r[6], color: r[7], align: ALIGNS[r[8]] },
    });
  }
  return { id: newDesignId(), name, width: d.w, height: d.h, background: d.b, ...(slides > 1 ? { slides } : {}), frames };
}

// Base64url over UTF-8, written out so it needs no Buffer, btoa or TextEncoder.
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function utf8(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}
function toBase64Url(s: string): string {
  const b = utf8(s);
  let out = '';
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i] << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    out += ABC[(n >> 18) & 63] + ABC[(n >> 12) & 63] + (i + 1 < b.length ? ABC[(n >> 6) & 63] : '') + (i + 2 < b.length ? ABC[n & 63] : '');
  }
  return out;
}
function fromBase64Url(s: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < s.length; i += 4) {
    const v = [0, 1, 2, 3].map((k) => (i + k < s.length ? ABC.indexOf(s[i + k]) : -1));
    if (v[0] < 0 || v[1] < 0 || (i + 2 < s.length && v[2] < 0) || (i + 3 < s.length && v[3] < 0)) throw new Error('bad code');
    const n = (v[0] << 18) | (v[1] << 12) | (Math.max(0, v[2]) << 6) | Math.max(0, v[3]);
    bytes.push((n >> 16) & 255);
    if (v[2] >= 0) bytes.push((n >> 8) & 255);
    if (v[3] >= 0) bytes.push(n & 255);
  }
  let out = '';
  for (let i = 0; i < bytes.length;) {
    const c = bytes[i];
    const cp = c < 0x80 ? (i += 1, c)
      : c < 0xe0 ? (i += 2, ((c & 31) << 6) | (bytes[i - 1] & 63))
      : c < 0xf0 ? (i += 3, ((c & 15) << 12) | ((bytes[i - 2] & 63) << 6) | (bytes[i - 1] & 63))
      : (i += 4, ((c & 7) << 18) | ((bytes[i - 3] & 63) << 12) | ((bytes[i - 2] & 63) << 6) | (bytes[i - 1] & 63));
    out += String.fromCodePoint(cp);
  }
  return out;
}
