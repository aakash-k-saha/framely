import * as Clipboard from 'expo-clipboard';
import { Check, ChevronRight, Copy, Download, Film, Link2, Share } from 'lucide-react-native';
import { openLayoutUrl } from './incoming';
import { shareLayoutLink } from './persist/shareLink';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { layoutLink, ratioLabel, slideCount, slideWidth, type Project } from '../core';
import { Pill } from './components/Pill';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { DesignThumb } from './DesignThumb';
import { LABEL_TEXT, renderSlides, type ExportFormat } from './persist/render';

/** The label switch remembers its last setting while the app is open; it starts off. */
let labelOn = false;
import { SAVE_LABEL, saveImage, saveImages, saveManyLabel } from './persist/save';
import { SHARE_LABEL, shareImage } from './persist/share';
import { font, lift, radius, springs, type, useTheme } from './theme';

type Stage = { k: 'idle' } | { k: 'busy' } | { k: 'done'; msg: string } | { k: 'error'; msg: string };

const FORMATS: { id: ExportFormat; name: string; note: string }[] = [
  { id: 'jpg', name: 'JPG', note: 'Smaller file, best for posting' },
  { id: 'png', name: 'PNG', note: 'No compression, larger file' },
];

/** Export: a preview of the design, the format, then one button that renders it full size and saves it. */
export function ExportSheet({ project, open, onClose, bottomInset, onReveal }: { project: Project; open: boolean; onClose: () => void; bottomInset: number; onReveal?: () => void }) {
  const t = useTheme();
  const [format, setFormat] = useState<ExportFormat>('jpg');
  const [stage, setStage] = useState<Stage>({ k: 'idle' });
  const [label, setLabelState] = useState(labelOn);
  const [linkCopied, setLinkCopied] = useState(false);
  useEffect(() => { if (open) setLinkCopied(false); }, [open]);
  const shareLayout = async () => setLinkCopied((await shareLayoutLink(project)) === 'copied');
  const setLabel = (v: boolean) => { labelOn = v; setLabelState(v); setStage({ k: 'idle' }); };
  useEffect(() => { if (open) setStage({ k: 'idle' }); }, [open]);

  const n = slideCount(project);
  const carousel = n > 1;
  const run = async (how: 'save' | 'share') => {
    setStage({ k: 'busy' });
    try {
      const slides = await renderSlides(project, format, { label });
      if (carousel) {
        setStage({ k: 'done', msg: await saveImages(slides, format, project.name) });
        return;
      }
      const data = slides[0];
      if (how === 'share') {
        const shared = await shareImage(data, format, project.name);
        setStage(shared ? { k: 'done', msg: 'Shared' } : { k: 'idle' });
        return;
      }
      const msg = await saveImage(data, format, project.name);
      setStage({ k: 'done', msg });
    } catch (e) {
      setStage({ k: 'error', msg: e instanceof Error ? e.message : 'Something went wrong while exporting.' });
    }
  };

  return (
    <Sheet open={open} onClose={onClose} bottomInset={bottomInset}>
      <Text style={[type.title, { color: t.ink }]}>Export</Text>
      <Text style={[styles.sub, { color: t.muted }]}>
        {carousel
          ? `${n} slides · ${Math.round(slideWidth(project))} × ${project.height} px each · made on this phone`
          : `${project.width} × ${project.height} px · ${ratioLabel(project.width, project.height)} · made on this phone`}
      </Text>

      <View style={[styles.preview, { backgroundColor: t.well }]}>
        <View style={[styles.thumb, lift(t, 2)]}>
          {open && <DesignThumb project={project} maxW={carousel ? 310 : 200} maxH={166} />}
          {label && <View style={styles.mark} pointerEvents="none"><Text style={styles.markText}>{LABEL_TEXT}</Text></View>}
        </View>
        {stage.k === 'done' && (
          <Animated.View entering={ZoomIn.springify().damping(springs.bouncy.damping)} style={[styles.tick, { backgroundColor: t.accent }]}>
            <Check size={26} color={t.onAccent} strokeWidth={3} />
          </Animated.View>
        )}
      </View>

      <View style={styles.formats}>
        {FORMATS.map((f) => {
          const on = f.id === format;
          return (
            <PressableScale accessibilityState={{ selected: on }} key={f.id} onPress={() => { setFormat(f.id); setStage({ k: 'idle' }); }} pressedScale={0.96} accessibilityRole="button" accessibilityLabel={`${f.name} format`}
              style={[styles.format, { backgroundColor: on ? t.primary : t.well }]}>
              <Text style={[styles.fName, { color: on ? t.onPrimary : t.ink }]}>{f.name}</Text>
              <Text style={[styles.fNote, { color: on ? t.onPrimary : t.muted, opacity: on ? 0.65 : 1 }]}>{f.note}</Text>
            </PressableScale>
          );
        })}
      </View>

      {onReveal && !carousel && (
        <PressableScale onPress={onReveal} pressedScale={0.97} accessibilityRole="button" accessibilityLabel="Export as reveal video"
          style={[styles.labelRow, { backgroundColor: t.well }]}>
          <View style={[styles.film, { backgroundColor: t.accent }]}><Film size={17} color={t.onAccent} strokeWidth={2.4} /></View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.labelTitle, { color: t.ink }]}>Export as reveal video</Text>
            <Text style={[styles.labelNote, { color: t.muted }]}>6 seconds: the photo, then your design builds in</Text>
          </View>
          <ChevronRight size={18} color={t.muted} strokeWidth={2.4} />
        </PressableScale>
      )}

      <View style={[styles.labelRow, { backgroundColor: t.well }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.labelTitle, { color: t.ink }]}>{LABEL_TEXT}</Text>
          <Text style={[styles.labelNote, { color: t.muted }]}>A small label in the corner{carousel ? ' of the last slide' : ''}. Optional.</Text>
        </View>
        <Switch value={label} onValueChange={setLabel} trackColor={{ true: t.accent, false: t.line }} thumbColor="#FFFFFF" ios_backgroundColor={t.line} {...({ activeThumbColor: "#FFFFFF" } as object)}
          accessibilityLabel={`${LABEL_TEXT} label`} />
      </View>

      {project.post?.caption ? <PostCard caption={project.post.caption} hashtags={project.post.hashtags} /> : null}

      {stage.k === 'error' && <Text style={[styles.err, { color: t.danger }]}>{stage.msg}</Text>}
      {stage.k === 'done' ? (
        <Pill label={`${stage.msg} · Done`} icon={Check} variant="accent" style={{ marginTop: 18 }} onPress={onClose} />
      ) : stage.k === 'busy' ? (
        <View style={[styles.busy, { backgroundColor: t.accent }]}>
          <ActivityIndicator color={t.onAccent} />
          <Text style={[styles.busyText, { color: t.onAccent }]}>{carousel ? `Cutting ${n} slides…` : 'Preparing full-size image…'}</Text>
        </View>
      ) : carousel ? (
        <>
          <Pill label={saveManyLabel(n)} icon={Download} variant="accent" style={{ marginTop: 18 }} onPress={() => run('save')} />
          <Text style={[styles.hint, { color: t.muted }]}>On Instagram, start a new post, tap Select, and pick slides 1 to {n} in order.</Text>
        </>
      ) : (
        <View style={styles.actions}>
          <Pill label={SAVE_LABEL} icon={Download} variant="accent" style={{ flex: 1 }} onPress={() => run('save')} />
          <PressableScale onPress={() => run('share')} pressedScale={0.94} haptic="medium" accessibilityRole="button" accessibilityLabel={SHARE_LABEL}
            style={[styles.share, { backgroundColor: t.primary }]}>
            <Share size={22} color={t.onPrimary} strokeWidth={2.2} />
          </PressableScale>
        </View>
      )}
      {!project.sample && (
        <View style={styles.linkRow}>
          <PressableScale onPress={shareLayout} pressedScale={0.96} accessibilityRole="button" accessibilityLabel="Share layout as a link" style={styles.linkBtn}>
            <Link2 size={15} color={t.muted} strokeWidth={2.4} />
            <Text style={[styles.linkText, { color: t.muted }]}>{linkCopied ? 'Layout link copied' : 'Share layout as a link'}</Text>
          </PressableScale>
          {linkCopied && (
            <PressableScale onPress={() => { onClose(); openLayoutUrl(layoutLink(project)); }} accessibilityRole="button" accessibilityLabel="Open the link as a friend would" style={styles.linkBtn}>
              <Text style={[styles.linkText, { color: t.accent }]}>Open it</Text>
            </PressableScale>
          )}
        </View>
      )}
    </Sheet>
  );
}

