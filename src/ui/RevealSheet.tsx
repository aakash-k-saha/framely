import { Canvas, Image as SkiaImage, type SkImage } from '@shopify/react-native-skia';
import { Check, Download, Film, Share } from './icons';
import { useEffect, useRef, useState } from 'react';
import { useResetOn } from './useResetOn';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { REVEAL_SECONDS, REVEAL_STYLES, type Project } from '../core';
import { REVEAL_ICONS, setRevealStyle, useRevealStyle } from './revealStyle';
import { Pill } from './components/Pill';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { prepareReveal } from './persist/render';
import { makeRevealVideo, saveVideo, shareVideo, VIDEO_SAVE_LABEL } from './persist/video';
import { font, lift, radius, type, useTheme } from './theme';

type Stage = { k: 'idle' } | { k: 'busy'; p: number } | { k: 'done'; msg: string } | { k: 'error'; msg: string };
const PREVIEW_H = 214;

/** "Export as reveal video": a looping preview, then one tap makes the MP4 on the phone. */
export function RevealSheet({ project, open, onClose, bottomInset }: { project: Project; open: boolean; onClose: () => void; bottomInset: number }) {
  const t = useTheme();
  const [stage, setStage] = useState<Stage>({ k: 'idle' });
  const [frame, setFrame] = useState<SkImage | null>(null);
  const cancelled = useRef(false);
  const style = useRevealStyle();
  const ph = PREVIEW_H;
  const pw = (project.width / project.height) * ph;

  // Live preview: the same timeline drawn small, looping with a short pause on the finished design.
  useResetOn(open, () => setStage({ k: 'idle' }));
  useEffect(() => {
    if (!open) return;
    cancelled.current = false;
    let live = true;
    let timer: ReturnType<typeof setInterval> | null = null;
    void prepareReveal(project, Math.min(1, (pw * 2) / project.width), style).then((r) => {
      if (!live) return;
      const start = Date.now();
      const loop = (REVEAL_SECONDS + 1) * 1000;
      timer = setInterval(() => setFrame(r.image(Math.min(REVEAL_SECONDS, ((Date.now() - start) % loop) / 1000))), 1000 / 20);
    });
    return () => { live = false; cancelled.current = true; if (timer) clearInterval(timer); };
  }, [open, project, pw, style]);

  const make = async (how: 'save' | 'share') => {
    setStage({ k: 'busy', p: 0 });
    try {
      const uri = await makeRevealVideo(project, (p) => setStage({ k: 'busy', p }), () => cancelled.current, style);
      if (how === 'share') { await shareVideo(uri, project.name); setStage({ k: 'done', msg: 'Shared' }); return; }
      setStage({ k: 'done', msg: await saveVideo(uri, project.name) });
    } catch (e) {
      if (!cancelled.current) setStage({ k: 'error', msg: e instanceof Error ? e.message : 'Could not make the video.' });
    }
  };

  return (
    <Sheet open={open} onClose={onClose} bottomInset={bottomInset}>
      <Text style={[type.title, { color: t.ink }]}>Reveal video</Text>
      <Text style={[styles.sub, { color: t.muted }]}>
        {REVEAL_SECONDS} seconds, MP4, made on this phone. No music, so you can add a trending sound on Instagram.
      </Text>
      <View style={styles.styles} accessibilityRole="radiogroup" accessibilityLabel="Reveal style">
        {REVEAL_STYLES.map((r) => {
          const on = r.id === style;
          const Icon = REVEAL_ICONS[r.id];
          return (
            <PressableScale key={r.id} onPress={() => setRevealStyle(r.id)} disabled={stage.k === 'busy'} style={styles.styleItem}
              accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${r.name} reveal`}>
              <View style={[styles.styleChip, { backgroundColor: on ? t.primary : t.well }]}>
                <Icon size={20} color={on ? t.onPrimary : t.ink} strokeWidth={1.9} />
              </View>
              <Text style={[styles.styleName, { color: on ? t.ink : t.muted }]}>{r.name}</Text>
            </PressableScale>
          );
        })}
      </View>
      <Text style={[styles.blurb, { color: t.muted }]} numberOfLines={1}>{REVEAL_STYLES.find((r) => r.id === style)?.blurb}</Text>
      <View style={[styles.preview, { backgroundColor: t.well }]}>
        <View style={[{ width: pw, height: ph, borderRadius: 6, overflow: 'hidden', backgroundColor: project.background }, lift(t, 2)]}>
          {frame && (
            <Canvas style={{ width: pw, height: ph }} pointerEvents="none">
              <SkiaImage image={frame} x={0} y={0} width={pw} height={ph} fit="fill" />
            </Canvas>
          )}
        </View>
        <View style={[styles.badge, { backgroundColor: 'rgba(18,18,20,0.6)' }]}>
          <Film size={12} color="#FFFFFF" strokeWidth={2.4} />
          <Text style={styles.badgeText}>Preview</Text>
        </View>
      </View>
      {stage.k === 'error' && <Text style={[styles.err, { color: t.danger }]}>{stage.msg}</Text>}
      {stage.k === 'busy' ? (
        <View style={[styles.busy, { backgroundColor: t.well }]}>
          <View style={[styles.bar, { width: `${Math.round(stage.p * 100)}%`, backgroundColor: t.accent }]} />
          <Text style={[styles.busyText, { color: t.ink }]}>Making video… {Math.round(stage.p * 100)}%</Text>
        </View>
      ) : stage.k === 'done' ? (
        <Pill label={`${stage.msg} · Done`} icon={Check} variant="accent" style={{ marginTop: 18 }} onPress={onClose} />
      ) : (
        <View style={styles.actions}>
          <Pill label={VIDEO_SAVE_LABEL} icon={Download} variant="accent" style={{ flex: 1 }} onPress={() => make('save')} />
          {Platform.OS !== 'web' && (
            <PressableScale onPress={() => make('share')} pressedScale={0.94} haptic="medium" accessibilityRole="button" accessibilityLabel="Share video"
              style={[styles.share, { backgroundColor: t.primary }]}>
              <Share size={22} color={t.onPrimary} strokeWidth={2.2} />
            </PressableScale>
          )}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sub: { ...font.medium, fontSize: 14, lineHeight: 20, marginTop: 4, marginBottom: 12 },
  styles: { flexDirection: 'row', justifyContent: 'space-between' },
  styleItem: { flex: 1, alignItems: 'center' },
  styleChip: { width: 48, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  styleName: { ...font.semibold, fontSize: 11, marginTop: 4 },
  blurb: { ...font.medium, fontSize: 12.5, textAlign: 'center', marginTop: 8, marginBottom: 12 },
  preview: { height: PREVIEW_H + 40, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 12, right: 12, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { ...font.bold, fontSize: 11, color: '#FFFFFF' },
  err: { ...font.semibold, fontSize: 13, marginTop: 12 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  share: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  busy: { marginTop: 18, height: 58, borderRadius: radius.pill, justifyContent: 'center', overflow: 'hidden' },
  bar: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  busyText: { ...font.bold, fontSize: 15, textAlign: 'center' },
});
