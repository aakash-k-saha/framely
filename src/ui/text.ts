import { FontSlant, FontWeight, Skia, TextAlign as SkAlign, type SkParagraph, type SkTypefaceFontProvider } from '@shopify/react-native-skia';
import { Asset } from 'expo-asset';
import { useEffect, useState } from 'react';
import type { FontId, Frame, TextContent } from '../core';

/** The four text styles, each a bundled font (all under the SIL Open Font License). */
export const FONTS: Record<FontId, { family: string; label: string; mod: number; spacing: number; lineHeight: number; slant?: boolean }> = {
  modern: { family: 'Manrope', label: 'Modern', mod: require('@expo-google-fonts/manrope/800ExtraBold/Manrope_800ExtraBold.ttf'), spacing: -0.035, lineHeight: 1.08 },
  editorial: { family: 'Playfair Display', label: 'Editorial', mod: require('@expo-google-fonts/playfair-display/700Bold_Italic/PlayfairDisplay_700Bold_Italic.ttf'), spacing: -0.01, lineHeight: 1.1, slant: true },
  hand: { family: 'Caveat', label: 'Handwritten', mod: require('@expo-google-fonts/caveat/700Bold/Caveat_700Bold.ttf'), spacing: 0, lineHeight: 1.0 },
  display: { family: 'Bebas Neue', label: 'Display', mod: require('@expo-google-fonts/bebas-neue/400Regular/BebasNeue_400Regular.ttf'), spacing: 0.02, lineHeight: 0.98 },
};

let loading: Promise<SkTypefaceFontProvider> | null = null;

/** Loads the fonts into Skia once; the canvas, thumbnails and export all share them. */
export function loadFontProvider(): Promise<SkTypefaceFontProvider> {
  loading ??= (async () => {
    const provider = Skia.TypefaceFontProvider.Make();
    await Promise.all(
      Object.values(FONTS).map(async (f) => {
        const asset = Asset.fromModule(f.mod);
        if (!asset.localUri) await asset.downloadAsync().catch(() => undefined);
        const data = await Skia.Data.fromURI(asset.localUri ?? asset.uri);
        const face = Skia.Typeface.MakeFreeTypeFaceFromData(data);
        if (face) provider.registerFont(face, f.family);
      }),
    );
    return provider;
  })();
  return loading;
}

export function useFontProvider(): SkTypefaceFontProvider | null {
  const [p, setP] = useState<SkTypefaceFontProvider | null>(null);
  useEffect(() => {
    let live = true;
    loadFontProvider().then((x) => live && setP(x)).catch(() => undefined);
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
  const f = FONTS[t.font];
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
