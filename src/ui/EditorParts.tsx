import { Check, Sparkles, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, FadeOutDown, ZoomIn } from 'react-native-reanimated';
import { PressableScale } from './components/PressableScale';
import { font, glass, lift, radius, springs, useTheme } from './theme';

const pop = ZoomIn.springify().damping(springs.bouncy.damping).stiffness(springs.bouncy.stiffness);

export interface DockAction {
  label: string;
  Icon: LucideIcon;
  on: () => void;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
  accent?: boolean;
}

/**
 * One floating frosted dock. Its tools swap with a soft cross-fade: canvas tools when nothing
 * is selected, photo actions when a photo is. The assistant stays as the accent circle.
 */
export function Dock({ mode, actions, onAsk }: { mode: string; actions: DockAction[]; onAsk: () => void }) {
  const t = useTheme();
  return (
    <View style={[styles.dock, glass(t, 28), lift(t, 2)]}>
      <Animated.View key={mode} entering={FadeIn.duration(220)} exiting={FadeOut.duration(120)} style={styles.tools}>
        {actions.map(({ label, Icon, on, active, danger }, i) => (
          <Animated.View key={label} entering={FadeInDown.delay(30 * i).springify().damping(springs.snappy.damping)}>
            <PressableScale onPress={on} style={styles.tool} accessibilityRole="button" accessibilityLabel={label}>
              <View style={[styles.toolChip, { backgroundColor: active ? t.primary : danger ? dangerTint(t.mode) : t.well }]}>
                <Icon size={20} color={active ? t.onPrimary : danger ? t.danger : t.ink} strokeWidth={1.8} />
              </View>
              <Text style={[styles.toolLabel, { color: danger ? t.danger : t.muted }]} numberOfLines={1}>{label}</Text>
            </PressableScale>
          </Animated.View>
        ))}
      </Animated.View>
      <PressableScale onPress={onAsk} haptic="medium" pressedScale={0.92} style={[styles.ask, { backgroundColor: t.accent }]} accessibilityRole="button" accessibilityLabel="Ask AI">
        <Sparkles size={24} color={t.onAccent} strokeWidth={2.1} />
      </PressableScale>
    </View>
  );
}

const dangerTint = (m: 'light' | 'dark') => (m === 'light' ? '#FCECEC' : 'rgba(255,99,105,0.14)');

/**
 * V3: a two-row tool grid on a panel with a rounded top, like a video editor's toolbar.
 * The top row is the canvas, the bottom row acts on the selected photo and dims without one.
 */
export function ToolGrid({ rows, bottomInset }: { rows: DockAction[][]; bottomInset: number }) {
  const t = useTheme();
  return (
    <View style={[styles.grid, { backgroundColor: t.card, paddingBottom: Math.max(bottomInset, 12) + 4 }, lift(t, 2)]}>
      {rows.map((row, r) => (
        <View key={r} style={[styles.gridRow, r > 0 && { borderTopWidth: 1, borderColor: t.line }]}>
          {row.map(({ label, Icon, on, active, danger, disabled, accent }) => (
            <PressableScale key={label} onPress={on} disabled={disabled} style={styles.gridItem} accessibilityRole="button" accessibilityLabel={label}>
              <View style={[styles.gridChip, accent ? { backgroundColor: t.accent } : active ? { backgroundColor: t.primary } : null]}>
                <Icon size={21} color={accent ? t.onAccent : active ? t.onPrimary : danger ? t.danger : t.ink} strokeWidth={1.9} />
              </View>
              <Text style={[styles.gridLabel, { color: accent ? t.accent : danger ? t.danger : t.muted }]} numberOfLines={1}>{label}</Text>
            </PressableScale>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Canvas colour swatches in a card that springs up from the dock. */
export function ColourCard({ value, onPick }: { value: string; onPick: (c: string) => void }) {
  const t = useTheme();
  return (
    <Animated.View entering={pop} exiting={FadeOutDown.duration(150)} style={[styles.colour, glass(t, 28), lift(t, 2)]}>
      <Text style={[styles.cardTitle, { color: t.ink }]}>Canvas colour</Text>
      <View style={styles.swatches}>
        {t.swatches.map((c) => (
          <PressableScale key={c} onPress={() => onPick(c)} accessibilityRole="button" accessibilityState={{ selected: c.toLowerCase() === value.toLowerCase() }} accessibilityLabel={`Background ${c}`}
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
  dock: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, padding: 8, paddingLeft: 12, alignSelf: 'center' },
  tools: { flexDirection: 'row' },
  tool: { width: 58, alignItems: 'center' },
  toolChip: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  toolLabel: { ...font.semibold, fontSize: 10.5, marginTop: 4 },
  ask: { width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  grid: { borderTopLeftRadius: 30, borderTopRightRadius: 30, paddingTop: 8, paddingHorizontal: 10 },
  gridRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  gridItem: { flex: 1, alignItems: 'center' },
  gridChip: { width: 44, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  gridLabel: { ...font.semibold, fontSize: 10.5, marginTop: 3 },
  colour: { position: 'absolute', bottom: 12, alignSelf: 'center', borderRadius: radius.lg, padding: 16, width: 300 },
  cardTitle: { ...font.bold, fontSize: 14, letterSpacing: -0.2, marginBottom: 12 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sw: { width: 56, height: 40, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
