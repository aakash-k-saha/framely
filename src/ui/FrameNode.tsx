import { Blur, Circle, Group, Image, Line, Paragraph, Path, RoundedRect, Rect, Skia, useImage, vec, type SkImage, type SkTypefaceFontProvider } from '@shopify/react-native-skia';
import { layoutText } from './text';
import { useEffect, useMemo } from 'react';
import { useDerivedValue, useSharedValue, withSpring } from 'react-native-reanimated';
import type { Frame } from '../core';
import { springs } from './theme';

const ROTATE_KNOB = 34;
/** A small circular arrow drawn inside the rotate knob, in screen points around 0,0. */
const arrow = Skia.Path.MakeFromSVGString('M 4.2 -2.6 A 5 5 0 1 0 5 1.2 M 4.2 -2.6 L 4.6 -5.6 M 4.2 -2.6 L 1.3 -3.2')!;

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
  /** Colour of the rotate knob. */
  knob: string;
  /** 'photo' draws the picture; 'overlay' draws only the selection outline and handles, on top of everything. */
  layer?: 'photo' | 'overlay';
  /** Skip the pop-in when it first appears (a copy laid over the design while a reveal plays). */
  instant?: boolean;
  /** Fonts for text boxes; text is skipped until they load. */
  fonts?: SkTypefaceFontProvider | null;
}

/**
 * One frame on the Skia canvas. Motion runs on the UI thread through Reanimated values:
 * it pops in when added, lifts with a soft shadow while dragged, and its selection fades in.
 */
export function FrameNode({ frame, selected, dragging, scale, ink, halo, emptyFill, knob, layer = 'photo', fonts, instant }: Props) {
  const img = useFrameImage(frame.photo?.uri);
  const { width: w, height: h, x, y, rotation } = frame;
  const px = 1 / scale;

  const appear = useSharedValue(instant ? 1 : 0);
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

  const hr = 7 * px;

  return (
    <Group transform={transform} opacity={opacity}>
      {layer === 'photo' && frame.text && fonts && (
        <Paragraph paragraph={layoutText(frame.text, w, fonts).para} x={-w / 2} y={-h / 2} width={w} />
      )}
      {layer === 'photo' && !frame.text && <>
      <RoundedRect x={-w / 2} y={shadowY} width={w} height={h} r={8 * px} color="#000000" opacity={shadowOpacity}>
        <Blur blur={18 * px} />
      </RoundedRect>
      <Group clip={Skia.XYWHRect(-w / 2, -h / 2, w, h)}>
        {img ? (
          <Image image={img} x={-w / 2} y={-h / 2} width={w} height={h} fit="cover" />
        ) : (
          <>
            <Rect x={-w / 2} y={-h / 2} width={w} height={h} color={emptyFill} />
            <Circle cx={0} cy={0} r={22 * px} color={knob} />
            <Line p1={vec(-8 * px, 0)} p2={vec(8 * px, 0)} color="#FFFFFF" strokeWidth={2.6 * px} strokeCap="round" />
            <Line p1={vec(0, -8 * px)} p2={vec(0, 8 * px)} color="#FFFFFF" strokeWidth={2.6 * px} strokeCap="round" />
          </>
        )}
      </Group>
      </>}
      {layer === 'overlay' && <Group opacity={sel}>
        <Rect x={-w / 2} y={-h / 2} width={w} height={h} color={halo} style="stroke" strokeWidth={5 * px} />
        <Rect x={-w / 2} y={-h / 2} width={w} height={h} color={ink} style="stroke" strokeWidth={2 * px} />
        {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sy]) => (
          <Group key={`${sx}${sy}`}>
            <Circle cx={(sx * w) / 2} cy={(sy * h) / 2} r={hr + 1.5 * px} color={ink} />
            <Circle cx={(sx * w) / 2} cy={(sy * h) / 2} r={hr - 0.5 * px} color={halo} />
          </Group>
        ))}
        {/* Rotate knob above the top edge. */}
        <Line p1={vec(0, -h / 2)} p2={vec(0, -h / 2 - (ROTATE_KNOB - 11) * px)} color={halo} strokeWidth={4 * px} />
        <Line p1={vec(0, -h / 2)} p2={vec(0, -h / 2 - (ROTATE_KNOB - 11) * px)} color={ink} strokeWidth={1.5 * px} />
        <Circle cx={0} cy={-h / 2 - ROTATE_KNOB * px} r={12 * px} color={halo} />
        <Circle cx={0} cy={-h / 2 - ROTATE_KNOB * px} r={10 * px} color={knob} />
        <Path path={arrow} transform={[{ translateX: 0 }, { translateY: -h / 2 - ROTATE_KNOB * px }, { scale: px }]} color="#FFFFFF" style="stroke" strokeWidth={1.8} strokeCap="round" />
      </Group>}
    </Group>
  );
}
