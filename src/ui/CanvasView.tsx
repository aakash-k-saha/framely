import { BlurMask, Canvas, DashPathEffect, Group, Line, Rect, Skia } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { ImagePlus } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, useCompetingGestures, useExclusiveGestures, usePanGesture, usePinchGesture, useRotationGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { MIN_FRAME_SIZE, REVEAL_SECONDS, revealPlayer, seams, slideCount, snapMove, useEditor, type Editor, type Frame, type RevealLayer, type RevealStyle } from '../core';
import { FrameNode } from './FrameNode';
import { hitTest, toLocal } from './geometry';
import { live, snapAngle, useLive, wrapAngle } from './livePreview';
import { measured, useFontProvider } from './text';
import { font, lift, springs, useTheme } from './theme';

type Mode = 'move' | 'scale' | 'rotate';
interface Drag {
  id: string;
  mode: Mode;
  f0: Frame;
  /** Start point in canvas units. */
  sx: number;
  sy: number;
  /** Which guides were showing, to tick the haptics only when a new one appears. */
  snapKey?: string;
}
interface Two {
  id: string;
  f0: Frame;
  s: number;
  r: number;
}

/** Screen points: how close a touch must be to a handle, and how far the rotate knob sits above the top edge. */
const HANDLE_HIT = 26;
const ROTATE_KNOB = 34;
/** Screen points within which a dragged frame snaps to a guide. */
const SNAP = 7;

/**
 * Draws the project with Skia and turns touches into commands. One finger moves a photo or
 * drags its handles (corners scale, the knob on top rotates); two fingers pinch and twist the
 * selected photo. While a finger is down the change is only previewed; on release one command
 * is sent, so each gesture is a single undo step.
 */
