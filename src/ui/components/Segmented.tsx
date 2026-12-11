import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { colors, fonts, radius, springs } from '../theme';

/** Segmented control with a pill that springs to the chosen option. */
export function Segmented<T extends string>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (id: T) => void }) {
  const [w, setW] = useState(0);
  const seg = w / options.length;
  const i = Math.max(0, options.findIndex((o) => o.id === value));
  const pill = useAnimatedStyle(() => ({ width: seg - 6, transform: [{ translateX: withSpring(i * seg + 3, springs.snappy) }] }), [seg, i]);
  return (
    <View style={styles.wrap} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && <Animated.View style={[styles.pill, pill]} />}
      {options.map((o) => (
        <Pressable key={o.id} style={styles.opt} onPress={() => onChange(o.id)} accessibilityRole="button" accessibilityState={{ selected: o.id === value }}>
          <Text style={[styles.label, o.id === value && styles.on]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', height: 38, borderRadius: radius.pill, backgroundColor: 'rgba(27,21,48,0.06)', alignItems: 'center' },
  pill: {
    position: 'absolute', left: 0, top: 3, bottom: 3, borderRadius: radius.pill, backgroundColor: colors.white,
    shadowColor: '#2A1E5C', shadowOpacity: 0.14, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 3,
  },
  opt: { flex: 1, height: '100%', alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: fonts.semibold, fontSize: 13, color: colors.muted },
  on: { color: colors.ink },
});
