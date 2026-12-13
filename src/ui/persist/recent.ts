import { reportError } from '../../data/report';
import { Asset, AssetField, MediaSubtype, MediaType, Query, requestPermissionsAsync } from 'expo-media-library';
import { pickForDump, type Photo, type TimedPhoto } from '../../core';

/**
 * Photos taken between two times, from the library (read access, asked once), screenshots
 * left out. Picks up to `max` spread over the time. They are uploaded when the design saves.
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
      out.push({ uri, width: a.width ?? 1000, height: a.height ?? 1000 });
    } catch (e) {
      // An iCloud-only photo that can't be fetched offline is left out of the dump, and reported.
      reportError(e, 'dump-photo');
    }
  }
  return out;
}

export type { TimedPhoto };
