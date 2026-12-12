import { File, Paths } from 'expo-file-system';
import { Asset, requestPermissionsAsync } from 'expo-media-library';
import type { ExportFormat } from './render';

export const SAVE_LABEL = 'Save to Photos';

/** Writes the image to a temporary file and adds it to the photo library (asks once, add-only). */
export async function saveImage(base64: string, format: ExportFormat, name: string): Promise<string> {
  const perm = await requestPermissionsAsync(true);
  if (!perm.granted) throw new Error('Framely needs permission to add photos. You can allow it in Settings.');
  const file = new File(Paths.cache, `${name.replace(/[^\w-]+/g, '-')}-${Date.now()}.${format}`);
  await file.write(base64, { encoding: 'base64' });
  await Asset.create(file.uri);
  file.delete();
  return 'Saved to Photos';
}

/** A carousel: every slide, in order, so they sit together in Recents ready to pick 1 to N. */
export async function saveImages(list: string[], format: ExportFormat, name: string): Promise<string> {
  if (list.length === 1) return saveImage(list[0], format, name);
  for (const [i, b] of list.entries()) await saveImage(b, format, `${name}-${i + 1}`);
  return `Saved ${list.length} slides to Photos`;
}
export const saveManyLabel = (n: number) => `Save ${n} slides to Photos`;
