import { Group, Image, Line, Rect, Skia, useImage, vec, type SkImage } from '@shopify/react-native-skia';
import { useMemo } from 'react';
import type { Frame } from '../core';

function useFrameImage(uri: string | undefined): SkImage | null {
  // data: URIs (photos picked on web) are decoded directly; others are loaded by Skia.
  const decoded = useMemo(() => {
    if (!uri?.startsWith('data:')) return null;
    const data = Skia.Data.fromBase64(uri.slice(uri.indexOf(',') + 1));
    return Skia.Image.MakeImageFromEncoded(data);
  }, [uri]);
  const loaded = useImage(uri && !uri.startsWith('data:') ? uri : null);
  return decoded ?? loaded;
}

export function FrameNode({ frame, selected, scale }: { frame: Frame; selected: boolean; scale: number }) {
  const img = useFrameImage(frame.photo?.uri);
  const { width: w, height: h } = frame;
  const stroke = 2 / scale;
  const plus = Math.min(w, h) * 0.12;
  return (
    <Group transform={[{ translateX: frame.x }, { translateY: frame.y }, { rotate: (frame.rotation * Math.PI) / 180 }]}>
      <Group clip={Skia.XYWHRect(-w / 2, -h / 2, w, h)}>
        {img ? (
          <Image image={img} x={-w / 2} y={-h / 2} width={w} height={h} fit="cover" />
        ) : (
          <>
            <Rect x={-w / 2} y={-h / 2} width={w} height={h} color="#e9e6f2" />
            <Line p1={vec(-plus, 0)} p2={vec(plus, 0)} color="#8d86a8" strokeWidth={stroke * 2} />
            <Line p1={vec(0, -plus)} p2={vec(0, plus)} color="#8d86a8" strokeWidth={stroke * 2} />
          </>
        )}
      </Group>
      {selected && (
        <>
          <Rect x={-w / 2} y={-h / 2} width={w} height={h} color="#6c4cf5" style="stroke" strokeWidth={stroke * 1.5} />
          {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => (
            <Group key={`${sx}${sy}`}>
              <Rect x={(sx * w) / 2 - 7 / scale} y={(sy * h) / 2 - 7 / scale} width={14 / scale} height={14 / scale} color="#ffffff" />
              <Rect
                x={(sx * w) / 2 - 7 / scale}
                y={(sy * h) / 2 - 7 / scale}
                width={14 / scale}
                height={14 / scale}
                color="#6c4cf5"
                style="stroke"
                strokeWidth={stroke}
              />
            </Group>
          ))}
        </>
      )}
    </Group>
  );
}
