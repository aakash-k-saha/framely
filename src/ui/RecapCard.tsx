import { ArrowRight, Bell, BellOff, X } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { recapFormat, type Project, type RecapFormat } from '../core';
import { PressableScale } from './components/PressableScale';
import { DesignThumb } from './DesignThumb';
import { font, lift, radius, useTheme } from './theme';

/** Home card: last month's recap is ready. Open it, switch story/post, or turn the monthly reminder off. */
export function RecapCard({ project, month, reminder, onOpen, onFormat, onReminder, onDismiss }: {
  project: Project; month: string; reminder: boolean;
  onOpen: () => void; onFormat: (f: RecapFormat) => void; onReminder: (on: boolean) => void; onDismiss: () => void;
}) {
  const t = useTheme();
  const fmt = recapFormat(project);
  const photos = project.frames.filter((f) => f.photo).length;
  return (
    <View style={[styles.card, { backgroundColor: t.card }, lift(t, 2)]}>
      <PressableScale onPress={onOpen} pressedScale={0.97} accessibilityRole="button" accessibilityLabel={`Open your ${month} recap`} style={styles.main}>
        <View style={[styles.thumb, { backgroundColor: t.well }]}>
          <DesignThumb project={project} maxW={74} maxH={108} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.kicker, { color: t.accent }]}>MONTHLY RECAP</Text>
          <Text style={[styles.title, { color: t.ink }]}>Your {month} in photos</Text>
          <Text style={[styles.body, { color: t.muted }]}>{photos} photos, ready to post. Made on this phone.</Text>
        </View>
        <View style={[styles.go, { backgroundColor: t.accent }]}><ArrowRight size={18} color={t.onAccent} strokeWidth={2.6} /></View>
      </PressableScale>
      <View style={[styles.bar, { borderColor: t.line }]}>
        <View style={[styles.seg, { backgroundColor: t.well }]}>
          {(['story', 'post'] as const).map((f) => {
            const on = f === fmt;
            return (
              <PressableScale key={f} onPress={() => onFormat(f)} pressedScale={0.94} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={f === 'story' ? 'Story size' : 'Post size'}
                style={[styles.segBtn, on && { backgroundColor: t.primary }]}>
                <Text style={[styles.segText, { color: on ? t.onPrimary : t.inkSoft }]}>{f === 'story' ? 'Story 9:16' : 'Post 4:5'}</Text>
              </PressableScale>
            );
          })}
        </View>
        <PressableScale onPress={() => onReminder(!reminder)} pressedScale={0.94} accessibilityRole="button" accessibilityState={{ checked: reminder }}
          accessibilityLabel={reminder ? 'Turn off the monthly reminder' : 'Turn on the monthly reminder'} style={[styles.icon, { backgroundColor: t.well }]}>
          {reminder ? <Bell size={16} color={t.ink} strokeWidth={2.2} /> : <BellOff size={16} color={t.muted} strokeWidth={2.2} />}
        </PressableScale>
        <PressableScale onPress={onDismiss} pressedScale={0.94} accessibilityRole="button" accessibilityLabel="Hide the recap card" style={[styles.icon, { backgroundColor: t.well }]}>
          <X size={16} color={t.muted} strokeWidth={2.4} />
        </PressableScale>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, marginBottom: 12, borderRadius: 28, padding: 14 },
  main: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  thumb: { width: 84, height: 112, borderRadius: 16, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  kicker: { ...font.heavy, fontSize: 11, letterSpacing: 1.4 },
  title: { ...font.heavy, fontSize: 18, letterSpacing: -0.5, marginTop: 2 },
  body: { ...font.medium, fontSize: 12.5, lineHeight: 17, marginTop: 2 },
  go: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, paddingTop: 12, borderTopWidth: 1 },
  seg: { flex: 1, flexDirection: 'row', borderRadius: radius.pill, padding: 3 },
  segBtn: { flex: 1, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  segText: { ...font.bold, fontSize: 12.5 },
  icon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