/** The caption and hashtags "Make it for me" wrote, with one tap to copy them for Instagram. */
function PostCard({ caption, hashtags }: { caption: string; hashtags: string[] }) {
  const t = useTheme();
  const [copied, setCopied] = useState(false);
  const tags = hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' ');
  const text = tags ? `${caption}\n\n${tags}` : caption;
  const copy = async () => {
    try { await Clipboard.setStringAsync(text); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard unavailable */ }
  };
  return (
    <View style={[styles.post, { backgroundColor: t.well }]}>
      <View style={{ flex: 1 }}>
        <Text style={[styles.postLabel, { color: t.muted }]}>CAPTION</Text>
        <Text style={[styles.postText, { color: t.ink }]} numberOfLines={3}>{caption}</Text>
        {tags ? <Text style={[styles.postTags, { color: t.accent }]} numberOfLines={2}>{tags}</Text> : null}
      </View>
      <PressableScale onPress={copy} pressedScale={0.94} accessibilityRole="button" accessibilityLabel={copied ? 'Caption copied' : 'Copy caption'}
        style={[styles.copy, { backgroundColor: copied ? t.accent : t.card }]}>
        {copied ? <Check size={17} color={t.onAccent} strokeWidth={2.6} /> : <Copy size={17} color={t.ink} strokeWidth={2.2} />}
        <Text style={[styles.copyText, { color: copied ? t.onAccent : t.ink }]}>{copied ? 'Copied' : 'Copy'}</Text>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  linkRow: { flexDirection: 'row', justifyContent: 'center', gap: 14, marginTop: 6 },
  linkBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 },
  linkText: { ...font.bold, fontSize: 13 },
  film: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, paddingVertical: 10, paddingHorizontal: 14, marginTop: 10 },
  labelTitle: { ...font.bold, fontSize: 14 },
  labelNote: { ...font.medium, fontSize: 12, marginTop: 1 },
  mark: { position: 'absolute', right: 6, bottom: 6, backgroundColor: 'rgba(18,18,20,0.45)', borderRadius: 8, paddingHorizontal: 5, paddingVertical: 1 },
  markText: { ...font.semibold, fontSize: 6, color: '#FFFFFF' },
  post: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: 20, padding: 14, marginTop: 14 },
  postLabel: { ...font.bold, fontSize: 11, letterSpacing: 1.1 },
  postText: { ...font.semibold, fontSize: 14, lineHeight: 19, marginTop: 3 },
  postTags: { ...font.semibold, fontSize: 13, marginTop: 4 },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, borderRadius: 19, paddingHorizontal: 13 },
  copyText: { ...font.bold, fontSize: 13 },
  sub: { ...font.medium, fontSize: 14, marginTop: 4, marginBottom: 16 },
  preview: { height: 190, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  thumb: { borderRadius: 6, overflow: 'hidden' },
  tick: { position: 'absolute', width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  formats: { flexDirection: 'row', gap: 10, marginTop: 14 },
  format: { flex: 1, borderRadius: 20, padding: 14 },
  fName: { ...font.heavy, fontSize: 18, letterSpacing: -0.4 },
  fNote: { ...font.medium, fontSize: 12, marginTop: 2 },
  err: { ...font.semibold, fontSize: 13, marginTop: 12 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 18 },
  share: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center' },
  busy: { marginTop: 18, height: 58, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  hint: { ...font.medium, fontSize: 13, lineHeight: 18, marginTop: 10, textAlign: 'center' },
  busyText: { ...font.bold, fontSize: 15 },
});
