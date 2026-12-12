import { AlphaType, BlurStyle, ClipOp, ColorType, FilterMode, ImageFormat, MipmapMode, Skia, type SkCanvas, type SkImage } from '@shopify/react-native-skia';
import { revealPlayer, type Project, type RevealLayer, type RevealStyle } from '../../core';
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
export const LABEL_TEXT = 'Made with Framely';

export async function renderSlides(p: Project, format: ExportFormat, opts: { label?: boolean } = {}): Promise<string[]> {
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
    // The optional label sits in the bottom-right corner of the last (or only) image.
    if (opts.label && i === n - 1) drawLabel(c, i * sw, sw, p.height, fonts);
    surface.flush();
    out.push(surface.makeImageSnapshot().encodeToBase64(format === 'png' ? ImageFormat.PNG : ImageFormat.JPEG, 92));
  }
  return out;
}

/** One image of the whole design (the first slide of a carousel is not enough here: use renderSlides). */
export async function renderDesign(p: Project, format: ExportFormat, opts: { label?: boolean } = {}): Promise<string> {
  return (await renderSlides({ ...p, slides: 1 }, format, opts))[0];
}

/** A small frosted pill with "Made with Framely", scaled to the image. */
function drawLabel(c: SkCanvas, x0: number, w: number, h: number, fonts: Fonts) {
  const size = Math.round(Math.min(w, h) * 0.024);
  const { para, height } = layoutText({ content: LABEL_TEXT, font: 'modern', size, color: '#FFFFFF', align: 'left' }, w, fonts);
  const tw = para.getLongestLine();
  const padX = size * 0.8;
  const padY = size * 0.4;
  const m = Math.round(Math.min(w, h) * 0.03);
  const bw = tw + padX * 2;
  const bh = height + padY * 2;
  const bx = x0 + w - m - bw;
  const by = h - m - bh;
  const bg = Skia.Paint();
  bg.setColor(Skia.Color('rgba(18,18,20,0.45)'));
  c.drawRRect(Skia.RRectXY(Skia.XYWHRect(bx, by, bw, bh), bh / 2, bh / 2), bg);
  para.paint(c, bx + padX, by + padY);
}

function draw(c: SkCanvas, p: Project, images: (SkImage | null)[], fonts: Fonts) {
  const byId = new Map(p.frames.map((f, i) => [f.id, images[i]]));
  drawLayers(c, p, p.frames.map((frame) => ({ frame, opacity: 1, reveal: 1 })), byId, fonts);
}

type Fonts = Awaited<ReturnType<typeof loadFontProvider>>;

