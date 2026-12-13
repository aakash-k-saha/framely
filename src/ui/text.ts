import { FontSlant, FontWeight, Skia, TextAlign as SkAlign, type SkParagraph, type SkTypefaceFontProvider } from '@shopify/react-native-skia';
import type { ContentRelease, TextFont } from '@framely/shared';
import * as Font from 'expo-font';
import { useEffect, useState } from 'react';
import type { FontId, Frame, TextContent } from '../core';
import { contentFile } from '../data/contentFiles';

/**
 * The four text styles come from the content release (PRD 7.4): each is a font file, downloaded once
 * and cached by its name (the hash of its bytes). Before a release is used, its fonts are registered
 * with Skia (canvas, thumbnails, export) and with React Native (the font picker's previews).
 */
let fonts: Record<FontId, TextFont> | null = null;
let provider: SkTypefaceFontProvider | null = null;
const waiting = new Set<(p: SkTypefaceFontProvider) => void>();

/** The React Native family name a text style is registered under. */
export const rnFontFamily = (id: FontId) => `framely-text-${id}`;

/** A text style's font and spacing, from the current release. */
export function textFont(id: FontId): TextFont {
  if (!fonts) throw new Error('Fonts are not loaded yet');
  return fonts[id];
}

/** Downloads and registers a release's fonts; the release is used only once this has finished. */
export async function prepareTextFonts(release: ContentRelease): Promise<void> {
  const next = Skia.TypefaceFontProvider.Make();
  const byId = {} as Record<FontId, TextFont>;
  await Promise.all(
    release.fonts.map(async (f) => {
      const uri = await contentFile(f.file);
      const face = Skia.Typeface.MakeFreeTypeFaceFromData(await Skia.Data.fromURI(uri));
      if (!face) throw new Error(`${f.family} could not be read`);
      next.registerFont(face, f.family);
      await Font.loadAsync({ [rnFontFamily(f.id)]: uri });
      byId[f.id] = f;
    }),
  );
  fonts = byId;
  provider = next;
  cache.clear();
  waiting.forEach((w) => w(next));
  waiting.clear();
}

/** The Skia fonts of the current release; waits for the first release if it is still loading. */
export function loadFontProvider(): Promise<SkTypefaceFontProvider> {
  return provider ? Promise.resolve(provider) : new Promise((r) => waiting.add(r));
}

export function useFontProvider(): SkTypefaceFontProvider | null {
  const [p, setP] = useState<SkTypefaceFontProvider | null>(provider);
  useEffect(() => {
    let live = true;
    void loadFontProvider().then((x) => live && setP(x));
    return () => { live = false; };
  }, []);
  return p;
}

const ALIGN = { left: SkAlign.Left, center: SkAlign.Center, right: SkAlign.Right };
const cache = new Map<string, { para: SkParagraph; height: number }>();

/** Lays out a text box at its width. Cached, because the canvas asks on every frame of a drag. */
export function layoutText(t: TextContent, width: number, provider: SkTypefaceFontProvider): { para: SkParagraph; height: number } {
  const key = `${t.content}|${t.font}|${t.size}|${t.color}|${t.align}|${Math.round(width)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const f = textFont(t.font);
  const para = Skia.ParagraphBuilder.Make({ textAlign: ALIGN[t.align] }, provider)
    .pushStyle({
      color: Skia.Color(t.color),
      fontFamilies: [f.family],
      fontSize: t.size,
      heightMultiplier: f.lineHeight,
      letterSpacing: f.spacing * t.size,
      fontStyle: { weight: FontWeight.Normal, slant: f.slant ? FontSlant.Italic : FontSlant.Upright },
    })
    .addText(t.content)
    .pop()
    .build();
  para.layout(width);
  const out = { para, height: Math.max(t.size * 0.8, para.getHeight()) };
  if (cache.size > 200) cache.clear();
  cache.set(key, out);
  return out;
}

/** Frames with each text box's height replaced by its measured height. */
export function measured(frames: Frame[], provider: SkTypefaceFontProvider | null): Frame[] {
  if (!provider) return frames;
  return frames.map((f) => (f.text ? { ...f, height: layoutText(f.text, f.width, provider).height } : f));
}
