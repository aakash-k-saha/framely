import { Canvas, Group, Rect } from '@shopify/react-native-skia';
import { ImagePlus } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { FORMATS, useEditor, type Editor, type Frame } from '../core';
import { FrameNode } from './FrameNode';
import { hitTest } from './geometry';
import { colors, fonts, shadow, springs } from './theme';

interface Drag {
  id: string;
  x0: number;
  y0: number;
}

/**
 * Draws the project with Skia and turns touches into commands. While a finger is down
 * the frame moves locally; on release one `move` command is sent, so a drag is one undo step.
 */
export function CanvasView({ editor }: { editor: Editor }) {
  const project = useEditor(editor, (s) => s.history.present);
  const selectedId = useEditor(editor, (s) => s.selectedId);
  const fmt = FORMATS[project.format];
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [live, setLive] = useState<{ id: string; x: number; y: number } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const drag = useRef<Drag | null>(null);

  const scale = box.w && box.h ? Math.min(box.w / fmt.width, box.h / fmt.height) : 0;
  const cw = fmt.width * scale;
  const ch = fmt.height * scale;
  const toCanvas = (x: number, y: number) => ({ x: x / scale, y: y / scale });

  const tap = useTapGesture({
    runOnJS: true,
    onActivate: (e) => {
      const p = toCanvas(e.x, e.y);
      editor.select(hitTest(editor.project.frames, p.x, p.y)?.id ?? null);
    },
  });

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 4,
    onActivate: (e) => {
      const p = toCanvas(e.x - e.translationX, e.y - e.translationY);
      const sel = editor.project.frames.find((f) => f.id === editor.getState().selectedId);
      const hit = hitTest(editor.project.frames, p.x, p.y);
      // Prefer the selected frame if the touch is on it, so overlapping frames are easy to drag.
      const target: Frame | null = sel && hit && hitTest([sel], p.x, p.y) ? sel : hit;
      if (!target) return;
      editor.select(target.id);
      drag.current = { id: target.id, x0: target.x, y0: target.y };
      setDragId(target.id);
    },
    onUpdate: (e) => {
      const d = drag.current;
      if (d) setLive({ id: d.id, x: d.x0 + e.translationX / scale, y: d.y0 + e.translationY / scale });
    },
    onDeactivate: (e) => {
      const d = drag.current;
      drag.current = null;
      setDragId(null);
      setLive(null);
      if (d && !e.canceled) {
        editor.run([{ type: 'move', id: d.id, x: Math.round(d.x0 + e.translationX / scale), y: Math.round(d.y0 + e.translationY / scale) }]);
      }
    },
  });

  const gesture = useExclusiveGestures(pan, tap);
  const onLayout = (e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

  return (
    <View style={styles.fill} onLayout={onLayout}>
      {scale > 0 && (
        <Animated.View layout={LinearTransition.springify().damping(springs.soft.damping).stiffness(springs.soft.stiffness)} style={[styles.paper, { width: cw, height: ch }]}>
          <GestureDetector gesture={gesture}>
            <View style={styles.clip}>
              <Canvas style={{ width: cw, height: ch }}>
                <Group transform={[{ scale }]}>
                  <Rect x={0} y={0} width={fmt.width} height={fmt.height} color={project.background} />
                  {project.frames.map((f) => (
                    <FrameNode
                      key={f.id}
                      frame={live?.id === f.id ? { ...f, x: live.x, y: live.y } : f}
                      selected={f.id === selectedId}
                      dragging={f.id === dragId}
                      scale={scale}
                    />
                  ))}
                </Group>
              </Canvas>
            </View>
          </GestureDetector>
          {project.frames.length === 0 && (
            <Animated.View entering={FadeIn.duration(400)} exiting={FadeOut.duration(200)} style={styles.empty} pointerEvents="none">
              <View style={styles.emptyIcon}>
                <ImagePlus size={26} color={colors.accent} strokeWidth={2} />
              </View>
              <Text style={styles.emptyTitle}>Start your design</Text>
              <Text style={styles.emptyText}>Add photos from the dock, or ask Framely below.</Text>
            </Animated.View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  paper: { borderRadius: 6, backgroundColor: colors.white, ...shadow.float },
  clip: { flex: 1, borderRadius: 6, overflow: 'hidden' },
  empty: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.ink, marginBottom: 4 },
  emptyText: { fontFamily: fonts.regular, fontSize: 14, color: colors.muted, textAlign: 'center' },
});
