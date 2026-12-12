import { ScrollView, StyleSheet, Text } from 'react-native';
import { PressableScale } from './components/PressableScale';
import { font, radius, useTheme } from './theme';

/** Carousel slide picker under the canvas: "All" for the whole strip, then each slide. */
export function SlideStrip({ count, value, onChange }: { count: number; value: number | 'all'; onChange: (v: number | 'all') => void }) {
  const t = useTheme();
  const items: (number | 'all')[] = ['all', ...Array.from({ length: count }, (_, i) => i)];
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={styles.wrap}>
      {items.map((v) => {
        const on = v === value;
        const label = v === 'all' ? 'All' : String(v + 1);
        return (
          <PressableScale key={String(v)} onPress={() => onChange(v)} pressedScale={0.92} accessibilityRole="button" accessibilityState={{ selected: on }}
            accessibilityLabel={v === 'all' ? 'Show all slides' : `Slide ${v + 1}`}
            style={[styles.chip, v === 'all' && styles.all, on ? { backgroundColor: t.primary } : { backgroundColor: t.card, borderColor: t.line, borderWidth: 1 }]}>
            <Text style={[styles.text, { color: on ? t.onPrimary : t.inkSoft }]}>{label}</Text>
          </PressableScale>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 0, marginBottom: 8 },
  row: { paddingHorizontal: 16, gap: 8, alignItems: 'center', flexGrow: 1, justifyContent: 'center' },
  chip: { minWidth: 36, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  all: { paddingHorizontal: 14 },
  text: { ...font.bold, fontSize: 13 },
});
