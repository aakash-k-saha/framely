import { Images } from 'lucide-react-native';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Photo } from '../core';
import { Pill } from './components/Pill';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { samplePhoto, SAMPLE_KEYS } from './samples';
import { font, type, useTheme } from './theme';

/** Fills an empty frame: pick from the photo library, or tap one of the sample photos. */
export function FillSheet({ open, onClose, onPick, onLibrary, bottomInset }: {
  open: boolean; onClose: () => void; onPick: (p: Photo) => void; onLibrary: () => void; bottomInset: number;
}) {
  const t = useTheme();
  return (
    <Sheet open={open} onClose={onClose} bottomInset={bottomInset}>
      <Text style={[type.title, { color: t.ink }]}>Fill this frame</Text>
      <Text style={[styles.sub, { color: t.muted }]}>Photos are saved to your account, private to you.</Text>
      <Pill label="Choose from Photos" icon={Images} variant="accent" onPress={onLibrary} />
      <Text style={[styles.label, { color: t.muted }]}>Or try a sample</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {SAMPLE_KEYS.map((k) => {
          const p = samplePhoto(k);
          return (
            <PressableScale key={k} onPress={() => onPick(p)} pressedScale={0.94} accessibilityRole="button" accessibilityLabel={`Use sample ${k}`}>
              <Image source={{ uri: p.uri }} style={styles.thumb} resizeMode="cover" />
            </PressableScale>
          );
        })}
      </ScrollView>
      <View style={{ height: 4 }} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sub: { ...font.medium, fontSize: 14, marginTop: 4, marginBottom: 18 },
  label: { ...font.semibold, fontSize: 12, marginTop: 20, marginBottom: 10 },
  row: { gap: 10 },
  thumb: { width: 92, height: 116, borderRadius: 16 },
});
