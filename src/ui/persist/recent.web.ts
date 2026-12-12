import { pickForDump, type Photo } from '../../core';
import { SAMPLE_KEYS, samplePhoto } from '../samples';

/** The web preview has no photo library, so a dump is made from the sample photos. */
export const DUMP_FROM_SAMPLES = true;

export async function photosForDump(from: number, to: number, max: number): Promise<Photo[]> {
  // Pretend the samples were taken evenly across the span, so the spread logic still runs.
  const keys = SAMPLE_KEYS;
  const step = (to - from) / Math.max(1, keys.length);
  const timed = keys.map((k, i) => ({ key: k, time: from + i * step }));
  return pickForDump(timed, max).map((t) => samplePhoto(t.key));
}
