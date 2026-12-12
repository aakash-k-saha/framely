import { ArrowRight, Minus, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { CAROUSEL_MAX, CAROUSEL_MIN, type SlideShape } from '../core';
import { Pill } from './components/Pill';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { samplePhoto } from './samples';
import { font, radius, type, useTheme } from './theme';

const PICS = ['blossom', 'reddress', 'waterfall', 'tulips', 'leafeye'] as const;

/** Choose how many slides (2 to 10) and their shape, for a new carousel or an open one. */
export function CarouselSheet({ open, onClose, bottomInset, initial, action, onApply }: {
  open: boolean; onClose: () => void; bottomInset: number;
  initial?: { slides: number; shape: SlideShape }; action: string;
  onApply: (slides: number, shape: SlideShape) => void;
}) {
  const t = useTheme();
  const [slides, setSlides] = useState(initial?.slides ?? 3);
  const [shape, setShape] = useState<SlideShape>(initial?.shape ?? 'portrait');
  useEffect(() => { if (open) { setSlides(initial?.slides ?? 3); setShape(initial?.shape ?? 'portrait'); } }, [open, initial?.slides, initial?.shape]);

  // A small picture of the strip: slides side by side, a print straddling each seam.
  const sw = Math.min(64, 330 / slides);
  const sh = sw * (shape === 'square' ? 1 : 1.25);
  return (
    <Sheet open={open} onClose={onClose} bottomInset={bottomInset}>
      <Text style={[type.title, { color: t.ink }]}>Seamless carousel</Text>
      <Text style={[styles.sub, { color: t.muted }]}>One wide canvas, cut into slides when you export. Photos can flow from one slide into the next.</Text>

      <View style={[styles.preview, { backgroundColor: t.well }]}>
        <View style={{ width: sw * slides, height: sh }}>
          {Array.from({ length: slides }, (_, i) => (
            <View key={i} style={[styles.slide, { left: i * sw, width: sw, height: sh, backgroundColor: t.card, borderColor: t.line }]} />
          ))}
          {Array.from({ length: slides - 1 }, (_, j) => (
            <Image key={`b${j}`} source={{ uri: samplePhoto(PICS[j % PICS.length]).uri }}
              style={[styles.pic, { left: (j + 1) * sw - sw * 0.33, top: j % 2 ? sh * 0.46 : sh * 0.1, width: sw * 0.66, height: sh * 0.44, transform: [{ rotate: j % 2 ? '4deg' : '-4deg' }] }]} />
          ))}
        </View>
      </View>

      <View style={styles.row}>
        <Text style={[styles.label, { color: t.ink }]}>Slides</Text>
        <View style={[styles.stepper, { backgroundColor: t.well }]}>
          <PressableScale onPress={() => setSlides((n) => Math.max(CAROUSEL_MIN, n - 1))} disabled={slides <= CAROUSEL_MIN} pressedScale={0.9}
            accessibilityRole="button" accessibilityLabel="Fewer slides" style={[styles.step, { backgroundColor: t.card }, slides <= CAROUSEL_MIN && { opacity: 0.35 }]}>
            <Minus size={18} color={t.ink} strokeWidth={2.4} />
          </PressableScale>
          <Text style={[styles.count, { color: t.ink }]} accessibilityLabel={`${slides} slides`}>{slides}</Text>
          <PressableScale onPress={() => setSlides((n) => Math.min(CAROUSEL_MAX, n + 1))} disabled={slides >= CAROUSEL_MAX} pressedScale={0.9}
            accessibilityRole="button" accessibilityLabel="More slides" style={[styles.step, { backgroundColor: t.card }, slides >= CAROUSEL_MAX && { opacity: 0.35 }]}>
            <Plus size={18} color={t.ink} strokeWidth={2.4} />
          </PressableScale>
        </View>
      </View>

      <View style={styles.shapes}>
        {([['portrait', '4:5', 'Portrait · 1080 × 1350'], ['square', '1:1', 'Square · 1080 × 1080']] as const).map(([id, r, note]) => {
          const on = id === shape;
          return (
            <PressableScale key={id} onPress={() => setShape(id)} pressedScale={0.96} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${r} slides`}
              style={[styles.shape, { backgroundColor: on ? t.primary : t.well }]}>
              <Text style={[styles.shapeName, { color: on ? t.onPrimary : t.ink }]}>{r}</Text>
              <Text style={[styles.shapeNote, { color: on ? t.onPrimary : t.muted, opacity: on ? 0.65 : 1 }]}>{note}</Text>
            </PressableScale>
          );
        })}
      </View>

      <Pill label={action} icon={ArrowRight} variant="accent" style={{ marginTop: 18 }} onPress={() => onApply(slides, shape)} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sub: { ...font.medium, fontSize: 14, lineHeight: 20, marginTop: 4, marginBottom: 16 },
  preview: { height: 130, borderRadius: 24, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  slide: { position: 'absolute', top: 0, borderWidth: 1, borderRadius: 3 },
  pic: { position: 'absolute', borderRadius: 2, borderWidth: 1.5, borderColor: '#FFFFFF' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 },
  label: { ...font.bold, fontSize: 16 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: radius.pill, padding: 4 },
  step: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  count: { ...font.heavy, fontSize: 20, minWidth: 36, textAlign: 'center' },
  shapes: { flexDirection: 'row', gap: 10, marginTop: 14 },
  shape: { flex: 1, borderRadius: 20, padding: 14 },
  shapeName: { ...font.heavy, fontSize: 18, letterSpacing: -0.4 },
  shapeNote: { ...font.medium, fontSize: 12, marginTop: 2 },
});
