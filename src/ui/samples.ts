import { Asset } from 'expo-asset';

/**
 * Pictures (CC0, see assets/samples/CREDITS.md) used only as artwork on screens: the sign-in,
 * offline and onboarding backgrounds, Home cards and template thumbnails. They are never put
 * into a design. They move to server content releases in milestone 5 (PRD 7.4).
 */
const SAMPLES = {
  greenhouse: { mod: require('../../assets/samples/greenhouse.jpg'), w: 800, h: 1000 },
  reddress: { mod: require('../../assets/samples/reddress.jpg'), w: 755, h: 1000 },
  leafeye: { mod: require('../../assets/samples/leaf-eye.jpg'), w: 794, h: 1000 },
  tulips: { mod: require('../../assets/samples/tulips.jpg'), w: 1000, h: 750 },
  blossom: { mod: require('../../assets/samples/blossom.jpg'), w: 1000, h: 500 },
  waterfall: { mod: require('../../assets/samples/waterfall.jpg'), w: 1000, h: 750 },
  portrait: { mod: require('../../assets/samples/portrait.jpg'), w: 1000, h: 584 },
  dress: { mod: require('../../assets/samples/dress.jpg'), w: 755, h: 1000 },
  window: { mod: require('../../assets/samples/window.jpg'), w: 766, h: 1000 },
  cactus: { mod: require('../../assets/samples/cactus.jpg'), w: 714, h: 1000 },
  door: { mod: require('../../assets/samples/door.jpg'), w: 800, h: 1000 },
  fern: { mod: require('../../assets/samples/fern.jpg'), w: 776, h: 1000 },
  bamboo: { mod: require('../../assets/samples/bamboo.jpg'), w: 1000, h: 500 },
  lake: { mod: require('../../assets/samples/lake.jpg'), w: 1000, h: 750 },
} as const;

export type SampleKey = keyof typeof SAMPLES;
export const SAMPLE_KEYS = Object.keys(SAMPLES) as SampleKey[];

/** One of the artwork pictures, for an Image on a screen. */
export function samplePhoto(key: SampleKey): { uri: string; width: number; height: number } {
  const s = SAMPLES[key];
  return { uri: Asset.fromModule(s.mod).uri, width: s.w, height: s.h };
}
