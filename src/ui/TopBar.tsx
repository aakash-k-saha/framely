import { Redo2, Undo2 } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { Glass } from './components/Glass';
import { PressableScale } from './components/PressableScale';
import { colors, fonts } from './theme';

export function TopBar({ canUndo, canRedo, onUndo, onRedo, count }: { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void; count: number }) {
  return (
    <View style={styles.row}>
      <View style={{ flex: 1 }}>
        <Text style={styles.brand}>Framely</Text>
        <Text style={styles.sub}>
          Untitled design · {count} {count === 1 ? 'photo' : 'photos'} · on device
        </Text>
      </View>
      <Glass strong style={styles.pill}>
        <PressableScale onPress={onUndo} disabled={!canUndo} style={styles.icon} accessibilityLabel="Undo">
          <Undo2 size={19} color={colors.ink} strokeWidth={2.2} />
        </PressableScale>
        <View style={styles.sep} />
        <PressableScale onPress={onRedo} disabled={!canRedo} style={styles.icon} accessibilityLabel="Redo">
          <Redo2 size={19} color={colors.ink} strokeWidth={2.2} />
        </PressableScale>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, gap: 12 },
  brand: { fontFamily: fonts.heavy, fontSize: 26, color: colors.ink, letterSpacing: -0.8 },
  sub: { fontFamily: fonts.medium, fontSize: 12, color: colors.muted, marginTop: 1 },
  pill: { flexDirection: 'row', alignItems: 'center', borderRadius: 22, padding: 3 },
  icon: { width: 40, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19 },
  sep: { width: 1, height: 18, backgroundColor: colors.line },
});
