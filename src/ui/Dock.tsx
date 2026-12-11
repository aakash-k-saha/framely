import { LinearGradient } from 'expo-linear-gradient';
import { Images, LayoutGrid, Palette, Sparkles, Type, WandSparkles } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming, Easing } from 'react-native-reanimated';
import { useEffect } from 'react';
import { AiOrb } from './components/AiOrb';
import { Glass } from './components/Glass';
import { PressableScale } from './components/PressableScale';
import { aiGradient, colors, fonts, radius, shadow } from './theme';

interface Props {
  onPhotos: () => void;
  onSample: () => void;
  onBackground: () => void;
  onAsk: () => void;
  backgroundOpen: boolean;
}

/** Bottom glass dock: creation tools on top, the "Ask Framely" bar below. */
export function Dock({ onPhotos, onSample, onBackground, onAsk, backgroundOpen }: Props) {
  const tools = [
    { label: 'Photos', Icon: Images, on: onPhotos, tint: colors.accent },
    { label: 'Samples', Icon: WandSparkles, on: onSample, tint: '#E06AA8' },
    { label: 'Layouts', Icon: LayoutGrid, soon: true, tint: '#4AA88F' },
    { label: 'Text', Icon: Type, soon: true, tint: '#4C86E0' },
    { label: 'Colour', Icon: Palette, on: onBackground, tint: '#E3874F', active: backgroundOpen },
  ];

  // A slow shimmer across the AI bar's border, so it reads as alive.
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration: 3200, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [t]);
  const shimmer = useAnimatedStyle(() => ({ transform: [{ translateX: -120 + t.value * 240 }] }));

  return (
    <View style={styles.wrap}>
      <View style={styles.lift}>
      <Glass style={styles.dock} intensity={50}>
        <View style={styles.tools}>
          {tools.map(({ label, Icon, on, soon, tint, active }) => (
            <PressableScale key={label} onPress={on} disabled={soon} style={styles.tool} accessibilityRole="button" accessibilityLabel={label}>
              <View style={[styles.toolIcon, { backgroundColor: `${tint}1A` }, active && { backgroundColor: tint }]}>
                <Icon size={21} color={active ? colors.white : tint} strokeWidth={2.1} />
              </View>
              <Text style={styles.toolLabel}>{label}</Text>
              {soon && <Text style={styles.soon}>Soon</Text>}
            </PressableScale>
          ))}
        </View>
        <PressableScale onPress={onAsk} pressedScale={0.97} haptic="medium" style={styles.askOuter} accessibilityRole="button" accessibilityLabel="Ask Framely">
          <LinearGradient colors={[...aiGradient]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          <Animated.View style={[styles.shine, shimmer]} pointerEvents="none">
            <LinearGradient colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
          </Animated.View>
          <View style={styles.askInner}>
            <AiOrb size={28}>
              <Sparkles size={15} color={colors.white} strokeWidth={2.2} />
            </AiOrb>
            <Text style={styles.askText}>Ask Framely to edit your design…</Text>
          </View>
        </PressableScale>
      </Glass>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 12 },
  lift: { borderRadius: radius.xl, ...shadow.card },
  dock: { borderRadius: radius.xl, padding: 10, paddingTop: 12, gap: 12 },
  tools: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  tool: { alignItems: 'center', gap: 5, width: 62 },
  toolIcon: { width: 46, height: 46, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  toolLabel: { fontFamily: fonts.semibold, fontSize: 11.5, color: colors.inkSoft },
  soon: { position: 'absolute', top: -6, right: 0, fontFamily: fonts.bold, fontSize: 9, color: colors.white, backgroundColor: colors.muted, borderRadius: 8, paddingHorizontal: 5, paddingVertical: 1, overflow: 'hidden' },
  askOuter: { height: 52, borderRadius: radius.pill, padding: 2, overflow: 'hidden' },
  shine: { position: 'absolute', top: 0, bottom: 0, width: 120, left: '50%' },
  askInner: { flex: 1, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.94)', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 10 },
  askText: { fontFamily: fonts.medium, fontSize: 15, color: colors.muted },
});
