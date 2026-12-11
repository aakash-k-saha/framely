import { Manrope_300Light } from '@expo-google-fonts/manrope/300Light';
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { useFonts } from '@expo-google-fonts/manrope/useFonts';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { createAiService } from './src/ai';
import { createEditor, newProject, type Editor, type Project } from './src/core';
import { sampleDesigns } from './src/ui/designs';
import { EditorScreen } from './src/ui/EditorScreen';
import { HomeScreen } from './src/ui/HomeScreen';
import { useInsets } from './src/ui/insets';
import { ThemeContext, THEMES, type ThemeMode } from './src/ui/theme';

export default function App() {
  const [fontsLoaded] = useFonts({ Manrope_300Light, Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold });
  const [mode, setMode] = useState<ThemeMode>('light');
  const theme = useMemo(() => ({ t: THEMES[mode], toggle: () => setMode((m) => (m === 'light' ? 'dark' : 'light')) }), [mode]);
  return (
    <SafeAreaProvider>
      <ThemeContext.Provider value={theme}>
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: theme.t.bg }}>
          <StatusBar style={mode === 'light' ? 'dark' : 'light'} />
          {fontsLoaded && <Screens />}
        </GestureHandlerRootView>
      </ThemeContext.Provider>
    </SafeAreaProvider>
  );
}

function Screens() {
  const insets = useInsets();
  const ai = useMemo(() => createAiService(), []);
  const [designs, setDesigns] = useState<Project[]>(() => sampleDesigns());
  const [editor, setEditor] = useState<Editor | null>(null);

  const open = (p: Project) => setEditor(createEditor(p));
  const back = () => {
    if (!editor) return;
    // Save the edited design back to the list, most recent first.
    const p = editor.project;
    setDesigns((ds) => [p, ...ds.filter((d) => d.id !== p.id)]);
    setEditor(null);
  };

  return (
    <View style={{ flex: 1 }}>
      {editor ? (
        <EditorScreen editor={editor} ai={ai} onBack={back} insets={insets} />
      ) : (
        <HomeScreen
          designs={designs}
          insets={insets}
          onOpen={(id) => { const d = designs.find((x) => x.id === id); if (d) open(d); }}
          onCreate={(s) => open(newProject(s.width, s.height, `Design ${designs.length + 1}`))}
        />
      )}
    </View>
  );
}
