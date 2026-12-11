import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { lift, useTheme } from '../theme';
import { PressableScale } from './PressableScale';

/** Round white button with a soft shadow, for top bars. */
export function IconButton({ icon: Icon, onPress, label, style, disabled, active }: {
  icon: LucideIcon; onPress?: () => void; label: string; style?: StyleProp<ViewStyle>; disabled?: boolean; active?: boolean;
}) {
  const t = useTheme();
  return (
    <PressableScale onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={[styles.b, { backgroundColor: active ? t.primary : t.card }, lift(t), style]}>
      <Icon size={20} color={active ? t.onPrimary : t.ink} strokeWidth={2} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({ b: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' } });
