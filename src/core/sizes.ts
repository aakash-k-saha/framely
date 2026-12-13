import { sizePresets } from './content';

/** Canvas size presets (from the content release). The user can also enter any custom size within the limits. */
export interface SizePreset {
  id: string;
  name: string;
  ratio: string;
  width: number;
  height: number;
}

export const MIN_CANVAS = 320;
export const MAX_CANVAS = 4096;

export const isValidSize = (w: unknown, h: unknown) =>
  typeof w === 'number' && typeof h === 'number' && Number.isFinite(w) && Number.isFinite(h) &&
  w >= MIN_CANVAS && h >= MIN_CANVAS && w <= MAX_CANVAS && h <= MAX_CANVAS;

/** Simplest whole-number ratio, e.g. 1080x1350 -> "4:5". */
export function ratioLabel(w: number, h: number): string {
  const preset = sizePresets().find((p) => p.width === w && p.height === h);
  if (preset) return preset.ratio;
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const g = gcd(Math.round(w), Math.round(h));
  const a = Math.round(w) / g;
  const b = Math.round(h) / g;
  return a <= 32 && b <= 32 ? `${a}:${b}` : (w / h).toFixed(2) + ':1';
}
