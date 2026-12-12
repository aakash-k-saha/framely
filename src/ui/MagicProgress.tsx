import { Wand } from 'lucide-react-native';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { font, glass, lift, radius, useTheme } from './theme';

/** A frosted card over the canvas while "Make it for me" works, naming the current step. */
export function MagicProgress({ step }: { step: string }) {
  const t = useTheme();
  const spin = useSharedValue(0);
  useEffect(() => { spin.value = withRepeat(withTiming(1, { duration: 1400 }), -1, true); }, [spin]);
  const wand = useAnimatedStyle(() => ({ transform: [{ rotate: `${-14 + spin.value * 28}deg` }, { scale: 0.92 + spin.value * 0.12 }] }));
  return (
    <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(200)} style={styles.wrap} pointerEvents="auto"
      accessibilityRole="progressbar" accessibilityLabel={`Make it for me: ${step}`} accessibilityLiveRegion="polite">
      <View style={[styles.card, glass(t), lift(t, 2)]}>
        <Animated.View style={[styles.icon, { backgroundColor: t.accent }, wand]}>
          <Wand size={20} color={t.onAccent} strokeWidth={2.4} />
        </Animated.View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.kicker, { color: t.muted }]}>MAKING IT FOR YOU</Text>
          <Text style={[styles.step, { color: t.ink }]} numberOfLines={2}>{step}…</Text>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: radius.lg, paddingVertical: 16, paddingHorizontal: 18, alignSelf: 'stretch' },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  kicker: { ...font.bold, fontSize: 11, letterSpacing: 1.2 },
  step: { ...font.bold, fontSize: 16, letterSpacing: -0.3, marginTop: 2 },
});