export function CanvasView({ editor, onEditText, onFillFrame, slide = 'all', onSwipe, playing = false, onPlayEnd, playStyle = 'build', playKey = 0, locked = false, onLockedTap }: {
  editor: Editor; onEditText?: (id: string) => void; onFillFrame?: (id: string) => void;
  /** Plays the before and after reveal on the canvas. Nothing is edited; a tap or the end calls onPlayEnd. */
  playing?: boolean; onPlayEnd?: () => void; playStyle?: RevealStyle;
  /** Changes to restart the reveal from the top. */
  playKey?: number;
  /** No editing gestures (reveal mode): a tap calls onLockedTap instead. */
  locked?: boolean; onLockedTap?: () => void;
  /** For a carousel: the slide in view (0-based, with a peek at its neighbours), or 'all' for the whole strip. */
  slide?: number | 'all';
  /** A swipe on empty canvas: -1 for the previous slide, 1 for the next. */
  onSwipe?: (dir: -1 | 1) => void;
}) {
  const t = useTheme();
  const project = useEditor(editor, (s) => s.history.present);
  const selectedId = useEditor(editor, (s) => s.selectedId);
  const patch = useLive();
  const fonts = useFontProvider();
  // Text boxes are drawn and hit-tested at their measured height.
  const frames = measured(project.frames, fonts);
  const framesRef = useRef(frames);
  framesRef.current = frames;
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [dragId, setDragId] = useState<string | null>(null);
  const drag = useRef<Drag | null>(null);
  const two = useRef<Two | null>(null);

  // The reveal, played in place: a clock from 0 to REVEAL_SECONDS that only changes what is drawn.
  const [playT, setPlayT] = useState(0);
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const endRef = useRef(onPlayEnd);
  endRef.current = onPlayEnd;
  const lockedRef = useRef(locked);
  lockedRef.current = locked || playing;
  const lockedTapRef = useRef(onLockedTap ?? onPlayEnd);
  lockedTapRef.current = onLockedTap ?? onPlayEnd;
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const t0 = Date.now();
    setPlayT(0);
    const tick = () => {
      const now = (Date.now() - t0) / 1000;
      if (now >= REVEAL_SECONDS) { setPlayT(REVEAL_SECONDS); endRef.current?.(); return; }
      setPlayT(now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, playStyle, playKey]);
  // Any change to the design (an undo from elsewhere, say) stops the show.
  const shown = useRef(project);
  useEffect(() => {
    if (shown.current !== project && playingRef.current) endRef.current?.();
    shown.current = project;
  }, [project]);

  // The part of the canvas in view: all of it, or one carousel slide with a peek either side.
  const n = slideCount(project);
  const sw = project.width / n;
  const focus = n > 1 && slide !== 'all' ? Math.min(slide, n - 1) : null;
  const PEEK = 0.16;
  const x0 = focus === null ? 0 : Math.max(0, (focus - PEEK) * sw);
  const x1 = focus === null ? project.width : Math.min(project.width, (focus + 1 + PEEK) * sw);
  const viewW = x1 - x0;
  const scale = box.w && box.h ? Math.min(box.w / viewW, box.h / project.height) : 0;
  const cw = viewW * scale;
  const ch = project.height * scale;
  const toCanvas = (x: number, y: number) => ({ x: x / scale + x0, y: y / scale });
  const swipe = useRef<boolean>(false);
  const maxW = project.width * 1.9;
  const maxH = project.height * 1.9;
  const sized = (f: Frame, k: number) => {
    const s = Math.max(MIN_FRAME_SIZE / Math.min(f.width, f.height), Math.min(k, maxW / f.width, maxH / f.height));
    return { width: Math.round(f.width * s), height: Math.round(f.height * s), ...(f.text ? { text: { ...f.text, size: f.text.size * s } } : {}) };
  };

  /** Which handle of the selected frame, if any, is under a canvas point. */
  const handleAt = (f: Frame, px: number, py: number): Mode | null => {
    const l = toLocal(f, px, py);
    const r = HANDLE_HIT / scale;
    const knobY = -f.height / 2 - ROTATE_KNOB / scale;
    if (Math.hypot(l.x, l.y - knobY) <= r) return 'rotate';
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      if (Math.hypot(l.x - (sx * f.width) / 2, l.y - (sy * f.height) / 2) <= r) return 'scale';
    }
    return null;
  };

  const tap = useTapGesture({
    runOnJS: true,
    onActivate: (e) => {
      if (lockedRef.current) { lockedTapRef.current?.(); return; }
      const p = toCanvas(e.x, e.y);
      const hit = hitTest(framesRef.current, p.x, p.y);
      // Tapping a text box that is already selected opens its editor.
      if (hit?.text && hit.id === editor.getState().selectedId) onEditText?.(hit.id);
      // Tapping an empty frame asks for a photo.
      if (hit && !hit.text && !hit.photo) onFillFrame?.(hit.id);
      editor.select(hit?.id ?? null);
    },
  });

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 3,
    maxPointers: 1,
    onActivate: (e) => {
      if (lockedRef.current) return;
      const p = toCanvas(e.x - e.translationX, e.y - e.translationY);
      const sel = framesRef.current.find((f) => f.id === editor.getState().selectedId);
      const handle = sel ? handleAt(sel, p.x, p.y) : null;
      if (sel && handle) {
        drag.current = { id: sel.id, mode: handle, f0: sel, sx: p.x, sy: p.y };
        setDragId(sel.id);
        return;
      }
      const hit = hitTest(framesRef.current, p.x, p.y);
      // Prefer the selected frame if the touch is on it, so overlapping frames are easy to drag.
      const target: Frame | null = sel && hit && hitTest([sel], p.x, p.y) ? sel : hit;
      if (!target) { swipe.current = n > 1; return; }
      editor.select(target.id);
      drag.current = { id: target.id, mode: 'move', f0: target, sx: p.x, sy: p.y };
      setDragId(target.id);
    },
    onUpdate: (e) => {
      const d = drag.current;
      if (!d) return;
      const cx = d.sx + e.translationX / scale;
      const cy = d.sy + e.translationY / scale;
      const f = d.f0;
      if (d.mode === 'move') {
        // Snap to canvas edges and centre, and to other frames, within a few screen points.
        const s = snapMove(f, f.x + (cx - d.sx), f.y + (cy - d.sy), framesRef.current, project, SNAP / scale);
        const key = `${s.guides.v.join()}|${s.guides.h.join()}`;
        if (key !== d.snapKey && key !== '|' && Platform.OS !== 'web') void Haptics.selectionAsync();
        d.snapKey = key;
        live.set({ id: d.id, x: s.x, y: s.y, guides: s.guides });
      }
      else if (d.mode === 'scale') {
        const k = Math.hypot(cx - f.x, cy - f.y) / Math.max(1, Math.hypot(d.sx - f.x, d.sy - f.y));
        live.set({ id: d.id, ...sized(f, k) });
      } else {
        const a0 = Math.atan2(d.sy - f.y, d.sx - f.x);
        const a1 = Math.atan2(cy - f.y, cx - f.x);
        live.set({ id: d.id, rotation: wrapAngle(snapAngle(f.rotation + ((a1 - a0) * 180) / Math.PI)) });
      }
    },
    onDeactivate: (e) => {
      if (swipe.current) {
        swipe.current = false;
        if (!e.canceled && Math.abs(e.translationX) > 40 && Math.abs(e.translationX) > Math.abs(e.translationY)) onSwipe?.(e.translationX < 0 ? 1 : -1);
      }
      const d = drag.current;
      const p = live.get();
      drag.current = null;
      setDragId(null);
      live.set(null);
      if (!d || e.canceled || !p || p.id !== d.id) return;
      if (d.mode === 'move' && p.x !== undefined && p.y !== undefined) editor.run([{ type: 'move', id: d.id, x: Math.round(p.x), y: Math.round(p.y) }]);
      if (d.mode === 'scale' && p.width && p.height) editor.run([{ type: 'resize', id: d.id, width: p.width, height: p.height }]);
      if (d.mode === 'rotate' && p.rotation !== undefined) editor.run([{ type: 'rotate', id: d.id, degrees: p.rotation }]);
    },
  });

  // Two fingers: pinch to scale and twist to rotate the selected photo (or the one under the fingers).
  const startTwo = (fx: number, fy: number) => {
    if (two.current || lockedRef.current) return;
    const p = toCanvas(fx, fy);
    const fs = framesRef.current;
    const target = fs.find((f) => f.id === editor.getState().selectedId) ?? hitTest(fs, p.x, p.y);
    if (!target) return;
    editor.select(target.id);
    two.current = { id: target.id, f0: target, s: 1, r: 0 };
    setDragId(target.id);
  };
  const showTwo = () => {
    const c = two.current;
    if (c) live.set({ id: c.id, ...sized(c.f0, c.s), rotation: wrapAngle(snapAngle(c.f0.rotation + c.r, 2)) });
  };
  const endTwo = () => {
    const c = two.current;
    const p = live.get();
    two.current = null;
    setDragId(null);
    live.set(null);
    if (!c || !p || p.id !== c.id || p.width === undefined || p.height === undefined || p.rotation === undefined) return;
    editor.run([{ type: 'resize', id: c.id, width: p.width, height: p.height }, { type: 'rotate', id: c.id, degrees: p.rotation }]);
  };
  const pinch = usePinchGesture({
    runOnJS: true,
    onActivate: (e) => startTwo(e.focalX, e.focalY),
    onUpdate: (e) => { if (two.current) { two.current.s = e.scale; showTwo(); } },
    onDeactivate: endTwo,
  });
  const twist = useRotationGesture({
    runOnJS: true,
    onActivate: (e) => startTwo(e.anchorX, e.anchorY),
    onUpdate: (e) => { if (two.current) { two.current.r = (e.rotation * 180) / Math.PI; showTwo(); } },
    onDeactivate: endTwo,
  });

  const twoFinger = useSimultaneousGestures(pinch, twist);
  const oneFinger = useExclusiveGestures(pan, tap);
  const gesture = useCompetingGestures(twoFinger, oneFinger);
  const onLayout = (e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const ink = t.mode === 'dark' ? t.accent : t.ink;
  const darkPaper = isDark(project.background);
  const layers = playing ? playLayers({ ...project, frames }, playT, playStyle) : null;

  return (
    <View style={styles.fill} onLayout={onLayout}>
      {scale > 0 && (
        <Animated.View layout={LinearTransition.springify().damping(springs.soft.damping).stiffness(springs.soft.stiffness)}
          style={[{ width: cw, height: ch, backgroundColor: project.background, borderRadius: 6 }, lift(t, 2)]}>
          <GestureDetector gesture={gesture}>
            <View style={styles.clip}>
              <Canvas style={{ width: cw, height: ch }}>
                <Group transform={[{ scale }, { translateX: -x0 }]}>
                  <Rect x={0} y={0} width={project.width} height={project.height} color={project.background} />
                  {layers ? layers.map(({ frame: f, opacity, reveal, cover, clip, part, local, fill, shadow }) => {
                    const key = cover ? `${f.id}~cover` : part ? `${f.id}#${part}` : f.id;
                    if (fill) return <Rect key={key} x={f.x - f.width / 2} y={f.y - f.height / 2} width={f.width} height={f.height} color={fill} opacity={opacity} />;
                    const r = local ?? { x: -f.width / 2, y: -f.height / 2, width: f.width, height: f.height };
                    return (
                      <Group key={key}>
                        {!!shadow && !f.text && (
                          <Group transform={[{ translateX: f.x }, { translateY: f.y + project.width * 0.018 * shadow }, { rotate: (f.rotation * Math.PI) / 180 }]}>
                            <Rect x={r.x} y={r.y} width={r.width} height={r.height} color={`rgba(0,0,0,${0.32 * shadow * opacity})`}>
                              <BlurMask blur={project.width * 0.012} style="normal" />
                            </Rect>
                          </Group>
                        )}
                        <Group opacity={opacity}
                          clip={reveal < 1 ? writeClip(f, reveal) : local ? localClip(f, local) : clip ? Skia.XYWHRect(clip.x, clip.y, clip.width, clip.height) : undefined}>
                          <FrameNode frame={f} selected={false} dragging={false} scale={scale} ink={ink} halo="#FFFFFF" emptyFill={t.well} knob={t.accent} fonts={fonts} instant={cover || !!part} />
                        </Group>
                      </Group>
                    );
                  }) : frames.map((f) => (
                    // Same shape as a reveal layer (an empty shadow slot, then the frame), so playing never remounts it.
                    <Group key={f.id}>
                      {false}
                      <Group>
                        <FrameNode frame={patch?.id === f.id ? { ...f, ...patch } : f} selected={f.id === selectedId}
                          dragging={f.id === dragId} scale={scale} ink={ink} halo="#FFFFFF" emptyFill={t.well} knob={t.accent} fonts={fonts} />
                      </Group>
                    </Group>
                  ))}
                  {layers?.filter((l) => l.edge && l.clip).map((l) => (
                    <Rect key="swipe-line" x={l.clip!.x - 2.5 / scale} y={0} width={5 / scale} height={project.height} color="#FFFFFF" />
                  ))}
                  {!layers && (<>
                  {seams(project).map((x) => (
                    <Line key={`seam${x}`} p1={{ x, y: 0 }} p2={{ x, y: project.height }} color={darkPaper ? 'rgba(255,255,255,0.55)' : 'rgba(20,20,22,0.32)'} strokeWidth={1.25 / scale}>
                      <DashPathEffect intervals={[8 / scale, 6 / scale]} />
                    </Line>
                  ))}
                  {focus !== null && focus > 0 && <Rect x={0} y={0} width={focus * sw} height={project.height} color={t.bg} opacity={0.55} />}
                  {focus !== null && focus < n - 1 && <Rect x={(focus + 1) * sw} y={0} width={project.width - (focus + 1) * sw} height={project.height} color={t.bg} opacity={0.55} />}
                  {patch?.guides?.v.map((gx) => (
                    <Line key={`gv${gx}`} p1={{ x: gx, y: 0 }} p2={{ x: gx, y: project.height }} color={t.accent} strokeWidth={1.5 / scale} />
                  ))}
                  {patch?.guides?.h.map((gy) => (
                    <Line key={`gh${gy}`} p1={{ x: 0, y: gy }} p2={{ x: project.width, y: gy }} color={t.accent} strokeWidth={1.5 / scale} />
                  ))}
                  {frames.filter((f) => f.id === selectedId).map((f) => (
                    <FrameNode key={`sel-${f.id}`} layer="overlay" frame={patch?.id === f.id ? { ...f, ...patch } : f} selected
                      dragging={f.id === dragId} scale={scale} ink={ink} halo="#FFFFFF" emptyFill={t.well} knob={t.accent} />
                  ))}
                  </>)}
                </Group>
              </Canvas>
            </View>
          </GestureDetector>
          {locked && !layers && (
            <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)} pointerEvents="none" style={StyleSheet.absoluteFill}>
              <View style={styles.playPill}><Text style={styles.playPillText}>Tap to keep editing</Text></View>
            </Animated.View>
          )}
          {layers && (
            <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(200)} pointerEvents="none" style={StyleSheet.absoluteFill}>
              <View style={styles.playPill}><Text style={styles.playPillText}>Tap to stop</Text></View>
              <View style={styles.playTrack}><View style={[styles.playFill, { width: `${Math.min(100, (playT / REVEAL_SECONDS) * 100)}%` }]} /></View>
            </Animated.View>
          )}
          {!layers && n > 1 && Array.from({ length: n }, (_, i) => i).filter((i) => (i + 1) * sw > x0 && i * sw < x1).map((i) => (
            <View key={`n${i}`} pointerEvents="none" style={[styles.slideNo, { left: Math.max(6, (i * sw - x0) * scale + 8), backgroundColor: focus === i || focus === null ? 'rgba(20,20,22,0.62)' : 'rgba(20,20,22,0.3)' }]}>
              <Text style={styles.slideNoText}>{i + 1}/{n}</Text>
            </View>
          ))}
          {!layers && project.frames.length === 0 && (
            <Animated.View entering={FadeIn.duration(400)} exiting={FadeOut.duration(200)} style={styles.empty} pointerEvents="none">
              <View style={[styles.emptyIcon, { backgroundColor: t.accent }]}>
                <ImagePlus size={24} color={t.onAccent} strokeWidth={2.2} />
              </View>
              <Text style={[styles.emptyTitle, { color: darkPaper ? '#FFFFFF' : '#141416' }]}>Add your first photo</Text>
              <Text style={[styles.emptyText, { color: darkPaper ? 'rgba(255,255,255,0.6)' : '#8E8E95' }]}>Use Photos in the dock, or ask the assistant.</Text>
            </Animated.View>
          )}
        </Animated.View>
      )}
    </View>
  );
}

