import { AlignCenter, AlignLeft, AlignRight, Check, Minus, Plus } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { FONT_IDS, TEXT_SIZE_RANGE, type Editor, type Frame, type TextAlign } from '../core';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { FONTS } from './text';
import { font, radius, type, useTheme } from './theme';

/** RN font family names for previews in the sheet (loaded with expo-font in App). */
export const RN_FONT: Record<string, string> = {
  modern: 'Manrope_800ExtraBold',
  editorial: 'PlayfairDisplay_700Bold_Italic',
  hand: 'Caveat_700Bold',
  display: 'BebasNeue_400Regular',
};

const ALIGNS: { id: TextAlign; Icon: typeof AlignLeft; label: string }[] = [
  { id: 'left', Icon: AlignLeft, label: 'Align left' },
  { id: 'center', Icon: AlignCenter, label: 'Align centre' },
  { id: 'right', Icon: AlignRight, label: 'Align right' },
];

/**
 * Edits the selected text box. Font, size, colour and alignment apply at once (each is one
 * undo step); the words apply when you press Done, so typing isn't a hundred undo steps.
 */
export function TextSheet({ editor, frame, open, onClose, bottomInset }: { editor: Editor; frame: Frame | undefined; open: boolean; onClose: () => void; bottomInset: number }) {
  const t = useTheme();
  const tx = frame?.text;
  const [draft, setDraft] = useState(tx?.content ?? '');
  useEffect(() => { if (open) setDraft(tx?.content ?? ''); }, [open, frame?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (c: Partial<NonNullable<typeof tx>>) => frame && editor.run([{ type: 'set_text', id: frame.id, ...c }]);
  const done = () => {
    if (frame && tx && draft.trim() && draft !== tx.content) set({ content: draft });
    onClose();
  };
  const colours = ['#FFFFFF', '#111113', t.accent, '#F4F1EC', '#E8D9C4', '#1F3A2E', '#C2412D', '#3B5BDB'];
  const step = (d: number) => tx && set({ size: Math.max(TEXT_SIZE_RANGE[0], Math.min(TEXT_SIZE_RANGE[1], Math.round(tx.size + d))) });

  return (
    <Sheet open={open} onClose={done} bottomInset={bottomInset}>
      <View style={styles.head}>
        <Text style={[type.title, { color: t.ink }]}>Text</Text>
        <PressableScale onPress={done} style={[styles.done, { backgroundColor: t.accent }]} accessibilityRole="button" accessibilityLabel="Done editing text">
          <Check size={16} color={t.onAccent} strokeWidth={2.8} />
          <Text style={[styles.doneText, { color: t.onAccent }]}>Done</Text>
        </PressableScale>
      </View>
      {tx && (
        <>
          <TextInput value={draft} onChangeText={setDraft} multiline autoFocus={open} placeholder="Type something" placeholderTextColor={t.muted}
            style={[styles.input, { backgroundColor: t.well, color: t.ink, fontFamily: RN_FONT[tx.font], textAlign: tx.align, fontSize: tx.font === 'hand' ? 30 : 24 }]}
            accessibilityLabel="Text" />

          <Text style={[styles.label, { color: t.muted }]}>Font</Text>
          <View style={styles.row}>
            {FONT_IDS.map((id) => {
              const on = id === tx.font;
              return (
                <PressableScale accessibilityState={{ selected: on }} key={id} onPress={() => set({ font: id })} pressedScale={0.95} accessibilityRole="button" accessibilityLabel={`${FONTS[id].label} font`}
                  style={[styles.fontCard, { backgroundColor: on ? t.primary : t.well }]}>
                  <Text style={[styles.aa, { fontFamily: RN_FONT[id], color: on ? t.onPrimary : t.ink }]}>Aa</Text>
                  <Text style={[styles.fontName, { color: on ? t.onPrimary : t.muted }]} numberOfLines={1}>{FONTS[id].label}</Text>
                </PressableScale>
              );
            })}
          </View>

          <View style={styles.split}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: t.muted }]}>Size</Text>
              <View style={[styles.stepper, { backgroundColor: t.well }]}>
                <PressableScale onPress={() => step(-8)} style={[styles.stepBtn, { backgroundColor: t.card }]} accessibilityRole="button" accessibilityLabel="Smaller text"><Minus size={16} color={t.ink} strokeWidth={2.4} /></PressableScale>
                <Text style={[styles.num, { color: t.ink }]}>{Math.round(tx.size)}</Text>
                <PressableScale onPress={() => step(8)} style={[styles.stepBtn, { backgroundColor: t.card }]} accessibilityRole="button" accessibilityLabel="Bigger text"><Plus size={16} color={t.ink} strokeWidth={2.4} /></PressableScale>
              </View>
            </View>
            <View>
              <Text style={[styles.label, { color: t.muted }]}>Align</Text>
              <View style={[styles.segment, { backgroundColor: t.well }]}>
                {ALIGNS.map(({ id, Icon, label }) => {
                  const on = id === tx.align;
                  return (
                    <PressableScale accessibilityState={{ selected: on }} key={id} onPress={() => set({ align: id })} style={[styles.segBtn, on && { backgroundColor: t.card }]} accessibilityRole="button" accessibilityLabel={label}>
                      <Icon size={18} color={on ? t.ink : t.muted} strokeWidth={2.2} />
                    </PressableScale>
                  );
                })}
              </View>
            </View>
          </View>

          <Text style={[styles.label, { color: t.muted }]}>Colour</Text>
          <View style={styles.swatches}>
            {colours.map((c) => {
              const on = c.toLowerCase() === tx.color.toLowerCase();
              return (
                <PressableScale accessibilityState={{ selected: on }} key={c} onPress={() => set({ color: c })} accessibilityRole="button" accessibilityLabel={`Text colour ${c}`}
                  style={[styles.sw, { backgroundColor: c, borderColor: on ? t.accent : t.line, borderWidth: on ? 3 : 1 }]} />
              );
            })}
          </View>
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  done: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, borderRadius: radius.pill, paddingHorizontal: 16 },
  doneText: { ...font.bold, fontSize: 14 },
  input: { borderRadius: 20, paddingHorizontal: 16, paddingVertical: 14, minHeight: 76, maxHeight: 140 },
  label: { ...font.semibold, fontSize: 12, marginTop: 16, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 8 },
  fontCard: { flex: 1, borderRadius: 18, paddingVertical: 12, alignItems: 'center' },
  aa: { fontSize: 26, lineHeight: 32 },
  fontName: { ...font.semibold, fontSize: 11, marginTop: 2 },
  split: { flexDirection: 'row', gap: 12 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: radius.pill, padding: 5 },
  stepBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  num: { ...font.light, fontSize: 26, letterSpacing: -1 },
  segment: { flexDirection: 'row', borderRadius: radius.pill, padding: 5 },
  segBtn: { width: 44, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  swatches: { flexDirection: 'row', justifyContent: 'space-between' },
  sw: { width: 38, height: 38, borderRadius: 19 },
});
