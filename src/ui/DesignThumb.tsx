import { Canvas, Group, Image, Rect, Skia, useImage } from '@shopify/react-native-skia';
import type { Frame, Project } from '../core';

function ThumbFrame({ f }: { f: Frame }) {
  const img = useImage(f.photo?.uri ?? null);
  return (
    <Group transform={[{ translateX: f.x }, { translateY: f.y }, { rotate: (f.rotation * Math.PI) / 180 }]}>
      <Group clip={Skia.XYWHRect(-f.width / 2, -f.height / 2, f.width, f.height)}>
        {img ? <Image image={img} x={-f.width / 2} y={-f.height / 2} width={f.width} height={f.height} fit="cover" /> : <Rect x={-f.width / 2} y={-f.height / 2} width={f.width} height={f.height} color="#DDDDE2" />}
      </Group>
    </Group>
  );
}

/** A small static render of a design, for the home screen. */
export function DesignThumb({ project, maxW, maxH }: { project: Project; maxW: number; maxH: number }) {
  const s = Math.min(maxW / project.width, maxH / project.height);
  return (
    <Canvas style={{ width: project.width * s, height: project.height * s }}>
      <Group transform={[{ scale: s }]}>
        <Rect x={0} y={0} width={project.width} height={project.height} color={project.background} />
        {project.frames.map((f) => <ThumbFrame key={f.id} f={f} />)}
      </Group>
    </Canvas>
  );
}
