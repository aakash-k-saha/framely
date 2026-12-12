import * as ImagePicker from 'expo-image-picker';
import { Images, Sparkles } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MAGIC_MAX, MAGIC_MIN, type Photo } from '../core';
import { Pill } from './components/Pill';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { keepPhoto } from './persist/storage';
import { SAMPLE_KEYS, samplePhoto } from './samples';
import { font, radius, type, useTheme } from './theme';

/** Pick photos from the library (several at once) or from the samples. */
export async function pickPhotos(limit: number): Promise<Photo[]> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85, allowsMultipleSelection: true, selectionLimit: limit, orderedSelection: true });
  if (res.canceled) return [];
  return Promise.all(res.assets.slice(0, limit).map((a) => keepPhoto({ uri: a.uri, width: a.width || 800, height: a.height || 1000 })));
}

/**
 * "Make it for me": choose 2 to 10 photos (5 to 10 works best), then one tap. The order you tap
 * is only a hint; the assistant picks the final order.
 */
export function MagicPicker({ open, onClose, onMake, bottomInset, title = 'Make it for me', note = 'Pick 5 to 10 photos. The assistant lays them out, picks the order and writes the caption.', action = 'Make it' }: {
  open: boolean; onClose: () => void; onMake: (photos: Photo[]) => void; bottomInset: number; title?: string; note?: string; action?: string;
}) {
  const t = useTheme();
  const [picked, setPicked] = useState<Photo[]>([]);
  useEffect(() => { if (open) setPicked([]); }, [open]);
  const toggle = (p: Photo) =>
    setPicked((cur) => (cur.some((x) => x.uri === p.uri) ? cur.filter((x) => x.uri !== p.uri) : cur.length >= MAGIC_MAX ? cur : [...cur, p]));
  const fromLibrary = async () => {
    const ps = await pickPhotos(MAGIC_MAX);
    if (ps.length >= MAGIC_MIN) onMake(ps);
    else if (ps.length) setPicked(ps);
  };
  const ok = picked.length >= MAGIC_MIN;

  return (
    <Sheet open={open} onClose={onClose} bottomInset={bottomInset}>
      <Text style={[type.title, { color: t.ink }]}>{title}</Text>
      <Text style={[styles.sub, { color: t.muted }]}>{note}</Text>
      <Pill label="Choose from Photos" icon={Images} variant="primary" onPress={fromLibrary} />
      <Text style={[styles.label, { color: t.muted }]}>Or try the samples · {picked.length} of {MAGIC_MAX}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {SAMPLE_KEYS.map((k) => {
          const p = samplePhoto(k);
          const i = picked.findIndex((x) => x.uri === p.uri);
          return (
            <PressableScale key={k} onPress={() => toggle(p)} pressedScale={0.93} accessibilityRole="button" accessibilityState={{ selected: i >= 0 }} accessibilityLabel={`Sample ${k}`}
              style={[styles.thumb, i >= 0 && { borderColor: t.accent, borderWidth: 3 }]}>
              <Image source={{ uri: p.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              {i >= 0 && (
                <View style={[styles.badge, { backgroundColor: t.accent }]}>
                  <Text style={[styles.badgeText, { color: t.onAccent }]}>{i + 1}</Text>
                </View>
              )}
            </PressableScale>
          );
        })}
      </ScrollView>
      <Pill label={ok ? `${action} · ${picked.length} photos` : `Pick at least ${MAGIC_MIN}`} icon={Sparkles} variant="accent" disabled={!ok} style={{ marginTop: 16 }} onPress={() => ok && onMake(picked)} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sub: { ...font.medium, fontSize: 14, lineHeight: 20, marginTop: 4, marginBottom: 16 },
  label: { ...font.semibold, fontSize: 12, marginTop: 18, marginBottom: 10 },
  row: { gap: 10, paddingRight: 8 },
  thumb: { width: 82, height: 104, borderRadius: radius.sm, overflow: 'hidden' },
  badge: { position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  badgeText: { ...font.heavy, fontSize: 12 },
});
