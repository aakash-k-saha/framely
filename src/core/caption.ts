import type { Caption } from './ai';
import type { Command } from './commands';
import { estimateTextHeight } from './executor';
import { newId } from './ids';
import { halfExtents } from './snap';
import type { Project } from './types';

const isDark = (hex: string) => {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 128;
};

/**
 * Turns a caption from the assistant into one add_text command. Hashtags stay in the chat
 * (they belong in the Instagram post text, not on the image). The box goes where it covers
 * the least of the photos: near the bottom, near the top, or in the middle, in that order.
 */
export function captionTextCommand(p: Project, caption: Caption, id = newId('t')): Command {
  // Emoji stay in the chat: the canvas fonts have no emoji, so they would draw as empty boxes.
  const plain = (x: string) => x.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();
  const content = plain(caption.caption.replace(/\s*#[\w-]+/g, '')) || plain(caption.caption) || caption.caption.trim();
  const size = Math.round(Math.min(p.width, p.height) * 0.055);
  const width = Math.round(p.width * 0.84);
  const height = estimateTextHeight({ content, font: 'editorial', size, color: '#000000', align: 'center' }, width);
  const covered = (y: number) =>
    p.frames.reduce((sum, f) => {
      const e = halfExtents(f);
      const ox = Math.max(0, Math.min(p.width / 2 + width / 2, f.x + e.hw) - Math.max(p.width / 2 - width / 2, f.x - e.hw));
      const oy = Math.max(0, Math.min(y + height / 2, f.y + e.hh) - Math.max(y - height / 2, f.y - e.hh));
      return sum + ox * oy;
    }, 0);
  const margin = Math.round(p.height * 0.06) + height / 2;
  const spots = [p.height - margin, margin, p.height / 2];
  const y = spots.reduce((best, s) => (covered(s) < covered(best) - 1 ? s : best), spots[0]);
  return {
    type: 'add_text',
    id,
    content,
    x: p.width / 2,
    y: Math.round(y),
    width,
    font: 'editorial',
    size,
    // White over photos or a dark background, near-black on a light one.
    color: covered(y) > 0 || isDark(p.background) ? '#FFFFFF' : '#111113',
    align: 'center',
  };
}
