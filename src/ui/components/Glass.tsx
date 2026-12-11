import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '../theme';

/** Frosted glass surface: blur behind, a milky fill and a bright hairline edge. */
export function Glass({ children, style, intensity = 40, strong }: { children?: ReactNode; style?: StyleProp<ViewStyle>; intensity?: number; strong?: boolean }) {
  const flat = StyleSheet.flatten(style) ?? {};
  return (
    <View style={[styles.wrap, { borderRadius: flat.borderRadius ?? 24 }, style]}>
      <BlurView intensity={intensity} tint="light" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: strong ? colors.glassStrong : colors.glass }]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden', borderWidth: 1, borderColor: colors.glassBorder },
});