/** Every frame at time t of the reveal, in drawing order; frames still to come are kept, hidden, so nothing remounts. */
function playLayers(p: Parameters<typeof revealPlayer>[0], t: number, style: RevealStyle): RevealLayer[] {
  const now = revealPlayer(p, style)(t);
  const seen = new Set(now.filter((l) => !l.cover && !l.part).map((l) => l.frame.id));
  return [...p.frames.filter((f) => !seen.has(f.id)).map((frame) => ({ frame, opacity: 0, reveal: 1 })), ...now];
}

/** One shard of a frame: a rect in the frame's own units, turned with it. */
function localClip(f: Frame, r: { x: number; y: number; width: number; height: number }) {
  return Skia.PathBuilder.Make()
    .addRect(Skia.XYWHRect(r.x, r.y, r.width, r.height))
    .transform(Skia.Matrix().translate(f.x, f.y).rotate((f.rotation * Math.PI) / 180))
    .detach();
}

/** The written part of a text box: a strip from its left edge, turned with the box. */
function writeClip(f: Frame, reveal: number) {
  return Skia.PathBuilder.Make()
    .addRect(Skia.XYWHRect(-f.width / 2, -f.height, f.width * reveal, f.height * 2))
    .transform(Skia.Matrix().translate(f.x, f.y).rotate((f.rotation * Math.PI) / 180))
    .detach();
}

function isDark(hex: string): boolean {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  clip: { flex: 1, overflow: 'hidden', borderRadius: 6 },
  empty: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  emptyTitle: { ...font.bold, fontSize: 18, letterSpacing: -0.3, marginBottom: 4 },
  slideNo: { position: 'absolute', top: 8, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  slideNoText: { ...font.bold, fontSize: 11, color: '#FFFFFF' },
  emptyText: { ...font.medium, fontSize: 14, textAlign: 'center' },
  playPill: { position: 'absolute', top: 10, alignSelf: 'center', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: 'rgba(20,20,22,0.55)' },
  playPillText: { ...font.bold, fontSize: 12, color: '#FFFFFF' },
  playTrack: { position: 'absolute', left: 12, right: 12, bottom: 10, height: 3, borderRadius: 2, backgroundColor: 'rgba(20,20,22,0.14)', overflow: 'hidden' },
  playFill: { height: 3, borderRadius: 2, backgroundColor: 'rgba(20,20,22,0.7)' },
});
