import { Asset } from 'expo-asset';
import type { Photo } from '../core';

/**
 * Sample photos for trying the editor without your own pictures. The descriptions and
 * tags stand in for what the on-device vision model will write (PRD 5.6), so chat
 * requests like "move the beach photo" work in the preview.
 */
const SAMPLES = [
  { mod: require('../../assets/samples/beach.jpg'), description: 'Sunset over a beach with a palm tree', tags: ['beach', 'sunset', 'sea', 'palm'] },
  { mod: require('../../assets/samples/mountains.jpg'), description: 'Snowy mountains above a pine forest', tags: ['mountains', 'snow', 'forest', 'hiking'] },
  { mod: require('../../assets/samples/city.jpg'), description: 'City skyline at night with lit windows', tags: ['city', 'night', 'skyline', 'lights'] },
  { mod: require('../../assets/samples/coffee.jpg'), description: 'Latte with foam art seen from above', tags: ['coffee', 'latte', 'cafe', 'morning'] },
];

let next = 0;

export function samplePhoto(i: number): Photo {
  const s = SAMPLES[i % SAMPLES.length];
  return { uri: Asset.fromModule(s.mod).uri, width: 800, height: 1000, description: s.description, tags: s.tags };
}

export function nextSamplePhoto(): Photo {
  const s = SAMPLES[next % SAMPLES.length];
  next += 1;
  return { uri: Asset.fromModule(s.mod).uri, width: 800, height: 1000, description: s.description, tags: s.tags };
}
