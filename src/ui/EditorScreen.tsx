import * as ImagePicker from 'expo-image-picker';
import { BringToFront, ChevronDown, Download, ImagePlus, RotateCw, Sparkles, Type, X, ChevronLeft, Copy, Images, Palette, Ratio, Redo2, Replace, SendToBack, Trash2, Undo2, Wand, GalleryHorizontal, Play, Film, Square } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { captionDump, dumpCommands, dumpSpan, formatLabel, MAGIC_MIN, makeItForMe, REVEAL_STYLES, pixelLabel, slideCount, slideShape, startPhotoAnalysis, useEditor, type AiService, type Editor, type Photo, type RevealStyle } from '../core';
import { CanvasView } from './CanvasView';
import { REVEAL_ICONS, setRevealStyle, useRevealStyle } from './revealStyle';
import { ChatSheet } from './ChatSheet';
import { IconButton } from './components/IconButton';
import { Pill } from './components/Pill';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { ColourCard, Dock, ToolGrid, type DockAction } from './EditorParts';
import { UndoToast } from './DesignActions';
import { CarouselSheet } from './CarouselSheet';
import { gatherDump } from './DumpSheet';
import { SlideStrip } from './SlideStrip';
import { ExportSheet } from './ExportSheet';
import { RevealSheet } from './RevealSheet';
import { MagicProgress } from './MagicProgress';
import { shownError } from './aiError';
import { touchActivity } from './activity';
import { saveAnnotation } from '../data/photos';
import { reportError } from '../data/report';
import { ErrorNotice } from './ErrorNotice';
import type { ApiError } from '../data/errors';
import { FillSheet } from './FillSheet';
import { RotateDial } from './RotateDial';
import { TextSheet } from './TextSheet';
import { SizePicker } from './SizePicker';
import { font, lift, radius, type, useTheme, useVariant } from './theme';

