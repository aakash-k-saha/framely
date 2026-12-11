// Only the five weights we use are imported, so the others aren't bundled.
import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_500Medium } from '@expo-google-fonts/plus-jakarta-sans/500Medium';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import { useFonts } from '@expo-google-fonts/plus-jakarta-sans/useFonts';
import { BlurView } from 'expo-blur';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeIn } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createAiService } from './src/ai';
import { createEditor, FORMAT_IDS, FORMATS, useEditor, type FormatId, type Photo } from './src/core';
import { BackgroundPicker } from './src/ui/BackgroundPicker';
import { CanvasView } from './src/ui/CanvasView';
import { ChatSheet } from './src/ui/ChatSheet';
import { Segmented } from './src/ui/components/Segmented';
import { Dock } from './src/ui/Dock';
import { useInsets } from './src/ui/insets';
import { nextSamplePhoto } from './src/ui/samples';
import { SelectionBar } from './src/ui/SelectionBar';
import { colors } from './src/ui/theme';
import { TopBar } from './src/ui/TopBar';

export default function App() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });
  return (
    <SafeAreaProvider>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Backdrop />
        {fontsLoaded && <Editor />}
      </GestureHandlerRootView>
    </SafeAreaProvider>
  );
}

/** Soft gradient with two blurred colour glows behind everything. */
function Backdrop() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={[colors.bgTop, colors.bgMid, colors.bgBottom]} style={StyleSheet.absoluteFill} />
      <View style={[styles.glow, { top: -80, left: -90, backgroundColor: '#CDBEFF' }]} />
      <View style={[styles.glow, { bottom: 120, right: -110, backgroundColor: '#FFD1C2' }]} />
      <View style={[styles.glow, { bottom: -120, left: -60, width: 260, height: 260, backgroundColor: '#C3EEE2' }]} />
      <BlurView intensity={90} tint="light" style={StyleSheet.absoluteFill} />
    </View>
  );
}

const FORMAT_OPTIONS = FORMAT_IDS.map((id) => ({ id, label: FORMATS[id].label }));

function Editor() {
  const insets = useInsets();
  const editor = useMemo(() => createEditor(), []);
  const ai = useMemo(() => createAiService(), []);
  const project = useEditor(editor, (st) => st.history.present);
  const selectedId = useEditor(editor, (st) => st.selectedId);
  const canUndo = useEditor(editor, (st) => st.history.past.length > 0);
  const canRedo = useEditor(editor, (st) => st.history.future.length > 0);
  const [chatOpen, setChatOpen] = useState(false);
  const [bgOpen, setBgOpen] = useState(false);

  const addPhoto = (photo: Photo) => {
    const n = project.frames.length;
    const fmt = FORMATS[project.format];
    // Cascade new frames so they don't land exactly on top of each other.
    const off = (n % 5) * 70 - 140;
    editor.run([{ type: 'add_frame', photo, x: fmt.width / 2 + off, y: fmt.height / 2 + off * 0.8, width: 480, height: 600 }]);
    const last = editor.project.frames[editor.project.frames.length - 1];
    editor.select(last?.id ?? null);
  };

  const pickPhoto = async (): Promise<Photo | null> => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    const a = res.assets?.[0];
    return !res.canceled && a ? { uri: a.uri, width: a.width || 800, height: a.height || 1000 } : null;
  };

  const sel = selectedId;
  return (
    <Animated.View entering={FadeIn.duration(500)} style={[styles.root, { paddingTop: insets.top + 6 }]}>
      <StatusBar style="dark" />
      <TopBar canUndo={canUndo} canRedo={canRedo} onUndo={editor.undo} onRedo={editor.redo} count={project.frames.length} />
      <View style={styles.formats}>
        <Segmented<FormatId> options={FORMAT_OPTIONS} value={project.format} onChange={(id) => editor.run([{ type: 'set_format', format: id }])} />
      </View>

      <View style={styles.stage}>
        <CanvasView editor={editor} />
        {sel && !bgOpen && (
          <SelectionBar
            onReplace={async () => {
              const p = await pickPhoto();
              if (p) editor.run([{ type: 'set_photo', id: sel, photo: p }]);
            }}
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
        {bgOpen && (
          <BackgroundPicker
            value={project.background}
            onPick={(c) => {
              editor.run([{ type: 'set_background', color: c }]);
            }}
          />
        )}
      </View>

      <View style={{ paddingBottom: Math.max(insets.bottom, 10) }}>
        <Dock
          onPhotos={async () => {
            const p = await pickPhoto();
            if (p) addPhoto(p);
          }}
          onSample={() => addPhoto(nextSamplePhoto())}
          onBackground={() => setBgOpen((o) => !o)}
          backgroundOpen={bgOpen}
          onAsk={() => {
            setBgOpen(false);
            setChatOpen(true);
          }}
        />
      </View>

      <ChatSheet editor={editor} ai={ai} open={chatOpen} onClose={() => setChatOpen(false)} bottomInset={insets.bottom} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  formats: { paddingHorizontal: 18, paddingTop: 12 },
  stage: { flex: 1, paddingHorizontal: 18, paddingVertical: 16 },
  glow: { position: 'absolute', width: 320, height: 320, borderRadius: 160, opacity: 0.75 },
});
