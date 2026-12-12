import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { lift, radius, springs, useTheme } from '../theme';

/** Bottom sheet with a rounded top that springs up over the screen. Stays mounted so its state survives. */
export function Sheet({ open, onClose, children, bottomInset = 0, height }: { open: boolean; onClose: () => void; children: ReactNode; bottomInset?: number; height?: number }) {
  const t = useTheme();
  const [h, setH] = useState(600);
  const y = useSharedValue(1);
  useEffect(() => {
    y.value = withSpring(open ? 0 : 1, springs.soft);
  }, [open, y]);
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: y.value * (h + 60) }] }));
  const dim = useAnimatedStyle(() => ({ opacity: (1 - y.value) * (t.mode === 'dark' ? 0.6 : 0.28) }));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={open ? 'auto' : 'none'}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, dim]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close sheet" />
      </Animated.View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.kav} pointerEvents="box-none">
        <Animated.View onLayout={(e) => setH(e.nativeEvent.layout.height)}
          style={[styles.sheet, { backgroundColor: t.card, paddingBottom: 16 + bottomInset, height }, lift(t, 2), sheet]}>
          <View style={[styles.grabber, { backgroundColor: t.muted, opacity: 0.35 }]} />
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  kav: { flex: 1, justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: 20, paddingTop: 10, borderTopWidth: 1, borderColor: 'transparent' },
  grabber: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, marginBottom: 14 },
});
