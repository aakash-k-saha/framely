import { ArrowLeftRight, Check } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { isValidSize, MAX_CANVAS, MIN_CANVAS, SIZE_PRESETS } from '../core';
import { PressableScale } from './components/PressableScale';
import { font, radius, useTheme } from './theme';

export interface Size {
  width: number;
  height: number;
}

/** Preset cards with a true-proportion preview, plus a custom size card. */
export function SizePicker({ value, onChange }: { value: Size; onChange: (s: Size) => void }) {
  const t = useTheme();
  const presetId = SIZE_PRESETS.find((p) => p.width === value.width && p.height === value.height)?.id;
  const [custom, setCustom] = useState(!presetId);
  const [w, setW] = useState(String(value.width));
  const [h, setH] = useState(String(value.height));

  const pickCustom = (nw: string, nh: string) => {
    setW(nw);
    setH(nh);
    const a = Number(nw);
    const b = Number(nh);
    if (isValidSize(a, b)) onChange({ width: a, height: b });
  };

  const cards = [...SIZE_PRESETS.map((p) => ({ ...p, custom: false })), { id: 'custom', name: 'Custom', ratio: 'Any size', width: 1000, height: 1000, custom: true }];

  return (
    <View>
      <View style={styles.grid}>
        {cards.map((p) => {
          const on = p.custom ? custom : !custom && p.id === presetId;
          const max = 40;
          const pw = p.width >= p.height ? max : (max * p.width) / p.height;
          const ph = p.height >= p.width ? max : (max * p.height) / p.width;
          return (
            <PressableScale key={p.id} pressedScale={0.96} accessibilityRole="button" accessibilityLabel={p.name}
              onPress={() => {
                if (p.custom) {
                  setCustom(true);
                  pickCustom(w, h);
                } else {
                  setCustom(false);
                  onChange({ width: p.width, height: p.height });
                }
              }}
              style={[styles.card, { backgroundColor: on ? t.primary : t.well }]}>
              <View style={styles.shapeBox}>
                <View style={{ width: pw, height: ph, borderRadius: 6, backgroundColor: on ? t.accent : t.card, borderWidth: p.custom ? 1.5 : 0, borderStyle: 'dashed', borderColor: t.muted }} />
              </View>
              <Text style={[styles.name, { color: on ? t.onPrimary : t.ink }]} numberOfLines={1}>{p.name}</Text>
              <Text style={[styles.meta, { color: on ? t.onPrimary : t.muted, opacity: on ? 0.7 : 1 }]} numberOfLines={1}>
                {p.custom ? p.ratio : `${p.ratio} · ${p.width}×${p.height}`}
              </Text>
              {on && (
                <Animated.View entering={FadeIn.duration(150)} style={[styles.tick, { backgroundColor: t.accent }]}>
                  <Check size={12} color={t.onAccent} strokeWidth={3} />
                </Animated.View>
              )}
            </PressableScale>
          );
        })}
      </View>
      {custom && (
        <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(120)} layout={LinearTransition} style={[styles.customRow, { backgroundColor: t.well }]}>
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

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  card: { width: '31.6%', borderRadius: radius.md, padding: 12, paddingTop: 14, minHeight: 118 },
  shapeBox: { height: 44, justifyContent: 'center', marginBottom: 10 },
  name: { ...font.bold, fontSize: 13, letterSpacing: -0.2 },
  meta: { ...font.medium, fontSize: 11, marginTop: 2 },
  tick: { position: 'absolute', top: 10, right: 10, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  customRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 12, borderRadius: radius.md, padding: 14 },
  swap: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  fieldLabel: { ...font.semibold, fontSize: 12, marginBottom: 4 },
  fieldRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  input: { ...font.light, fontSize: 30, letterSpacing: -1, padding: 0, minWidth: 80, flex: 1 },
  px: { ...font.medium, fontSize: 13 },
  hint: { ...font.medium, fontSize: 12, marginTop: 8 },
});
