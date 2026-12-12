import { Asset, AssetField, MediaSubtype, MediaType, Query, requestPermissionsAsync } from 'expo-media-library';
import { pickForDump, type Photo, type TimedPhoto } from '../../core';
import { keepPhoto } from './storage';

/** On the phone the dump reads the person's own library. */
export const DUMP_FROM_SAMPLES = false;

/**
 * Photos taken between two times, from the library (read access, asked once), screenshots
 * left out. Picks up to `max` spread over the time, then copies those into the app.
 */
export async function photosForDump(from: number, to: number, max: number): Promise<Photo[]> {
  const perm = await requestPermissionsAsync(false, ['photo']);
  if (!perm.granted) throw new Error('Framely needs access to your photos to make a dump. Allow it in Settings, or choose photos yourself.');
  const found = await new Query()
    .eq(AssetField.MEDIA_TYPE, MediaType.IMAGE)
    .gte(AssetField.CREATION_TIME, from)
    .lte(AssetField.CREATION_TIME, to)
    .orderBy({ key: AssetField.CREATION_TIME, ascending: true })
    .limit(600)
    .exeForMetadata();
  const usable = found.filter((a) => a.creationTime && !a.mediaSubtypes?.includes(MediaSubtype.SCREENSHOT) && !a.mediaSubtypes?.includes(MediaSubtype.SCREEN_RECORDING));
  const picked = pickForDump(usable.map((a) => ({ ...a, time: a.creationTime! })), max);
  const out: Photo[] = [];
  for (const a of picked) {
    try {
      const uri = await new Asset(a.id).getUri();
      out.push(await keepPhoto({ uri, width: a.width ?? 1000, height: a.height ?? 1000 }));
    } catch {
      /* an iCloud-only photo that cannot be fetched offline is skipped */
    }
  }
  return out;
}

export type { TimedPhoto };
