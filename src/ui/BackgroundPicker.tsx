import { Check } from 'lucide-react-native';
import { StyleSheet } from 'react-native';
import Animated, { FadeOutDown, ZoomIn } from 'react-native-reanimated';
import { Glass } from './components/Glass';
import { PressableScale } from './components/PressableScale';
import { backgroundSwatches, colors, shadow, springs } from './theme';

/** Popover of soft background colours, springing up from the dock. */
export function BackgroundPicker({ value, onPick }: { value: string; onPick: (c: string) => void }) {
  return (
    <Animated.View
      entering={ZoomIn.springify().damping(springs.bouncy.damping).stiffness(springs.bouncy.stiffness)}
      exiting={FadeOutDown.duration(150)}
      style={styles.wrap}
    >
      <Glass strong style={styles.card}>
        {backgroundSwatches.map((c) => (
          <PressableScale key={c} onPress={() => onPick(c)} style={[styles.sw, { backgroundColor: c }]} accessibilityRole="button" accessibilityLabel={`Background ${c}`}>
            {c.toLowerCase() === value.toLowerCase() && <Check size={16} color={c === '#1B1530' ? colors.white : colors.ink} strokeWidth={3} />}
          </PressableScale>
        ))}
      </Glass>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', bottom: 10, right: 16, borderRadius: 22, ...shadow.float },
  card: { flexDirection: 'row', flexWrap: 'wrap', width: 196, gap: 10, padding: 12, borderRadius: 22 },
  sw: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: 'rgba(27,21,48,0.1)', alignItems: 'center', justifyContent: 'center' },
});

