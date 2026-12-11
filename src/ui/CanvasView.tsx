import { Canvas, Group, Rect } from '@shopify/react-native-skia';
import { useRef, useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import { FORMATS, useEditor, type Editor, type Frame } from '../core';
import { FrameNode } from './FrameNode';
import { hitTest } from './geometry';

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
    },
    onUpdate: (e) => {
      const d = drag.current;
      if (d) setLive({ id: d.id, x: d.x0 + e.translationX / scale, y: d.y0 + e.translationY / scale });
    },
    onDeactivate: (e) => {
      const d = drag.current;
      drag.current = null;
      setLive(null);
      if (d && !e.canceled) {
        editor.run([{ type: 'move', id: d.id, x: Math.round(d.x0 + e.translationX / scale), y: Math.round(d.y0 + e.translationY / scale) }]);
      }
    },
  });

  const gesture = useExclusiveGestures(pan, tap);

  const onLayout = (e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }} onLayout={onLayout}>
      {scale > 0 && (
        <GestureDetector gesture={gesture}>
          <View style={{ width: cw, height: ch, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } }}>
            <Canvas style={{ width: cw, height: ch }}>
              <Group transform={[{ scale }]}>
                <Rect x={0} y={0} width={fmt.width} height={fmt.height} color={project.background} />
                {project.frames.map((f) => (
                  <FrameNode
                    key={f.id}
                    frame={live?.id === f.id ? { ...f, x: live.x, y: live.y } : f}
                    selected={f.id === selectedId}
                    scale={scale}
                  />
                ))}
              </Group>
            </Canvas>
          </View>
        </GestureDetector>
      )}
    </View>
  );
}
