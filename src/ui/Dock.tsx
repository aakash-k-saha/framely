import { Images, LayoutGrid, Palette, Sparkles, Type, WandSparkles } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { AiOrb } from './components/AiOrb';
import { Glass } from './components/Glass';
import { PressableScale } from './components/PressableScale';
import { colors, fonts, radius, shadow } from './theme';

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
    { label: 'Photos', Icon: Images, on: onPhotos },
    { label: 'Samples', Icon: WandSparkles, on: onSample },
    { label: 'Layouts', Icon: LayoutGrid, soon: true },
    { label: 'Text', Icon: Type, soon: true },
    { label: 'Colour', Icon: Palette, on: onBackground, active: backgroundOpen },
  ];

  return (
    <View style={styles.wrap}>
      <View style={styles.lift}>
      <Glass style={styles.dock} intensity={50}>
        <View style={styles.tools}>
          {tools.map(({ label, Icon, on, soon, active }) => (
            <PressableScale key={label} onPress={on} disabled={soon} style={styles.tool} accessibilityRole="button" accessibilityLabel={label}>
              <View style={[styles.toolIcon, active && { backgroundColor: colors.ink }]}>
                <Icon size={21} color={active ? colors.white : colors.ink} strokeWidth={1.9} />
              </View>
              <Text style={styles.toolLabel}>{label}</Text>
              {soon && <Text style={styles.soon}>Soon</Text>}
            </PressableScale>
          ))}
        </View>
        <PressableScale onPress={onAsk} pressedScale={0.97} haptic="medium" style={styles.askOuter} accessibilityRole="button" accessibilityLabel="Ask Framely">
          <View style={styles.askInner}>
            <AiOrb size={28}>
              <Sparkles size={15} color={colors.white} strokeWidth={2.2} />
            </AiOrb>
            <Text style={styles.askText}>Ask Framely to edit…</Text>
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
  toolIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' },
  toolLabel: { ...fonts.semibold, fontSize: 11.5, color: colors.inkSoft },
  soon: { position: 'absolute', top: -6, right: 0, ...fonts.bold, fontSize: 9, color: colors.white, backgroundColor: colors.muted, borderRadius: 8, paddingHorizontal: 5, paddingVertical: 1, overflow: 'hidden' },
  askOuter: { height: 50, borderRadius: radius.pill, backgroundColor: colors.white, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  askInner: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 10 },
  askText: { ...fonts.medium, fontSize: 15, color: colors.muted },
});
