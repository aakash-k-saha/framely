import type { LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { font, radius, useTheme } from '../theme';
import { PressableScale } from './PressableScale';

type Variant = 'primary' | 'accent' | 'soft' | 'card';

/** Pill button. With `icon`, the icon sits in a round chip at the start, like the references. */
export function Pill({ label, onPress, variant = 'primary', icon: Icon, style, disabled, size = 'lg' }: {
  label: string; onPress?: () => void; variant?: Variant; icon?: LucideIcon; style?: StyleProp<ViewStyle>; disabled?: boolean; size?: 'lg' | 'sm';
}) {
  const t = useTheme();
  const bg = { primary: t.primary, accent: t.accent, soft: t.well, card: t.card }[variant];
  const fg = { primary: t.onPrimary, accent: t.onAccent, soft: t.ink, card: t.ink }[variant];
  const chipBg = variant === 'primary' ? t.accent : variant === 'accent' ? t.onAccent : t.ink;
  const chipFg = variant === 'primary' ? t.onAccent : variant === 'accent' ? t.accent : t.card;
  const h = size === 'lg' ? 58 : 40;
  return (
    <PressableScale onPress={onPress} disabled={disabled} pressedScale={0.97} haptic="medium" accessibilityRole="button" accessibilityLabel={label}
      style={[styles.pill, { height: h, backgroundColor: bg, paddingLeft: Icon ? 6 : 20 }, style]}>
      {Icon && (
        <View style={[styles.chip, { width: h - 12, height: h - 12, backgroundColor: chipBg }]}>
          <Icon size={size === 'lg' ? 20 : 16} color={chipFg} strokeWidth={2.4} />
        </View>
      )}
      <Text style={[size === 'lg' ? styles.lg : styles.sm, { color: fg, marginRight: Icon ? (h - 12) / 2 + 6 : 0 }]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pill: { borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingRight: 20 },
  chip: { position: 'absolute', left: 6, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  lg: { ...font.bold, fontSize: 16, letterSpacing: -0.2 },
  sm: { ...font.semibold, fontSize: 14 },
});
