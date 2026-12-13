import decodeHeic from 'heic-decode';
import sharp, { type Sharp } from 'sharp';
import { AppError } from '../errors';

export type PhotoType = 'image/jpeg' | 'image/png' | 'image/heic';
export const PHOTO_TYPES: PhotoType[] = ['image/jpeg', 'image/png', 'image/heic'];

/** Above this a photo is refused as broken or hostile, not as big: a 48 MP iPhone photo is well under it. */
export const MAX_PIXELS = 120_000_000;

/** The sizes the app uses (PRD 7.3), longest side in pixels. */
export const SIZES = { thumb: 384, preview: 1440, large: 4096 } as const;
export type SizeName = keyof typeof SIZES | 'original';

const HEIF_BRANDS = new Set(['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1']);

/** What the file really is, from its first bytes; the name or the phone's word for it doesn't count. */
export function sniffType(b: Buffer): PhotoType | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length >= 12 && b.toString('latin1', 4, 8) === 'ftyp' && HEIF_BRANDS.has(b.toString('latin1', 8, 12))) return 'image/heic';
  return null;
}

export interface Processed {
  contentType: PhotoType;
  /** Upright size of the original. */
  width: number;
  height: number;
  sizes: { size: keyof typeof SIZES; body: Buffer; width: number; height: number }[];
}

/**
 * Makes the thumb, preview and large JPEGs of an original. JPEG and PNG are read by sharp
 * (turned upright from their EXIF orientation). HEIC is decoded by libheif in WebAssembly,
 * because sharp's prebuilt libvips has no HEVC decoder; libheif applies the photo's rotation.
 */
export async function processPhoto(original: Buffer): Promise<Processed> {
  const contentType = sniffType(original);
  if (!contentType) throw new AppError('PHOTO_TYPE_NOT_SUPPORTED');

  const head = await sharp(original, { failOn: 'none', limitInputPixels: false }).metadata().catch(() => null);
  if (head?.width && head.height && head.width * head.height > MAX_PIXELS) throw new AppError('PHOTO_TOO_LARGE', { width: head.width, height: head.height, maxPixels: MAX_PIXELS });

  let base: Sharp;
  if (contentType === 'image/heic') {
    const img = await decodeHeic({ buffer: original }).catch((e: unknown) => {
      throw new AppError('PHOTO_PROCESSING_FAILED', { reason: 'HEIC could not be decoded' }, e);
    });
    if (img.width * img.height > MAX_PIXELS) throw new AppError('PHOTO_TOO_LARGE', { width: img.width, height: img.height, maxPixels: MAX_PIXELS });
    base = sharp(Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength), { raw: { width: img.width, height: img.height, channels: 4 } });
  } else {
    base = sharp(original, { limitInputPixels: MAX_PIXELS }).rotate();
  }

  // One upright decode, kept in memory once; each size is resized from it.
  const upright = await base.removeAlpha().raw().toBuffer({ resolveWithObject: true }).catch((e: unknown) => {
    if (e instanceof Error && /pixel limit/i.test(e.message)) throw new AppError('PHOTO_TOO_LARGE', { maxPixels: MAX_PIXELS }, e);
    throw new AppError('PHOTO_PROCESSING_FAILED', { reason: 'the image could not be read' }, e);
  });
  const { width, height, channels } = upright.info;
  const sizes = [];
  for (const [size, side] of Object.entries(SIZES) as [keyof typeof SIZES, number][]) {
    const out = await sharp(upright.data, { raw: { width, height, channels } })
      .resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: size === 'thumb' ? 78 : 86, mozjpeg: true })
      .toBuffer({ resolveWithObject: true });
    sizes.push({ size, body: out.data, width: out.info.width, height: out.info.height });
  }
  return { contentType, width, height, sizes };
}
