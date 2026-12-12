import { ClipOp, FilterMode, ImageFormat, MipmapMode, Skia, type SkCanvas, type SkImage } from '@shopify/react-native-skia';
import type { Project } from '../../core';
import { layoutText, loadFontProvider } from '../text';

export type ExportFormat = 'jpg' | 'png';

async function loadImage(uri: string): Promise<SkImage | null> {
  try {
    const data = uri.startsWith('data:') ? Skia.Data.fromBase64(uri.slice(uri.indexOf(',') + 1)) : await Skia.Data.fromURI(uri);
    return Skia.Image.MakeImageFromEncoded(data);
  } catch {
    return null;
  }
}

/**
 * Draws a design at its full size (for example 1080 × 1350) off screen, the same way the
 * canvas does: each photo fills its frame, centred and cropped. Returns base64 image data.
 * A carousel comes back as one image per slide, left to right; anything else as one image.
 */
export async function renderSlides(p: Project, format: ExportFormat): Promise<string[]> {
  const n = Math.max(1, p.slides ?? 1);
  const sw = Math.round(p.width / n);
  const fonts = await loadFontProvider();
  const images = await Promise.all(p.frames.map((f) => (f.photo ? loadImage(f.photo.uri) : Promise.resolve(null))));
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const surface = Skia.Surface.Make(sw, p.height);
    if (!surface) throw new Error('Could not make an image this size');
    const c = surface.getCanvas();
    c.translate(-i * sw, 0);
    draw(c, p, images, fonts);
    surface.flush();
    out.push(surface.makeImageSnapshot().encodeToBase64(format === 'png' ? ImageFormat.PNG : ImageFormat.JPEG, 92));
  }
  return out;
}

/** One image of the whole design (the first slide of a carousel is not enough here: use renderSlides). */
export async function renderDesign(p: Project, format: ExportFormat): Promise<string> {
  return (await renderSlides({ ...p, slides: 1 }, format))[0];
}

function draw(c: SkCanvas, p: Project, images: (SkImage | null)[], fonts: Awaited<ReturnType<typeof loadFontProvider>>) {
  const paint = Skia.Paint();
  paint.setColor(Skia.Color(p.background));
  c.drawRect(Skia.XYWHRect(0, 0, p.width, p.height), paint);
  const empty = Skia.Paint();
  empty.setColor(Skia.Color('#DDDDE2'));
  p.frames.forEach((f, i) => {
    if (f.text) {
      const { para, height } = layoutText(f.text, f.width, fonts);
      c.save();
      c.translate(f.x, f.y);
      c.rotate(f.rotation, 0, 0);
      para.paint(c, -f.width / 2, -height / 2);
      c.restore();
      return;
    }
    const img = images[i];
    const dst = Skia.XYWHRect(-f.width / 2, -f.height / 2, f.width, f.height);
    c.save();
    c.translate(f.x, f.y);
    c.rotate(f.rotation, 0, 0);
    c.clipRect(dst, ClipOp.Intersect, true);
    if (img) {
      const iw = img.width();
      const ih = img.height();
      const s = Math.max(f.width / iw, f.height / ih);
      const sw = f.width / s;
      const sh = f.height / s;
      c.drawImageRectOptions(img, Skia.XYWHRect((iw - sw) / 2, (ih - sh) / 2, sw, sh), dst, FilterMode.Linear, MipmapMode.Linear, null);
    } else {
      c.drawRect(dst, empty);
    }
    c.restore();
  });
}
