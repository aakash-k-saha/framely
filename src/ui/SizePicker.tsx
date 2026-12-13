import { ArrowLeftRight, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { isValidSize, MAX_CANVAS, MIN_CANVAS, ratioLabel, sizePresets } from '../core';
import { PressableScale } from './components/PressableScale';
import { font, radius, springs, useTheme } from './theme';

export interface Size {
  width: number;
  height: number;
}

const PREVIEW_H = 168;

/**
 * A live preview of the chosen canvas with a thirds grid and corner marks, the size in big
 * light numerals, then a row of round ratio chips (like a photo editor's crop bar) plus Custom.
 */
export function SizePicker({ value, onChange }: { value: Size; onChange: (s: Size) => void }) {
  const t = useTheme();
  const preset = sizePresets().find((p) => p.width === value.width && p.height === value.height);
  const [custom, setCustom] = useState(!preset);
  const [w, setW] = useState(String(value.width));
  const [h, setH] = useState(String(value.height));

  const pickCustom = (nw: string, nh: string) => {
    setW(nw);
    setH(nh);
    const a = Number(nw);
    const b = Number(nh);
    if (isValidSize(a, b)) onChange({ width: a, height: b });
  };

  const max = PREVIEW_H - 40;
  const pw = value.width >= value.height ? max * 1.25 : (max * value.width) / value.height;
  const ph = value.width >= value.height ? Math.min(max, (max * 1.25 * value.height) / value.width) : max;
  const layout = LinearTransition.springify().damping(springs.soft.damping).stiffness(springs.soft.stiffness);
  const name = custom ? 'Custom' : preset?.name ?? 'Custom';

  return (
    <View>
      <View style={[styles.preview, { backgroundColor: t.well }]}>
        <Animated.View layout={layout} style={[styles.paper, { width: pw, height: ph, backgroundColor: t.card, borderColor: t.line }]}>
          {[1, 2].map((i) => (
            <View key={`v${i}`} style={[styles.gridV, { left: `${(i * 100) / 3}%`, backgroundColor: t.line }]} />
          ))}
          {[1, 2].map((i) => (
            <View key={`h${i}`} style={[styles.gridH, { top: `${(i * 100) / 3}%`, backgroundColor: t.line }]} />
          ))}
          {(['tl', 'tr', 'bl', 'br'] as const).map((c) => (
            <View key={c} style={[styles.corner, { borderColor: t.ink }, corner[c]]} />
          ))}
        </Animated.View>
      </View>

      <View style={styles.readout}>
        <Text style={[styles.num, { color: t.ink }]}>
          {value.width}<Text style={{ color: t.muted }}> × </Text>{value.height}
        </Text>
        <Text style={[styles.readMeta, { color: t.muted }]}>{name} · {ratioLabel(value.width, value.height)}</Text>
      </View>

      <View style={styles.chips}>
        {sizePresets().map((p) => {
          const on = !custom && p.id === preset?.id;
          const s = 18;
          return (
            <PressableScale accessibilityState={{ selected: on }} key={p.id} pressedScale={0.92} accessibilityRole="button" accessibilityLabel={`${p.name} ${p.ratio}`} style={styles.chipCol}
              onPress={() => { setCustom(false); onChange({ width: p.width, height: p.height }); }}>
              <View style={[styles.chip, { backgroundColor: on ? t.primary : t.well }]}>
                <View style={{ borderWidth: 1.8, borderRadius: 3, borderColor: on ? t.accent : t.ink, width: p.width >= p.height ? s : (s * p.width) / p.height, height: p.height >= p.width ? s : (s * p.height) / p.width }} />
              </View>
              <Text style={[styles.chipLabel, { color: on ? t.ink : t.muted }]}>{p.ratio}</Text>
            </PressableScale>
          );
        })}
        <PressableScale pressedScale={0.92} accessibilityRole="button" accessibilityLabel="Custom width and height" style={styles.chipCol}
          onPress={() => { setCustom(true); pickCustom(w, h); }}>
          <View style={[styles.chip, { backgroundColor: custom ? t.primary : t.well }]}>
            <Plus size={20} color={custom ? t.accent : t.ink} strokeWidth={2.2} />
          </View>
          <Text style={[styles.chipLabel, { color: custom ? t.ink : t.muted }]}>Custom</Text>
        </PressableScale>
      </View>

      {custom && (
        <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(120)} layout={layout} style={[styles.customRow, { backgroundColor: t.well }]}>
          <Field label="Width" value={w} onChange={(v) => pickCustom(v, h)} />
          <PressableScale onPress={() => pickCustom(h, w)} style={[styles.swap, { backgroundColor: t.card }]} accessibilityLabel="Swap width and height">
            <ArrowLeftRight size={16} color={t.ink} strokeWidth={2.2} />
          </PressableScale>
          <Field label="Height" value={h} onChange={(v) => pickCustom(w, v)} />
        </Animated.View>
      )}
      {custom && !isValidSize(Number(w), Number(h)) && (
        <Text style={[styles.hint, { color: t.danger }]}>Use {MIN_CANVAS} to {MAX_CANVAS} px on each side.</Text>
      )}
    </View>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const t = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <Text style={[styles.fieldLabel, { color: t.muted }]}>{label}</Text>
      <View style={styles.fieldRow}>
        <TextInput value={value} onChangeText={(v) => onChange(v.replace(/[^0-9]/g, '').slice(0, 4))} keyboardType="number-pad"
          style={[styles.input, { color: t.ink }]} accessibilityLabel={label} />
        <Text style={[styles.px, { color: t.muted }]}>px</Text>
      </View>
    </View>
  );
}

const C = 14;
const corner = {
  tl: { top: -2, left: -2, borderTopWidth: 2.5, borderLeftWidth: 2.5, borderTopLeftRadius: 4 },
  tr: { top: -2, right: -2, borderTopWidth: 2.5, borderRightWidth: 2.5, borderTopRightRadius: 4 },
  bl: { bottom: -2, left: -2, borderBottomWidth: 2.5, borderLeftWidth: 2.5, borderBottomLeftRadius: 4 },
  br: { bottom: -2, right: -2, borderBottomWidth: 2.5, borderRightWidth: 2.5, borderBottomRightRadius: 4 },
};

const styles = StyleSheet.create({
  preview: { height: PREVIEW_H, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  paper: { borderWidth: 1 },
  gridV: { position: 'absolute', top: 0, bottom: 0, width: 1 },
  gridH: { position: 'absolute', left: 0, right: 0, height: 1 },
  corner: { position: 'absolute', width: C, height: C },
  readout: { alignItems: 'center', marginTop: 16, marginBottom: 16 },
  num: { ...font.light, fontSize: 34, letterSpacing: -1.4, lineHeight: 40 },
  readMeta: { ...font.semibold, fontSize: 13, marginTop: 2 },
  chips: { flexDirection: 'row', justifyContent: 'space-between' },
  chipCol: { alignItems: 'center', width: 52 },
  chip: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  chipLabel: { ...font.semibold, fontSize: 11.5, marginTop: 6 },
  customRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 16, borderRadius: radius.md, padding: 14 },
  swap: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  fieldLabel: { ...font.semibold, fontSize: 12, marginBottom: 4 },
  fieldRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  input: { ...font.light, fontSize: 30, letterSpacing: -1, padding: 0, minWidth: 80, flex: 1 },
  px: { ...font.medium, fontSize: 13 },
  hint: { ...font.medium, fontSize: 12, marginTop: 8 },
});
