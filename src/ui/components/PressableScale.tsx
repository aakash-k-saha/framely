import * as Haptics from 'expo-haptics';
import type { ReactNode } from 'react';
import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { springs } from '../theme';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** How far it shrinks under the finger. */
  pressedScale?: number;
  haptic?: 'light' | 'medium' | 'none';
};

/** Every tappable thing: springs down under the finger and gives a light tap of haptics on device. */
export function PressableScale({ style, children, pressedScale = 0.94, haptic = 'light', onPressIn, onPressOut, disabled, ...rest }: Props) {
  const s = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        s.value = withSpring(pressedScale, springs.snappy);
        if (haptic !== 'none' && Platform.OS !== 'web') {
          Haptics.impactAsync(haptic === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
        }
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        s.value = withSpring(1, springs.bouncy);
        onPressOut?.(e);
      }}
      style={[style, anim, disabled && { opacity: 0.35 }]}
    >
      {children}
    </AnimatedPressable>
  );
}
