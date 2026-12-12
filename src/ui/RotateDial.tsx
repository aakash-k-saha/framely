import { RotateCcw, RotateCw } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { FadeOutDown, ZoomIn } from 'react-native-reanimated';
import type { Editor, Frame } from '../core';
import { PressableScale } from './components/PressableScale';
import { live, snapAngle, useLive, wrapAngle } from './livePreview';
import { font, glass, lift, radius, springs, useTheme } from './theme';

const PX_PER_DEG = 7;
const SPAN = 26; // degrees shown either side of the centre

/**
 * A tick-mark rotation dial for the selected photo, like a photo editor's straighten control.
 * Dragging the strip previews the angle on the canvas; releasing commits one rotate command.
 */
export function RotateDial({ editor, frame, onDone }: { editor: Editor; frame: Frame; onDone: () => void }) {
  const t = useTheme();
  const patch = useLive();
  const [w, setW] = useState(320);
  const start = useRef(frame.rotation);
  const shown = patch?.id === frame.id && patch.rotation !== undefined ? patch.rotation : frame.rotation;

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 1,
    onActivate: () => { start.current = frame.rotation; },
    onUpdate: (e) => live.set({ id: frame.id, rotation: wrapAngle(snapAngle(start.current - e.translationX / PX_PER_DEG, 1)) }),
    onDeactivate: (e) => {
      const p = live.get();
      live.set(null);
      if (!e.canceled && p?.id === frame.id && p.rotation !== undefined) editor.run([{ type: 'rotate', id: frame.id, degrees: Math.round(p.rotation) }]);
    },
  });

  const set = (deg: number) => editor.run([{ type: 'rotate', id: frame.id, degrees: wrapAngle(deg) }]);
  const base = Math.round(shown);
  const ticks = [];
  for (let d = base - SPAN; d <= base + SPAN; d++) {
    const x = w / 2 + (d - shown) * PX_PER_DEG;
    const major = d % 15 === 0;
    const mid = d % 5 === 0;
    ticks.push(
      <View key={d} style={[styles.tick, { left: x, height: major ? 22 : mid ? 14 : 8, backgroundColor: major ? t.ink : t.muted, opacity: major ? 1 : mid ? 0.7 : 0.4 }]} />,
    );
    if (major) ticks.push(<Text key={`l${d}`} style={[styles.tickLabel, { left: x - 20, color: t.muted }]}>{wrapAngle(d)}°</Text>);
  }

  return (
    <Animated.View entering={ZoomIn.springify().damping(springs.bouncy.damping)} exiting={FadeOutDown.duration(150)} style={[styles.card, glass(t, 28), lift(t, 2)]}>
      <View style={styles.head}>
        <PressableScale onPress={() => set(shown - 90)} style={[styles.round, { backgroundColor: t.well }]} accessibilityRole="button" accessibilityLabel="Rotate left 90 degrees">
          <RotateCcw size={18} color={t.ink} strokeWidth={2} />
        </PressableScale>
        <View style={{ alignItems: 'center' }}>
          <Text style={[styles.num, { color: t.ink }]}>{Math.round(shown)}<Text style={{ color: t.accent }}>°</Text></Text>
          <Text style={[styles.cap, { color: t.muted }]}>Drag to straighten</Text>
        </View>
        <PressableScale onPress={() => set(shown + 90)} style={[styles.round, { backgroundColor: t.well }]} accessibilityRole="button" accessibilityLabel="Rotate right 90 degrees">
          <RotateCw size={18} color={t.ink} strokeWidth={2} />
        </PressableScale>
      </View>
      <GestureDetector gesture={pan}>
        <View style={styles.strip} onLayout={(e) => setW(e.nativeEvent.layout.width)} accessibilityLabel="Rotation dial">
          {ticks}
          <View style={[styles.needle, { left: w / 2 - 1.5, backgroundColor: t.accent }]} />
        </View>
      </GestureDetector>
      <View style={styles.actions}>
        <PressableScale onPress={() => set(0)} style={[styles.pill, { backgroundColor: t.well }]} accessibilityRole="button" accessibilityLabel="Reset rotation">
          <Text style={[styles.pillText, { color: t.ink }]}>Reset</Text>
        </PressableScale>
        <PressableScale onPress={onDone} style={[styles.pill, { backgroundColor: t.accent }]} accessibilityRole="button" accessibilityLabel="Done rotating">
          <Text style={[styles.pillText, { color: t.onAccent }]}>Done</Text>
        </PressableScale>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute', bottom: 10, left: 12, right: 12, borderRadius: 28, padding: 14 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  num: { ...font.light, fontSize: 36, letterSpacing: -1.4, lineHeight: 40 },
  cap: { ...font.semibold, fontSize: 11 },
  strip: { height: 50, marginTop: 8, overflow: 'hidden' },
  tick: { position: 'absolute', top: 4, width: 1.5, borderRadius: 1 },
  tickLabel: { position: 'absolute', top: 30, width: 40, textAlign: 'center', ...font.semibold, fontSize: 10 },
  needle: { position: 'absolute', top: 0, width: 3, height: 30, borderRadius: 2 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  pill: { flex: 1, height: 42, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  pillText: { ...font.bold, fontSize: 14 },
});
