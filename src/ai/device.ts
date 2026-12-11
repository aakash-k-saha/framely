import { FilterMode, ImageFormat, MipmapMode, Skia } from '@shopify/react-native-skia';
import { Directory, File, Paths } from 'expo-file-system';
import { MODEL_CONFIG } from './config';
import { pickModelFiles, type ModelFiles } from './modelFiles';

const toPath = (uri: string) => decodeURI(uri.replace(/^file:\/\//, ''));

/**
 * Where model files can be (PRD section 7):
 * 1. Documents/models: shown in the Files app and Finder (file sharing is on), so a model can be
 *    copied onto the phone for testing without rebuilding the app.
 * 2. The app bundle's models folder: what a release build ships with (plugins/withBundledModels.js).
 */
export async function findModelFiles(): Promise<ModelFiles | null> {
  const folders = [new Directory(Paths.document, 'models'), new Directory(Paths.bundle, 'models')].map((d) => {
    try {
      if (!d.exists) return { dir: toPath(d.uri), files: [] };
      const files = d.list().filter((x): x is File => x instanceof File).map((f) => f.name);
      return { dir: toPath(d.uri), files };
    } catch {
      return { dir: toPath(d.uri), files: [] };
    }
  });
  return pickModelFiles(folders, MODEL_CONFIG);
}

/**
 * Scales a photo so its longest side is at most imageMaxSide and saves it as a JPEG in the cache.
 * The model then reads a small file instead of a 12 MP photo, which is faster and uses less memory.
 */
export async function prepareImage(uri: string): Promise<string> {
  const out = new File(Paths.cache, 'ai', `${hash(uri)}.jpg`);
  if (out.exists) return toPath(out.uri);
  const data = await Skia.Data.fromURI(uri);
  const img = Skia.Image.MakeImageFromEncoded(data);
  if (!img) return toPath(uri);
  const k = Math.min(1, MODEL_CONFIG.imageMaxSide / Math.max(img.width(), img.height()));
  const w = Math.max(1, Math.round(img.width() * k));
  const h = Math.max(1, Math.round(img.height() * k));
  const surface = Skia.Surface.Make(w, h);
  if (!surface) return toPath(uri);
  surface.getCanvas().drawImageRectOptions(img, Skia.XYWHRect(0, 0, img.width(), img.height()), Skia.XYWHRect(0, 0, w, h), FilterMode.Linear, MipmapMode.Linear);
  const b64 = surface.makeImageSnapshot().encodeToBase64(ImageFormat.JPEG, 85);
  new Directory(Paths.cache, 'ai').create({ intermediates: true, idempotent: true });
  out.write(b64, { encoding: 'base64' });
  return toPath(out.uri);
}

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36) + s.length.toString(36);
}
