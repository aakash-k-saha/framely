import * as ImagePicker from 'expo-image-picker';
import { ChevronLeft, Redo2, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { ratioLabel, useEditor, type AiService, type Editor, type Photo } from '../core';
import { CanvasView } from './CanvasView';
import { ChatSheet } from './ChatSheet';
import { IconButton } from './components/IconButton';
import { Pill } from './components/Pill';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { ColourCard, Dock, SelectionBar } from './EditorParts';
import { nextSamplePhoto } from './samples';
import { SizePicker } from './SizePicker';
import { font, lift, radius, useTheme } from './theme';

export function EditorScreen({ editor, ai, onBack, insets }: { editor: Editor; ai: AiService; onBack: () => void; insets: { top: number; bottom: number } }) {
  const t = useTheme();
  const project = useEditor(editor, (s) => s.history.present);
  const sel = useEditor(editor, (s) => s.selectedId);
  const canUndo = useEditor(editor, (s) => s.history.past.length > 0);
  const canRedo = useEditor(editor, (s) => s.history.future.length > 0);
  const [chat, setChat] = useState(false);
  const [colour, setColour] = useState(false);
  const [sizeOpen, setSizeOpen] = useState(false);
  const [size, setSize] = useState({ width: project.width, height: project.height });

  const addPhoto = (photo: Photo) => {
    const n = project.frames.length;
    const w = Math.round(Math.min(project.width, project.height) * 0.46);
    const off = (n % 5) * 60 - 120;
    editor.run([{ type: 'add_frame', photo, x: project.width / 2 + off, y: project.height / 2 + off, width: w, height: Math.round(w * 1.25) }]);
    editor.select(editor.project.frames[editor.project.frames.length - 1]?.id ?? null);
  };
  const pickPhoto = async (): Promise<Photo | null> => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    const a = res.assets?.[0];
    return !res.canceled && a ? { uri: a.uri, width: a.width || 800, height: a.height || 1000 } : null;
  };

  return (
    <Animated.View entering={FadeIn.duration(350)} style={[styles.root, { backgroundColor: t.bg, paddingTop: insets.top + 6 }]}>
      <View style={styles.top}>
        <IconButton icon={ChevronLeft} label="Back to designs" onPress={onBack} />
        <View style={styles.titleBox}>
          <Text style={[styles.title, { color: t.ink }]} numberOfLines={1}>{project.name}</Text>
          <PressableScale onPress={() => { setSize({ width: project.width, height: project.height }); setSizeOpen(true); }} accessibilityRole="button" accessibilityLabel="Canvas size"
            style={[styles.sizeChip, { backgroundColor: t.card }]}>
            <Text style={[styles.sizeText, { color: t.inkSoft }]}>{ratioLabel(project.width, project.height)} · {project.width}×{project.height}</Text>
          </PressableScale>
        </View>
        <View style={[styles.undo, { backgroundColor: t.card }, lift(t)]}>
          <PressableScale onPress={editor.undo} disabled={!canUndo} style={styles.undoBtn} accessibilityLabel="Undo"><Undo2 size={19} color={t.ink} strokeWidth={2} /></PressableScale>
          <PressableScale onPress={editor.redo} disabled={!canRedo} style={styles.undoBtn} accessibilityLabel="Redo"><Redo2 size={19} color={t.ink} strokeWidth={2} /></PressableScale>
        </View>
      </View>

      <View style={styles.stage}>
        <CanvasView editor={editor} />
        {sel && !colour && (
          <SelectionBar
            onReplace={async () => { const p = await pickPhoto(); if (p) editor.run([{ type: 'set_photo', id: sel, photo: p }]); }}
            onDuplicate={() => {
              editor.run([{ type: 'duplicate', id: sel }]);
              const i = editor.project.frames.findIndex((f) => f.id === sel);
              editor.select(editor.project.frames[i + 1]?.id ?? sel);
            }}
            onFront={() => editor.run([{ type: 'reorder', id: sel, to: 'front' }])}
            onBack={() => editor.run([{ type: 'reorder', id: sel, to: 'back' }])}
            onDelete={() => editor.run([{ type: 'delete', id: sel }])}
          />
        )}
        {colour && <ColourCard value={project.background} onPick={(c) => editor.run([{ type: 'set_background', color: c }])} />}
      </View>

      <View style={{ paddingBottom: Math.max(insets.bottom, 12) + 4, paddingTop: 4 }}>
        <Dock
          onPhotos={async () => { const p = await pickPhoto(); if (p) addPhoto(p); }}
          onSample={() => addPhoto(nextSamplePhoto())}
          onSize={() => { setColour(false); setSize({ width: project.width, height: project.height }); setSizeOpen(true); }}
          onColour={() => setColour((c) => !c)}
          colourOpen={colour}
          onAsk={() => { setColour(false); setChat(true); }}
        />
      </View>

      <ChatSheet editor={editor} ai={ai} open={chat} onClose={() => setChat(false)} bottomInset={insets.bottom} />
      <Sheet open={sizeOpen} onClose={() => setSizeOpen(false)} bottomInset={insets.bottom}>
        <Text style={[styles.sheetTitle, { color: t.ink }]}>Canvas size</Text>
        <Text style={[styles.sheetSub, { color: t.muted }]}>Photos keep their place as the canvas changes.</Text>
        <SizePicker key={`${sizeOpen}`} value={size} onChange={setSize} />
        <Pill label="Apply size" style={{ marginTop: 18 }} onPress={() => { editor.run([{ type: 'set_size', ...size }]); setSizeOpen(false); }} />
      </Sheet>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 10 },
  titleBox: { flex: 1, alignItems: 'center', gap: 4 },
  title: { ...font.heavy, fontSize: 17, letterSpacing: -0.4 },
  sizeChip: { borderRadius: radius.pill, paddingHorizontal: 12, height: 26, justifyContent: 'center' },
  sizeText: { ...font.semibold, fontSize: 12 },
  undo: { flexDirection: 'row', borderRadius: radius.pill, height: 46, paddingHorizontal: 4, alignItems: 'center' },
  undoBtn: { width: 38, height: 40, alignItems: 'center', justifyContent: 'center' },
  stage: { flex: 1, paddingHorizontal: 16, paddingVertical: 18 },
  sheetTitle: { ...font.heavy, fontSize: 24, letterSpacing: -0.7 },
  sheetSub: { ...font.medium, fontSize: 14, marginTop: 2, marginBottom: 16 },
});
