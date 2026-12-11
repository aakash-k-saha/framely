import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '../theme';

/** The assistant's avatar: a solid accent circle. */
export function AiOrb({ size = 30, children, style }: { size?: number; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }, style]}>
      {children}
    </View>
  );
}
