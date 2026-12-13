import type { Artwork } from '@framely/shared';

/**
 * Pictures used on screens, never put into a design (CC0, see api/content/assets/samples/CREDITS.md).
 * The names are what the app asks for; `file` is the path under api/content/assets.
 */
const pic = (file: string, width: number, height: number): Artwork => ({ file: `samples/${file}`, width, height });

export const ARTWORK: Record<string, Artwork> = {
  greenhouse: pic('greenhouse.jpg', 800, 1000),
  reddress: pic('reddress.jpg', 755, 1000),
  leafeye: pic('leaf-eye.jpg', 794, 1000),
  tulips: pic('tulips.jpg', 1000, 750),
  blossom: pic('blossom.jpg', 1000, 500),
  waterfall: pic('waterfall.jpg', 1000, 750),
  portrait: pic('portrait.jpg', 1000, 584),
  dress: pic('dress.jpg', 755, 1000),
  window: pic('window.jpg', 766, 1000),
  cactus: pic('cactus.jpg', 714, 1000),
  door: pic('door.jpg', 800, 1000),
  fern: pic('fern.jpg', 776, 1000),
  bamboo: pic('bamboo.jpg', 1000, 500),
  lake: pic('lake.jpg', 1000, 750),
};
