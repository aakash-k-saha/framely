import { Blur, Circle, Group, Image, Line, RoundedRect, Rect, Skia, useImage, vec, type SkImage } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated';
import type { Frame } from '../core';
import { springs } from './theme';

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

interface Props {
  frame: Frame;
  selected: boolean;
  dragging: boolean;
  /** Canvas pixels per screen point, so strokes and handles stay the same size on screen. */
  scale: number;
  /** Selection outline colour and the halo around it. */
  ink: string;
  halo: string;
  emptyFill: string;
}

/**
 * One frame on the Skia canvas. Motion runs on the UI thread through Reanimated values:
 * it pops in when added, lifts with a soft shadow while dragged, and its selection fades in.
 */
export function FrameNode({ frame, selected, dragging, scale, ink, halo, emptyFill }: Props) {
  const img = useFrameImage(frame.photo?.uri);
  const { width: w, height: h, x, y, rotation } = frame;
  const px = 1 / scale;

  const appear = useSharedValue(0);
  const sel = useSharedValue(0);
  const lift = useSharedValue(0);
  useEffect(() => {
    appear.value = withSpring(1, springs.bouncy);
  }, [appear]);
  useEffect(() => {
    sel.value = withSpring(selected ? 1 : 0, springs.snappy);
  }, [selected, sel]);
  useEffect(() => {
    lift.value = withSpring(dragging ? 1 : 0, springs.snappy);
  }, [dragging, lift]);

  const transform = useDerivedValue(
    () => [
      { translateX: x },
      { translateY: y },
      { rotate: (rotation * Math.PI) / 180 },
      { scale: (0.82 + 0.18 * appear.value) * (1 + 0.035 * lift.value) },
    ],
    [x, y, rotation],
  );
  const opacity = useDerivedValue(() => Math.min(1, appear.value * 1.4));
  const shadowOpacity = useDerivedValue(() => 0.06 + 0.22 * lift.value + 0.04 * sel.value);
  const shadowY = useDerivedValue(() => -h / 2 + (6 + 22 * lift.value) * px);

  const plus = Math.min(w, h) * 0.08;
  const hr = 7 * px;

  return (
    <Group transform={transform} opacity={opacity}>
      <RoundedRect x={-w / 2} y={shadowY} width={w} height={h} r={8 * px} color="#000000" opacity={shadowOpacity}>
        <Blur blur={18 * px} />
      </RoundedRect>
      <Group clip={Skia.XYWHRect(-w / 2, -h / 2, w, h)}>
        {img ? (
          <Image image={img} x={-w / 2} y={-h / 2} width={w} height={h} fit="cover" />
        ) : (
          <>
            <Rect x={-w / 2} y={-h / 2} width={w} height={h} color={emptyFill} />
            <Line p1={vec(-plus, 0)} p2={vec(plus, 0)} color={ink} strokeWidth={3 * px} strokeCap="round" />
            <Line p1={vec(0, -plus)} p2={vec(0, plus)} color={ink} strokeWidth={3 * px} strokeCap="round" />
          </>
        )}
      </Group>
      <Group opacity={sel}>
        <Rect x={-w / 2} y={-h / 2} width={w} height={h} color={halo} style="stroke" strokeWidth={5 * px} />
        <Rect x={-w / 2} y={-h / 2} width={w} height={h} color={ink} style="stroke" strokeWidth={2 * px} />
        {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => (
          <Group key={`${sx}${sy}`}>
            <Circle cx={(sx * w) / 2} cy={(sy * h) / 2} r={hr + 1.5 * px} color={ink} />
            <Circle cx={(sx * w) / 2} cy={(sy * h) / 2} r={hr - 0.5 * px} color={halo} />
          </Group>
        ))}
      </Group>
    </Group>
  );
}