export function EditorScreen({ editor, ai, onBack, insets, autoMagic, onAutoMagicDone }: {
  editor: Editor; ai: AiService; onBack: () => void; insets: { top: number; bottom: number };
  /** Run "Make it for me" as soon as the editor opens (the Home one-tap flow). */
  autoMagic?: boolean; onAutoMagicDone?: () => void;
}) {
  const t = useTheme();
  const project = useEditor(editor, (s) => s.history.present);
  const sel = useEditor(editor, (s) => s.selectedId);
  const canUndo = useEditor(editor, (s) => s.history.past.length > 0);
  const canRedo = useEditor(editor, (s) => s.history.future.length > 0);
  const v3 = useVariant() === 'v3';
  const [exportOpen, setExportOpen] = useState(false);
  const [revealOpen, setRevealOpen] = useState(false);
  // Reveal mode: the style row stays up while the reveal plays and after it ends, until Done.
  const [revealMode, setRevealMode] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playKey, setPlayKey] = useState(0);
  const playReveal = (style?: RevealStyle) => {
    if (style) setRevealStyle(style);
    setColour(false); setDial(false); editor.select(null);
    setRevealMode(true); setPlaying(true); setPlayKey((k) => k + 1);
  };
  const exitReveal = () => { setPlaying(false); setRevealMode(false); };
  const revealStyle = useRevealStyle();
  const [chat, setChat] = useState(false);
  const [colour, setColour] = useState(false);
  const [dial, setDial] = useState(false);
  const [textOpen, setTextOpen] = useState(false);
  const [fillId, setFillId] = useState<string | null>(null);
  const selFrame = project.frames.find((f) => f.id === sel);
  useEffect(() => { if (!sel) setDial(false); }, [sel]);
  // Reads each new photo once in the background while the person is idle, so chat can find it by what it
  // shows; the reading is saved with the photo on the server. Failures have no screen here: they are
  // reported, and the AI's own error shows when the person asks the AI for something.
  const [reading, setReading] = useState<string[]>([]);
  useEffect(() => startPhotoAnalysis(editor, ai, {
    save: (photo, info) => saveAnnotation(photo, info, ai.name),
    activity: touchActivity,
    onError: (e) => reportError(e, 'photo-reading'),
    onPending: setReading,
  }), [editor, ai]);
  // "Make it for me": a progress card over the canvas while it works, then a toast with Undo.
  const [magicStep, setMagicStep] = useState<string | null>(null);
  const [magicToast, setMagicToast] = useState<string | null>(null);
  // The AI couldn't run for Make it for me: its error card, over the canvas (PRD 5.10, 8).
  const [aiError, setAiError] = useState<{ error: ApiError; retry: () => void } | null>(null);
  const photoCount = project.frames.filter((f) => f.photo && !f.text).length;
  const runMagic = async () => {
    if (magicStep) return;
    setColour(false); setDial(false); editor.select(null);
    setMagicStep('Getting started');
    setAiError(null);
    let res: Awaited<ReturnType<typeof makeItForMe>>;
    try {
      res = await makeItForMe(editor, ai, { onProgress: setMagicStep });
    } catch (e) {
      setMagicStep(null);
      setAiError({ error: shownError(e), retry: () => void runMagic() });
      return;
    }
    setMagicStep(null);
    setMagicToast(res.ok ? `Arranged ${photoCount} photos${res.plan?.caption ? ' · caption on Export' : ''}` : res.summary);
  };
  // "Make a photo dump from my weekend" in chat: gather the photos, rebuild this design as a dump (one undo step).
  const runDump = async (range: Parameters<typeof dumpSpan>[0]): Promise<string | null> => {
    const res = await gatherDump(range);
    if ('error' in res) return res.error;
    editor.select(null);
    editor.run(dumpCommands(editor.project, res.photos, res.title));
    if (carousel) setSlide('all');
    setChat(false);
    setMagicToast(`Made a dump of ${res.photos.length} photos`);
    const caption = () => void captionDump(editor, ai, res.title).catch((e) => setAiError({ error: shownError(e), retry: () => { setAiError(null); caption(); } }));
    caption();
    return null;
  };
  useEffect(() => {
    if (!autoMagic) return;
    onAutoMagicDone?.();
    void runMagic();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoMagic]);
  useEffect(() => {
    if (!magicToast) return;
    const id = setTimeout(() => setMagicToast(null), 6000);
    return () => clearTimeout(id);
  }, [magicToast]);
  // Carousel: which slide is in view (or the whole strip), and the slides sheet.
  const slides = slideCount(project);
  const carousel = slides > 1;
  const [slide, setSlide] = useState<number | 'all'>(0);
  const [slidesOpen, setSlidesOpen] = useState(false);
  useEffect(() => { if (typeof slide === 'number' && slide >= slides) setSlide(slides - 1); }, [slide, slides]);
  const sw = project.width / slides;
  const here = carousel && typeof slide === 'number' ? slide : null;
  /** Left edge and width of the area new things go: the slide in view, or the whole canvas. */
  const area = here === null ? { x0: 0, w: carousel ? sw : project.width } : { x0: here * sw, w: sw };
  const [sizeOpen, setSizeOpen] = useState(false);
  const [size, setSize] = useState({ width: project.width, height: project.height });

  const addPhoto = (photo: Photo) => {
    // Size the frame to the photo's own shape, then scatter new photos gently so they don't stack.
    const n = project.frames.length;
    const base = Math.min(area.w, project.height) * 0.58;
    const r = photo.width / photo.height || 0.8;
    const width = Math.round(r >= 1 ? base * 1.15 : base * Math.max(r, 0.6) * 1.1);
    const height = Math.round(width / r);
    const spots = [[0.5, 0.45], [0.36, 0.34], [0.64, 0.62], [0.62, 0.3], [0.38, 0.66]];
    const [fx, fy] = spots[n % spots.length];
    const rot = [0, -4, 3, 5, -3][n % 5];
    editor.run([{ type: 'add_frame', photo, x: Math.round(area.x0 + area.w * fx), y: Math.round(project.height * fy), width, height, rotation: rot }]);
    editor.select(editor.project.frames[editor.project.frames.length - 1]?.id ?? null);
  };
  const pickPhoto = async (): Promise<Photo | null> => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    const a = res.assets?.[0];
    return !res.canceled && a ? { uri: a.uri, width: a.width || 800, height: a.height || 1000 } : null;
  };

  const addText = () => {
    setColour(false);
    const dark = isDarkHex(project.background);
    editor.run([{ type: 'add_text', content: 'Your words here', font: 'editorial', ...(carousel ? { x: Math.round(area.x0 + area.w / 2), width: Math.round(area.w * 0.8) } : {}), y: Math.round(project.height * 0.2), color: dark ? '#FFFFFF' : '#111113' }]);
    editor.select(editor.project.frames[editor.project.frames.length - 1]?.id ?? null);
    setTextOpen(true);
  };
  const openSize = () => {
    setColour(false);
    if (carousel) { setSlidesOpen(true); return; }
    setSize({ width: project.width, height: project.height }); setSizeOpen(true);
  };
  const canvasTools: DockAction[] = [
    { label: 'Photos', Icon: Images, on: async () => { const p = await pickPhoto(); if (p) addPhoto(p); } },
    { label: 'Text', Icon: Type, on: addText },
    carousel ? { label: 'Slides', Icon: GalleryHorizontal, on: openSize } : { label: 'Size', Icon: Ratio, on: openSize },
    { label: 'Colour', Icon: Palette, on: () => setColour((c) => !c), active: colour },
  ];
  const isText = !!selFrame?.text;
  const photoTools: DockAction[] = sel ? [
    isText
      ? { label: 'Edit', Icon: Type, on: () => { setDial(false); setTextOpen(true); } }
      : !selFrame?.photo
      ? { label: 'Fill', Icon: ImagePlus, on: () => setFillId(sel) }
      : { label: 'Replace', Icon: Replace, on: async () => { const p = await pickPhoto(); if (p) editor.run([{ type: 'set_photo', id: sel, photo: p }]); } },
    { label: 'Duplicate', Icon: Copy, on: () => {
      editor.run([{ type: 'duplicate', id: sel }]);
      const i = editor.project.frames.findIndex((f) => f.id === sel);
      editor.select(editor.project.frames[i + 1]?.id ?? sel);
    } },
    { label: 'Forward', Icon: BringToFront, on: () => editor.run([{ type: 'reorder', id: sel, to: 'front' }]) },
    { label: 'Back', Icon: SendToBack, on: () => editor.run([{ type: 'reorder', id: sel, to: 'back' }]) },
    { label: 'Delete', Icon: Trash2, on: () => editor.run([{ type: 'delete', id: sel }]), danger: true },
  ] : [];

  return (
    <Animated.View entering={FadeIn.duration(350)} style={[styles.root, { backgroundColor: t.bg, paddingTop: insets.top + 6 }]}>
      <View style={styles.top}>
        <IconButton icon={ChevronLeft} label="Back to designs" onPress={onBack} />
        <PressableScale onPress={openSize} style={styles.titleBox} accessibilityRole="button" accessibilityLabel={carousel ? 'Carousel slides' : 'Canvas size'}>
          <Text style={[styles.title, { color: t.ink }]} numberOfLines={1}>{project.name}</Text>
          <View style={styles.sizeRow}>
            <Text style={[styles.sizeText, { color: t.muted }]}>{formatLabel(project)} · {pixelLabel(project)}</Text>
            <ChevronDown size={13} color={t.muted} strokeWidth={2.4} />
          </View>
        </PressableScale>
        {v3 ? (
          <PressableScale onPress={() => setExportOpen(true)} haptic="medium"
            style={[styles.export, { backgroundColor: t.accent }]} accessibilityRole="button" accessibilityLabel="Export">
            <Download size={16} color={t.onAccent} strokeWidth={2.4} />
            <Text style={[styles.exportText, { color: t.onAccent }]}>Export</Text>
          </PressableScale>
        ) : (
          <View style={[styles.undo, { backgroundColor: t.card }, lift(t)]}>
          <PressableScale onPress={editor.undo} disabled={!canUndo} style={[styles.undoBtn, !canUndo && { opacity: 0.3 }]} accessibilityLabel="Undo"><Undo2 size={19} color={t.ink} strokeWidth={2} /></PressableScale>
          <PressableScale onPress={editor.redo} disabled={!canRedo} style={[styles.undoBtn, !canRedo && { opacity: 0.3 }]} accessibilityLabel="Redo"><Redo2 size={19} color={t.ink} strokeWidth={2} /></PressableScale>
        </View>
        )}
      </View>

      <View style={styles.stage}>
        <CanvasView editor={editor} slide={slide} reading={reading} onSwipe={(d) => setSlide((cur) => (cur === 'all' ? cur : Math.max(0, Math.min(slides - 1, cur + d))))} onEditText={() => { setDial(false); setTextOpen(true); }} onFillFrame={(id) => { setDial(false); setFillId(id); }}
          playing={playing} playKey={playKey} playStyle={revealStyle} onPlayEnd={() => setPlaying(false)}
          locked={revealMode} onLockedTap={() => (playing ? setPlaying(false) : exitReveal())} />
        {v3 && dial && selFrame && <RotateDial editor={editor} frame={selFrame} onDone={() => setDial(false)} />}
        {magicStep && <MagicProgress step={magicStep} />}
        {aiError && (
          <View style={[styles.aiError, { backgroundColor: t.card }, lift(t, 2)]}>
            <ErrorNotice error={aiError.error} compact onRetry={aiError.retry} />
            <Text onPress={() => setAiError(null)} accessibilityRole="button" style={[styles.aiErrorClose, { color: t.ink }]}>Close</Text>
          </View>
        )}
        {colour && !sel && <ColourCard value={project.background} onPick={(c) => editor.run([{ type: 'set_background', color: c }])} />}
      </View>

      {carousel && <SlideStrip count={slides} value={slide} onChange={setSlide} />}

      {v3 ? (
        <ToolGrid bottomInset={insets.bottom} rows={sel ? [
          [
            photoTools[0],
            { label: 'Rotate', Icon: RotateCw, on: () => { setColour(false); setDial((d) => !d); }, active: dial },
            photoTools[1],
            { label: 'Forward', Icon: BringToFront, on: () => editor.run([{ type: 'reorder', id: sel, to: 'forward' }]) },
            { label: 'Ask AI', Icon: Sparkles, on: () => { setDial(false); setChat(true); }, accent: true },
          ],
          [
            { label: 'Undo', Icon: Undo2, on: editor.undo, disabled: !canUndo },
            { label: 'Redo', Icon: Redo2, on: editor.redo, disabled: !canRedo },
            { label: 'Backward', Icon: SendToBack, on: () => editor.run([{ type: 'reorder', id: sel, to: 'backward' }]) },
            { label: 'Deselect', Icon: X, on: () => { setDial(false); editor.select(null); } },
            photoTools[4],
          ],
        ] : [
          revealMode
            // While in reveal mode the top row picks the style; a pick (re)plays it in that style.
            ? REVEAL_STYLES.map((r) => ({ label: r.name, Icon: REVEAL_ICONS[r.id], on: () => playReveal(r.id), active: r.id === revealStyle }))
            : [...canvasTools, { label: 'Ask AI', Icon: Sparkles, on: () => { setColour(false); setChat(true); }, accent: true }],
          revealMode ? [
            { label: 'Done', Icon: X, on: exitReveal },
            { label: 'Save video', Icon: Film, on: () => { setPlaying(false); setRevealOpen(true); } },
            playing
              ? { label: 'Stop', Icon: Square, on: () => setPlaying(false), active: true }
              : { label: 'Replay', Icon: Play, on: () => playReveal() },
          ] : [
            { label: 'Undo', Icon: Undo2, on: editor.undo, disabled: !canUndo },
            { label: 'Redo', Icon: Redo2, on: editor.redo, disabled: !canRedo },
            { label: 'Make it', Icon: Wand, on: runMagic, disabled: photoCount < MAGIC_MIN || !!magicStep, active: !!magicStep },
            { label: 'Play', Icon: Play, on: () => playReveal(), disabled: carousel || project.frames.length === 0 },
          ],
        ]} />
      ) : (
      <View style={{ paddingBottom: Math.max(insets.bottom, 12) + 2, paddingTop: 2 }}>
        <Dock mode={sel ? 'photo' : 'canvas'} actions={sel ? photoTools : canvasTools} onAsk={() => { setColour(false); setChat(true); }} />
      </View>
      )}

      <TextSheet editor={editor} frame={selFrame} open={textOpen && !!selFrame?.text} onClose={() => setTextOpen(false)} bottomInset={insets.bottom} />
      <FillSheet open={!!fillId} onClose={() => setFillId(null)} bottomInset={insets.bottom}
        onLibrary={async () => { const id = fillId; const p = await pickPhoto(); if (p && id) editor.run([{ type: 'set_photo', id, photo: p }]); setFillId(null); }} />
      <UndoToast text={magicToast} bottom={Math.max(insets.bottom, 12) + 150 + (carousel ? 44 : 0)} undoLabel="Undo Make it for me"
        onUndo={() => { editor.undo(); setMagicToast(null); }} />
      <RevealSheet project={project} open={revealOpen} onClose={() => setRevealOpen(false)} bottomInset={insets.bottom} />
      <ExportSheet onReveal={() => { setExportOpen(false); setRevealOpen(true); }} project={project} open={exportOpen} onClose={() => setExportOpen(false)} bottomInset={insets.bottom} />
      <ChatSheet onAction={(a) => runDump(a.range)} editor={editor} ai={ai} open={chat} onClose={() => setChat(false)} bottomInset={insets.bottom} />
      <CarouselSheet open={slidesOpen} onClose={() => setSlidesOpen(false)} bottomInset={insets.bottom} action="Apply"
        initial={{ slides, shape: slideShape(project) }}
        onApply={(n, shape) => { editor.run([{ type: 'set_slides', count: n, height: shape === 'square' ? 1080 : 1350 }]); setSlidesOpen(false); }} />
      <Sheet open={sizeOpen} onClose={() => setSizeOpen(false)} bottomInset={insets.bottom}>
        <Text style={[type.title, { color: t.ink }]}>Canvas size</Text>
        <Text style={[styles.sheetSub, { color: t.muted }]}>Photos keep their place as the canvas changes.</Text>
        <SizePicker key={`${sizeOpen}`} value={size} onChange={setSize} />
        <Pill label="Apply size" style={{ marginTop: 18 }} onPress={() => { editor.run([{ type: 'set_size', ...size }]); setSizeOpen(false); }} />
      </Sheet>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  aiError: { position: 'absolute', left: 16, right: 16, bottom: 16, borderRadius: 20, padding: 16 },
  aiErrorClose: { ...font.bold, fontSize: 14, alignSelf: 'flex-end' },
  root: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 10 },
  titleBox: { flex: 1, alignItems: 'center' },
  title: { ...font.heavy, fontSize: 17, letterSpacing: -0.4 },
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 },
  sizeText: { ...font.semibold, fontSize: 12 },
  export: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 44, borderRadius: radius.pill, paddingHorizontal: 16 },
  exportText: { ...font.bold, fontSize: 14 },
  undo: { flexDirection: 'row', borderRadius: radius.pill, height: 46, paddingHorizontal: 4, alignItems: 'center' },
  undoBtn: { width: 38, height: 40, alignItems: 'center', justifyContent: 'center' },
  stage: { flex: 1, paddingHorizontal: 12, paddingTop: 14, paddingBottom: 10 },
  sheetSub: { ...font.medium, fontSize: 14, marginTop: 4, marginBottom: 18 },
});

function isDarkHex(hex: string): boolean {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 128;
}
