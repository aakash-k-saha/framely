import { Canvas, Group, Image, Paragraph, Rect, Skia, useImage, type SkTypefaceFontProvider } from '@shopify/react-native-skia';
import { layoutText, useFontProvider } from './text';
import type { Frame, Project } from '../core';

function ThumbFrame({ f, fonts }: { f: Frame; fonts: SkTypefaceFontProvider | null }) {
  const img = useImage(f.photo?.uri ?? null);
  if (f.text) {
    if (!fonts) return null;
    const { para, height } = layoutText(f.text, f.width, fonts);
    return (
      <Group transform={[{ translateX: f.x }, { translateY: f.y }, { rotate: (f.rotation * Math.PI) / 180 }]}>
        <Paragraph paragraph={para} x={-f.width / 2} y={-height / 2} width={f.width} />
      </Group>
    );
  }
  return (
    <Group transform={[{ translateX: f.x }, { translateY: f.y }, { rotate: (f.rotation * Math.PI) / 180 }]}>
      <Group clip={Skia.XYWHRect(-f.width / 2, -f.height / 2, f.width, f.height)}>
        {img ? <Image image={img} x={-f.width / 2} y={-f.height / 2} width={f.width} height={f.height} fit="cover" /> : <Rect x={-f.width / 2} y={-f.height / 2} width={f.width} height={f.height} color="#DDDDE2" />}
      </Group>
    </Group>
  );
}

/**
 * A static render of a design. `fit="contain"` shows the whole canvas within maxW × maxH;
 * `fit="cover"` fills exactly maxW × maxH and crops, for photo-led cards.
 */
export function DesignThumb({ project, maxW, maxH, fit = 'contain' }: { project: Project; maxW: number; maxH: number; fit?: 'contain' | 'cover' }) {
  const fonts = useFontProvider();
  const cover = fit === 'cover';
  const s = cover ? Math.max(maxW / project.width, maxH / project.height) : Math.min(maxW / project.width, maxH / project.height);
  const w = cover ? maxW : project.width * s;
  const h = cover ? maxH : project.height * s;
  const dx = (w - project.width * s) / 2;
  const dy = (h - project.height * s) / 2;
  return (
    <Canvas style={{ width: w, height: h }} pointerEvents="none">
      <Group transform={[{ translateX: dx }, { translateY: dy }, { scale: s }]}>
        <Rect x={0} y={0} width={project.width} height={project.height} color={project.background} />
        {project.frames.map((f) => <ThumbFrame key={f.id} f={f} fonts={fonts} />)}
      </Group>
    </Canvas>
  );
}
