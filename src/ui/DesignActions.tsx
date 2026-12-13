import { Copy, Link2, Trash2, Undo2 } from './icons';
import { useState } from 'react';
import { useResetOn } from './useResetOn';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { formatLabel, pixelLabel, type Project } from '../core';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { DesignThumb } from './DesignThumb';
import { font, lift, radius, type, useTheme } from './theme';

export const MAX_NAME = 40;

/** Rename, duplicate or delete one design. The name is saved when the sheet closes. */
export function DesignActionsSheet({ design, onClose, onRename, onDuplicate, onDelete, onShareLayout, bottomInset }: {
  design: Project | null;
  onClose: () => void;
  onRename: (id: string, name: string) => void;
  onDuplicate: (id: string) => void;
  onShareLayout?: (id: string) => void;
  onDelete: (id: string) => void;
  bottomInset: number;
}) {
  const t = useTheme();
  const [name, setName] = useState('');
  const [shown, setShown] = useState<Project | null>(null);
  // The sheet keeps showing the last design while it slides away.
  useResetOn(design, () => {
    setShown(design);
    setName(design!.name);
  });

  const commit = () => {
    const clean = name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
    if (shown && clean && clean !== shown.name) onRename(shown.id, clean);
  };
  const close = () => {
    commit();
    onClose();
  };
  const d = shown;

  return (
    <Sheet open={!!design} onClose={close} bottomInset={bottomInset}>
      {d && (
        <>
          <View style={styles.head}>
            <View style={[styles.thumb, { backgroundColor: t.well }]}>
              <DesignThumb project={d} maxW={64} maxH={80} fit="contain" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[type.title, { color: t.ink }]}>Design</Text>
              <Text style={[styles.meta, { color: t.muted }]}>
                {formatLabel(d)} · {pixelLabel(d)} · {d.frames.length} {d.frames.length === 1 ? 'item' : 'items'}
              </Text>
            </View>
          </View>
          <Text style={[styles.label, { color: t.muted }]}>Name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            onSubmitEditing={close}
            onBlur={commit}
            maxLength={MAX_NAME}
            returnKeyType="done"
            selectTextOnFocus
            accessibilityLabel="Design name"
            placeholder="Name this design"
            placeholderTextColor={t.muted}
            style={[styles.input, { backgroundColor: t.well, color: t.ink }]}
          />
          <View style={styles.row}>
            <PressableScale onPress={() => { commit(); onDuplicate(d.id); onClose(); }} pressedScale={0.96} accessibilityRole="button" accessibilityLabel="Duplicate design"
              style={[styles.action, { backgroundColor: t.card, borderColor: t.line }]}>
              <View style={[styles.icon, { backgroundColor: t.well }]}><Copy size={18} color={t.ink} strokeWidth={2.2} /></View>
              <Text style={[styles.actionText, { color: t.ink }]}>Duplicate</Text>
            </PressableScale>
            <PressableScale onPress={() => { onDelete(d.id); onClose(); }} pressedScale={0.96} haptic="medium" accessibilityRole="button" accessibilityLabel="Delete design"
              style={[styles.action, { backgroundColor: t.card, borderColor: t.line }]}>
              <View style={[styles.icon, { backgroundColor: 'rgba(229,72,77,0.12)' }]}><Trash2 size={18} color="#E5484D" strokeWidth={2.2} /></View>
              <Text style={[styles.actionText, { color: '#E5484D' }]}>Delete</Text>
            </PressableScale>
          </View>
          {onShareLayout && (
            <PressableScale onPress={() => { commit(); onShareLayout(d.id); onClose(); }} pressedScale={0.97} accessibilityRole="button" accessibilityLabel="Share layout"
              style={[styles.action, styles.wide, { backgroundColor: t.card, borderColor: t.line }]}>
              <View style={[styles.icon, { backgroundColor: t.well }]}><Link2 size={18} color={t.ink} strokeWidth={2.2} /></View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.actionText, { color: t.ink }]}>Share layout</Text>
                <Text style={[styles.meta, { color: t.muted, marginTop: 0 }]}>A link with the layout inside. Your photos stay here.</Text>
              </View>
            </PressableScale>
          )}
          <PressableScale onPress={close} pressedScale={0.97} accessibilityRole="button" accessibilityLabel="Done"
            style={[styles.done, { backgroundColor: t.primary }]}>
            <Text style={[styles.doneText, { color: t.onPrimary }]}>Done</Text>
          </PressableScale>
        </>
      )}
    </Sheet>
  );
}

/** "Deleted 'X'" with Undo, floating above the nav. */
export function UndoToast({ text, onUndo, bottom, undoLabel = 'Undo delete', actionText = 'Undo', Icon = Undo2 }: { text: string | null; onUndo: () => void; bottom: number; undoLabel?: string; actionText?: string; Icon?: typeof Undo2 }) {
  const t = useTheme();
  if (!text) return null;
  return (
    <Animated.View entering={FadeInDown.springify().damping(18)} exiting={FadeOutDown.duration(180)} style={[styles.toast, { bottom, backgroundColor: t.mode === 'light' ? '#18181B' : '#2A2A30' }, lift(t, 2)]}>
      <Text style={styles.toastText} numberOfLines={1}>{text}</Text>
      <PressableScale onPress={onUndo} pressedScale={0.94} accessibilityRole="button" accessibilityLabel={undoLabel} style={[styles.undo, { backgroundColor: t.accent }]}>
        <Icon size={15} color={t.onAccent} strokeWidth={2.4} />
        <Text style={[styles.undoText, { color: t.onAccent }]}>{actionText}</Text>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 18 },
  thumb: { width: 76, height: 88, borderRadius: 18, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  meta: { ...font.medium, fontSize: 13, marginTop: 2 },
  label: { ...font.semibold, fontSize: 12, marginBottom: 8, letterSpacing: 0.2 },
  input: { ...font.semibold, fontSize: 16, height: 52, borderRadius: 16, paddingHorizontal: 16 },
  row: { flexDirection: 'row', gap: 10, marginTop: 14 },
  action: { flex: 1, height: 60, borderRadius: 20, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  actionText: { ...font.bold, fontSize: 15 },
  wide: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', marginTop: 10, height: 66 },
  done: { height: 54, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginTop: 16 },
  doneText: { ...font.bold, fontSize: 16 },
  toast: { position: 'absolute', left: 20, right: 20, height: 56, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 6, gap: 10 },
  toastText: { ...font.semibold, fontSize: 14, color: '#FFFFFF', flex: 1 },
  undo: { height: 44, borderRadius: 22, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 6 },
  undoText: { ...font.bold, fontSize: 14 },
});
