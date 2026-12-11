import { BringToFront, Copy, Replace, SendToBack, Trash2 } from 'lucide-react-native';
import { StyleSheet, Text } from 'react-native';
import Animated, { FadeOutDown, ZoomIn } from 'react-native-reanimated';
import { Glass } from './components/Glass';
import { PressableScale } from './components/PressableScale';
import { colors, fonts, shadow, springs } from './theme';

interface Props {
  onReplace: () => void;
  onDuplicate: () => void;
  onFront: () => void;
  onBack: () => void;
  onDelete: () => void;
}

/** Floating glass bar of actions for the selected frame. Springs in on selection. */
export function SelectionBar(p: Props) {
  const items = [
    { label: 'Replace', Icon: Replace, on: p.onReplace },
    { label: 'Duplicate', Icon: Copy, on: p.onDuplicate },
    { label: 'Front', Icon: BringToFront, on: p.onFront },
    { label: 'Back', Icon: SendToBack, on: p.onBack },
    { label: 'Delete', Icon: Trash2, on: p.onDelete, danger: true },
  ];
  return (
    <Animated.View
      entering={ZoomIn.springify().damping(springs.bouncy.damping).stiffness(springs.bouncy.stiffness)}
      exiting={FadeOutDown.duration(160)}
      style={styles.wrap}
    >
      <Glass strong style={styles.bar}>
        {items.map(({ label, Icon, on, danger }) => (
          <PressableScale key={label} onPress={on} style={styles.item} accessibilityRole="button" accessibilityLabel={label}>
            <Icon size={19} color={danger ? colors.danger : colors.ink} strokeWidth={2} />
            <Text style={[styles.label, danger && { color: colors.danger }]}>{label}</Text>
          </PressableScale>
        ))}
      </Glass>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', bottom: 10, alignSelf: 'center', borderRadius: 22, ...shadow.float },
  bar: { flexDirection: 'row', borderRadius: 22, paddingHorizontal: 6, paddingVertical: 6 },
  item: { width: 62, height: 50, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 16 },
  label: { fontFamily: fonts.semibold, fontSize: 10.5, color: colors.inkSoft },
});

