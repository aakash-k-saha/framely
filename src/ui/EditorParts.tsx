import { BringToFront, Check, Copy, Images, Palette, Ratio, Replace, SendToBack, Sparkles, Trash2, WandSparkles } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeOutDown, ZoomIn } from 'react-native-reanimated';
import { PressableScale } from './components/PressableScale';
import { font, lift, radius, springs, useTheme } from './theme';

const pop = ZoomIn.springify().damping(springs.bouncy.damping).stiffness(springs.bouncy.stiffness);

/** Floating pill dock: tools on the left, the assistant as the accent circle on the right. */
export function Dock({ onPhotos, onSample, onSize, onColour, onAsk, colourOpen }: {
  onPhotos: () => void; onSample: () => void; onSize: () => void; onColour: () => void; onAsk: () => void; colourOpen: boolean;
}) {
  const t = useTheme();
  const tools = [
    { label: 'Photos', Icon: Images, on: onPhotos },
    { label: 'Samples', Icon: WandSparkles, on: onSample },
    { label: 'Size', Icon: Ratio, on: onSize },
    { label: 'Colour', Icon: Palette, on: onColour, active: colourOpen },
  ];
  return (
    <View style={[styles.dock, { backgroundColor: t.card }, lift(t, 2)]}>
      {tools.map(({ label, Icon, on, active }) => (
        <PressableScale key={label} onPress={on} style={styles.tool} accessibilityRole="button" accessibilityLabel={label}>
          <View style={[styles.toolIcon, active && { backgroundColor: t.primary }]}>
            <Icon size={21} color={active ? t.onPrimary : t.ink} strokeWidth={1.9} />
          </View>
          <Text style={[styles.toolLabel, { color: t.muted }]}>{label}</Text>
        </PressableScale>
      ))}
      <PressableScale onPress={onAsk} haptic="medium" pressedScale={0.92} style={[styles.ask, { backgroundColor: t.accent }]} accessibilityRole="button" accessibilityLabel="Ask AI">
        <Sparkles size={24} color={t.onAccent} strokeWidth={2.1} />
      </PressableScale>
    </View>
  );
}

/** Actions for the selected photo, in a white pill that springs in above the dock. */
export function SelectionBar(p: { onReplace: () => void; onDuplicate: () => void; onFront: () => void; onBack: () => void; onDelete: () => void }) {
  const t = useTheme();
  const items = [
    { label: 'Replace', Icon: Replace, on: p.onReplace },
    { label: 'Duplicate', Icon: Copy, on: p.onDuplicate },
    { label: 'Forward', Icon: BringToFront, on: p.onFront },
    { label: 'Back', Icon: SendToBack, on: p.onBack },
    { label: 'Delete', Icon: Trash2, on: p.onDelete, danger: true },
  ];
  return (
    <Animated.View entering={pop} exiting={FadeOutDown.duration(150)} style={[styles.selWrap, { backgroundColor: t.card }, lift(t, 2)]}>
      {items.map(({ label, Icon, on, danger }) => (
        <PressableScale key={label} onPress={on} style={styles.selItem} accessibilityRole="button" accessibilityLabel={label}>
          <Icon size={19} color={danger ? t.danger : t.ink} strokeWidth={1.9} />
          <Text style={[styles.selLabel, { color: danger ? t.danger : t.inkSoft }]}>{label}</Text>
        </PressableScale>
      ))}
    </Animated.View>
  );
}

/** Canvas colour swatches in a card that springs up from the dock. */
export function ColourCard({ value, onPick }: { value: string; onPick: (c: string) => void }) {
  const t = useTheme();
  return (
    <Animated.View entering={pop} exiting={FadeOutDown.duration(150)} style={[styles.colour, { backgroundColor: t.card }, lift(t, 2)]}>
      <Text style={[styles.cardTitle, { color: t.ink }]}>Canvas colour</Text>
      <View style={styles.swatches}>
        {t.swatches.map((c) => (
          <PressableScale key={c} onPress={() => onPick(c)} accessibilityRole="button" accessibilityLabel={`Background ${c}`}
            style={[styles.sw, { backgroundColor: c, borderColor: t.line }, c.toLowerCase() === value.toLowerCase() && { borderColor: t.ink, borderWidth: 2 }]}>
            {c.toLowerCase() === value.toLowerCase() && <Check size={15} color={isLight(c) ? '#141416' : '#FFFFFF'} strokeWidth={3} />}
          </PressableScale>
        ))}
      </View>
    </Animated.View>
  );
}

function isLight(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 140;
}

const styles = StyleSheet.create({
  dock: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, padding: 6, paddingLeft: 10, gap: 2, alignSelf: 'center' },
  tool: { width: 64, alignItems: 'center', paddingVertical: 4 },
  toolIcon: { width: 40, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  toolLabel: { ...font.semibold, fontSize: 10.5, marginTop: 1 },
  ask: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginLeft: 6 },
  selWrap: { position: 'absolute', bottom: 12, alignSelf: 'center', flexDirection: 'row', borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 6 },
  selItem: { width: 62, height: 50, alignItems: 'center', justifyContent: 'center', gap: 3 },
  selLabel: { ...font.semibold, fontSize: 10.5 },
  colour: { position: 'absolute', bottom: 12, alignSelf: 'center', borderRadius: radius.lg, padding: 16, width: 300 },
  cardTitle: { ...font.bold, fontSize: 14, letterSpacing: -0.2, marginBottom: 12 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sw: { width: 56, height: 40, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