/** Draws layers (frames with an opacity and, for text, how much is written) over the background. */
function drawLayers(c: SkCanvas, p: Project, layers: RevealLayer[], images: Map<string, SkImage | null>, fonts: Fonts) {
  const paint = Skia.Paint();
  paint.setColor(Skia.Color(p.background));
  c.drawRect(Skia.XYWHRect(0, 0, p.width, p.height), paint);
  const empty = Skia.Paint();
  empty.setColor(Skia.Color('#DDDDE2'));
  const shade = Skia.Paint();
  shade.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, p.width * 0.012, true));
  for (const { frame: f, opacity, reveal, clip, edge, local, fill, shadow, round } of layers) {
    if (opacity <= 0) continue;
    if (fill) {
      if (shadow) {
        shade.setColor(Skia.Color(`rgba(0,0,0,${0.3 * shadow * opacity})`));
        c.save();
        c.translate(f.x, f.y + p.width * 0.014 * shadow);
        c.rotate(f.rotation, 0, 0);
        c.drawRect(Skia.XYWHRect(-f.width / 2, -f.height / 2, f.width, f.height), shade);
        c.restore();
      }
      const fp = Skia.Paint();
      fp.setAntiAlias(true);
      fp.setColor(Skia.Color(fill));
      fp.setAlphaf(opacity);
      c.save();
      c.translate(f.x, f.y);
      if (f.rotation) c.rotate(f.rotation, 0, 0);
      const r = Skia.XYWHRect(-f.width / 2, -f.height / 2, f.width, f.height);
      if (round) c.drawRRect(Skia.RRectXY(r, round, round), fp); else c.drawRect(r, fp);
      c.restore();
      continue;
    }
    if (shadow && !f.text) {
      // Pieces lifted off the page cast a soft shadow below them.
      const r = local ?? { x: -f.width / 2, y: -f.height / 2, width: f.width, height: f.height };
      shade.setColor(Skia.Color(`rgba(0,0,0,${0.32 * shadow * opacity})`));
      c.save();
      c.translate(f.x, f.y + p.width * 0.018 * shadow);
      c.rotate(f.rotation, 0, 0);
      c.drawRect(Skia.XYWHRect(r.x, r.y, r.width, r.height), shade);
      c.restore();
    }
    if (clip) {
      c.save();
      c.clipRect(Skia.XYWHRect(clip.x, clip.y, clip.width, clip.height), ClipOp.Intersect, true);
    }
    const faded = opacity < 1;
    if (faded) {
      const a = Skia.Paint();
      a.setAlphaf(opacity);
      c.saveLayer(a);
    }
    if (f.text) {
      const { para, height } = layoutText(f.text, f.width, fonts);
      c.save();
      c.translate(f.x, f.y);
      c.rotate(f.rotation, 0, 0);
      if (reveal < 1) c.clipRect(Skia.XYWHRect(-f.width / 2, -height, f.width * reveal, height * 2), ClipOp.Intersect, true);
      if (local) c.clipRect(Skia.XYWHRect(local.x, local.y, local.width, local.height), ClipOp.Intersect, true);
      para.paint(c, -f.width / 2, -height / 2);
      c.restore();
    } else {
      const img = images.get(f.id) ?? null;
      const dst = Skia.XYWHRect(-f.width / 2, -f.height / 2, f.width, f.height);
      c.save();
      c.translate(f.x, f.y);
      c.rotate(f.rotation, 0, 0);
      c.clipRect(dst, ClipOp.Intersect, true);
      if (local) c.clipRect(Skia.XYWHRect(local.x, local.y, local.width, local.height), ClipOp.Intersect, true);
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
    }
    if (faded) c.restore();
    if (clip) {
      c.restore();
      if (edge) {
        const line = Skia.Paint();
        line.setColor(Skia.Color('#FFFFFF'));
        c.drawRect(Skia.XYWHRect(clip.x - p.width * 0.004, clip.y, p.width * 0.008, clip.height), line);
      }
    }
  }
}

/**
 * The reveal video, frame by frame: loads the photos and fonts once, then draws any frame of
 * the timeline with the same renderer as the export. `scale` makes smaller frames (the preview).
 */
/**
 * The reveal for live Play on the canvas: photos and fonts load once, then each frame is recorded
 * as one Skia picture with the same renderer as the video, so the canvas shows exactly what exports
 * and draws a single node per frame however many pieces are moving.
 */
export async function prepareRevealPictures(p: Project, style: RevealStyle = 'build') {
  const fonts = await loadFontProvider();
  const images = new Map(await Promise.all(p.frames.map(async (f) => [f.id, f.photo ? await loadImage(f.photo.uri) : null] as const)));
  const at = revealPlayer(p, style);
  const bounds = Skia.XYWHRect(0, 0, p.width, p.height);
  return (t: number) => {
    const rec = Skia.PictureRecorder();
    const c = rec.beginRecording(bounds);
    drawLayers(c, p, at(t), images, fonts);
    return rec.finishRecordingAsPicture();
  };
}

export async function prepareReveal(p: Project, scale = 1, style: RevealStyle = 'build') {
  const fonts = await loadFontProvider();
  const images = new Map(await Promise.all(p.frames.map(async (f) => [f.id, f.photo ? await loadImage(f.photo.uri) : null] as const)));
  const at = revealPlayer(p, style);
  const w = Math.round(p.width * scale);
  const h = Math.round(p.height * scale);
  // Video encoders want even sizes.
  const W = w - (w % 2);
  const H = h - (h % 2);
  const surface = Skia.Surface.Make(W, H);
  if (!surface) throw new Error('Could not make a video this size');
  const drawAt = (t: number) => {
    const c = surface.getCanvas();
    c.save();
    c.scale(W / p.width, H / p.height);
    drawLayers(c, p, at(t), images, fonts);
    c.restore();
    surface.flush();
    return surface.makeImageSnapshot();
  };
  return {
    width: W, height: H,
    /** One frame as an image (for the live preview). */
    image: (t: number) => drawAt(t),
    /** One frame as base64 JPEG (for the phone's encoder). */
    jpeg: (t: number) => drawAt(t).encodeToBase64(ImageFormat.JPEG, 90),
    /** One frame as raw RGBA pixels (for the browser's encoder). */
    rgba: (t: number) => drawAt(t).readPixels(0, 0, { width: W, height: H, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Opaque }) as Uint8Array | null,
  };
}
