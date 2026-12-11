import { Asset } from 'expo-asset';
import type { Photo } from '../core';

/**
 * Real sample photos (CC0, see assets/samples/CREDITS.md) for trying the editor without
 * your own pictures. The descriptions and tags stand in for what the on-device vision
 * model will write (PRD 5.6), so chat requests like "move the tulips" work in the preview.
 */
const SAMPLES = {
  greenhouse: { mod: require('../../assets/samples/greenhouse.jpg'), w: 800, h: 1000, description: 'Woman looking up inside a leafy greenhouse', tags: ['greenhouse', 'person', 'woman', 'plants', 'green'] },
  reddress: { mod: require('../../assets/samples/reddress.jpg'), w: 755, h: 1000, description: 'Woman in a red dress leaning on a railing in warm light', tags: ['red', 'dress', 'person', 'woman', 'portrait'] },
  leafeye: { mod: require('../../assets/samples/leaf-eye.jpg'), w: 794, h: 1000, description: 'Face half hidden behind a large green leaf', tags: ['leaf', 'face', 'person', 'portrait', 'green'] },
  tulips: { mod: require('../../assets/samples/tulips.jpg'), w: 1000, h: 750, description: 'Field of red and yellow tulips in a park', tags: ['tulips', 'flowers', 'red', 'yellow', 'park'] },
  blossom: { mod: require('../../assets/samples/blossom.jpg'), w: 1000, h: 500, description: 'Pink cherry blossom branches against the sky', tags: ['blossom', 'pink', 'flowers', 'spring', 'tree'] },
  waterfall: { mod: require('../../assets/samples/waterfall.jpg'), w: 1000, h: 750, description: 'Small waterfall over rocks with ferns', tags: ['waterfall', 'water', 'rocks', 'nature'] },
  portrait: { mod: require('../../assets/samples/portrait.jpg'), w: 1000, h: 584, description: 'Woman with wind blown hair in a glass tunnel', tags: ['portrait', 'person', 'woman', 'tunnel', 'hair'] },
  dress: { mod: require('../../assets/samples/dress.jpg'), w: 755, h: 1000, description: 'Close up of a red polka dot dress and a hand', tags: ['red', 'dress', 'detail', 'hand'] },
  window: { mod: require('../../assets/samples/window.jpg'), w: 766, h: 1000, description: 'Old window framed by climbing plants', tags: ['window', 'plants', 'building', 'green'] },
  cactus: { mod: require('../../assets/samples/cactus.jpg'), w: 714, h: 1000, description: 'Tall cactus plants under a glass roof', tags: ['cactus', 'greenhouse', 'plants', 'desert'] },
  door: { mod: require('../../assets/samples/door.jpg'), w: 800, h: 1000, description: 'Open wooden greenhouse door with bamboo', tags: ['door', 'greenhouse', 'plants', 'wood'] },
  fern: { mod: require('../../assets/samples/fern.jpg'), w: 776, h: 1000, description: 'Close up of a dark green fern leaf', tags: ['fern', 'leaf', 'green', 'texture'] },
  bamboo: { mod: require('../../assets/samples/bamboo.jpg'), w: 1000, h: 500, description: 'Path through a tall bamboo grove', tags: ['bamboo', 'path', 'green', 'walk'] },
  lake: { mod: require('../../assets/samples/lake.jpg'), w: 1000, h: 750, description: 'Lotus leaves on a lake under a blue sky', tags: ['lake', 'lotus', 'sky', 'water', 'blue'] },
} as const;

export type SampleKey = keyof typeof SAMPLES;
const ORDER = Object.keys(SAMPLES) as SampleKey[];
let next = 0;

export function samplePhoto(key: SampleKey): Photo {
  const s = SAMPLES[key];
  return { uri: Asset.fromModule(s.mod).uri, width: s.w, height: s.h, description: s.description, tags: [...s.tags], sample: key };
}

export function nextSamplePhoto(): Photo {
  const k = ORDER[next % ORDER.length];
  next += 1;
  return samplePhoto(k);
}

/** Point sample photos in a saved design back at this build's copy of the image. */
export function relinkSamples<T extends { frames: { photo: Photo | null }[] }>(p: T): T {
  return {
    ...p,
    frames: p.frames.map((f) => (f.photo?.sample && f.photo.sample in SAMPLES ? { ...f, photo: { ...f.photo, uri: samplePhoto(f.photo.sample as SampleKey).uri } } : f)),
  };
}

export const SAMPLE_KEYS = ORDER;
