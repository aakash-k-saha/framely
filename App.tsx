import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createAiService } from './src/ai';
import { createEditor, FORMAT_IDS, FORMATS, useEditor, type Photo } from './src/core';
import { CanvasView } from './src/ui/CanvasView';
import { Chat } from './src/ui/Chat';
import { useInsets } from './src/ui/insets';
import { nextSamplePhoto } from './src/ui/samples';

function Btn({ label, onPress, disabled, active }: { label: string; onPress: () => void; disabled?: boolean; active?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[s.btn, active && s.btnActive, disabled && s.btnDisabled]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text style={[s.btnText, active && s.btnTextActive]}>{label}</Text>
    </Pressable>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Editor />
    </SafeAreaProvider>
  );
}

function Editor() {
  const insets = useInsets();
  const editor = useMemo(() => createEditor(), []);
  const ai = useMemo(() => createAiService(), []);
  const project = useEditor(editor, (st) => st.history.present);
  const selectedId = useEditor(editor, (st) => st.selectedId);
  const canUndo = useEditor(editor, (st) => st.history.past.length > 0);
  const canRedo = useEditor(editor, (st) => st.history.future.length > 0);

  const addPhoto = (photo: Photo) => {
    const n = project.frames.length;
    const fmt = FORMATS[project.format];
    // Cascade new frames so they don't land exactly on top of each other.
    const off = (n % 5) * 60 - 120;
    editor.run([{ type: 'add_frame', photo, x: fmt.width / 2 + off, y: fmt.height / 2 + off, width: 480, height: 600 }]);
    const last = editor.project.frames[editor.project.frames.length - 1];
    editor.select(last?.id ?? null);
  };

  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    const a = res.assets?.[0];
    if (!res.canceled && a) addPhoto({ uri: a.uri, width: a.width || 800, height: a.height || 1000 });
  };

  return (
    <GestureHandlerRootView style={[s.root, { paddingTop: insets.top + 8 }]}>
      <StatusBar style="dark" />
      <View style={s.header}>
        <Text style={s.title}>Framely</Text>
        <View style={s.row}>
          <Btn label="Undo" onPress={editor.undo} disabled={!canUndo} />
          <Btn label="Redo" onPress={editor.redo} disabled={!canRedo} />
        </View>
      </View>
      <View style={[s.row, s.formats]}>
        {FORMAT_IDS.map((id) => (
          <Btn key={id} label={FORMATS[id].label} active={project.format === id} onPress={() => editor.run([{ type: 'set_format', format: id }])} />
        ))}
      </View>
      <View style={s.stage}>
        <CanvasView editor={editor} />
      </View>
      <View style={[s.row, s.tools]}>
        <Btn label="Add photo" onPress={pick} />
        <Btn label="Sample photo" onPress={() => addPhoto(nextSamplePhoto())} />
        <Btn label="Delete" disabled={!selectedId} onPress={() => selectedId && editor.run([{ type: 'delete', id: selectedId }])} />
      </View>
      <Chat editor={editor} ai={ai} bottomInset={insets.bottom} />
    </GestureHandlerRootView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f6f4fb' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 8 },
  title: { fontSize: 24, fontWeight: '800', color: '#1d1833', letterSpacing: -0.5 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  formats: { paddingHorizontal: 16, paddingBottom: 8 },
  stage: { flex: 1, padding: 12 },
  tools: { paddingHorizontal: 12, paddingVertical: 8, justifyContent: 'center' },
  btn: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2ddf2', alignItems: 'center', justifyContent: 'center' },
  btnActive: { backgroundColor: '#1d1833', borderColor: '#1d1833' },
  btnDisabled: { opacity: 0.4 },
  btnText: { fontSize: 14, fontWeight: '600', color: '#1d1833' },
  btnTextActive: { color: '#ffffff' },
});
