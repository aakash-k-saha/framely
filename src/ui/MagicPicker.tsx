import * as ImagePicker from 'expo-image-picker';
import { Images, Sparkles } from './icons';
import { useState } from 'react';
import { useResetOn } from './useResetOn';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { MAGIC_MAX, MAGIC_MIN, type Photo } from '../core';
import { Pill } from './components/Pill';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { font, radius, type, useTheme } from './theme';

/** Pick photos from the library, several at once. */
export async function pickPhotos(limit: number): Promise<Photo[]> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85, allowsMultipleSelection: true, selectionLimit: limit, orderedSelection: true });
  if (res.canceled) return [];
  return res.assets.slice(0, limit).map((a) => ({ uri: a.uri, width: a.width || 800, height: a.height || 1000 }));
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
  useResetOn(open, () => setPicked([]));
  const toggle = (p: Photo) => setPicked((cur) => cur.filter((x) => x.uri !== p.uri));
  // Photos chosen so far are kept, so a second trip to the library adds to them.
  const fromLibrary = async () => {
    const all = [...picked, ...(await pickPhotos(MAGIC_MAX - picked.length))].filter((p, i, a) => a.findIndex((x) => x.uri === p.uri) === i).slice(0, MAGIC_MAX);
    if (all.length >= MAGIC_MIN && !picked.length) onMake(all);
    else setPicked(all);
  };
  const ok = picked.length >= MAGIC_MIN;

  return (
    <Sheet open={open} onClose={onClose} bottomInset={bottomInset}>
      <Text style={[type.title, { color: t.ink }]}>{title}</Text>
      <Text style={[styles.sub, { color: t.muted }]}>{note}</Text>
      <Pill label={picked.length ? 'Add more from Photos' : 'Choose from Photos'} icon={Images} variant="primary" onPress={fromLibrary} disabled={picked.length >= MAGIC_MAX} />
      {picked.length > 0 && (
        <>
          <Text style={[styles.label, { color: t.muted }]}>Chosen · {picked.length} of {MAGIC_MAX} · tap one to remove it</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
            {picked.map((p, i) => (
              <PressableScale key={p.uri} onPress={() => toggle(p)} pressedScale={0.93} accessibilityRole="button" accessibilityLabel={`Remove photo ${i + 1}`}
                style={[styles.thumb, { borderColor: t.accent, borderWidth: 3 }]}>
                <Image source={{ uri: p.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                <View style={[styles.badge, { backgroundColor: t.accent }]}>
                  <Text style={[styles.badgeText, { color: t.onAccent }]}>{i + 1}</Text>
                </View>
              </PressableScale>
            ))}
          </ScrollView>
        </>
      )}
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
