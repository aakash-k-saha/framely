import { ArrowRight, Moon, Plus, Sun } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ratioLabel, SIZE_PRESETS, type Project } from '../core';
import { IconButton } from './components/IconButton';
import { Pill } from './components/Pill';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { DesignThumb } from './DesignThumb';
import { SizePicker, type Size } from './SizePicker';
import { font, lift, radius, springs, useTheme, useThemeToggle } from './theme';

export function HomeScreen({ designs, onOpen, onCreate, insets }: {
  designs: Project[]; onOpen: (id: string) => void; onCreate: (s: Size) => void; insets: { top: number; bottom: number };
}) {
  const t = useTheme();
  const toggle = useThemeToggle();
  const [newOpen, setNewOpen] = useState(false);
  const [size, setSize] = useState<Size>({ width: 1080, height: 1350 });
  const photos = designs.reduce((n, d) => n + d.frames.length, 0);
  const quick = SIZE_PRESETS.slice(0, 3);
  const enter = (i: number) => FadeInDown.delay(60 * i).springify().damping(springs.soft.damping).stiffness(springs.soft.stiffness);

  return (
    <View style={[styles.root, { backgroundColor: t.bg }]}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 10, paddingBottom: insets.bottom + 110, paddingHorizontal: 18 }} showsVerticalScrollIndicator={false}>
        <Animated.View entering={enter(0)} style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.kicker, { color: t.muted }]}>Framely</Text>
            <Text style={[styles.h1, { color: t.ink }]}>My designs</Text>
          </View>
          <IconButton icon={t.mode === 'light' ? Moon : Sun} label={t.mode === 'light' ? 'Dark mode' : 'Light mode'} onPress={toggle} />
        </Animated.View>

        <Animated.View entering={enter(1)} style={[styles.hero, { backgroundColor: t.card }, lift(t)]}>
          <View style={styles.heroTop}>
            <View>
              <Text style={[styles.big, { color: t.ink }]}>
                {designs.length}
                <Text style={[styles.bigLight, { color: t.muted }]}> designs</Text>
              </Text>
              <Text style={[styles.heroSub, { color: t.muted }]}>{photos} photos · all on this phone</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: t.accent }]}>
              <Text style={[styles.badgeText, { color: t.onAccent }]}>Offline</Text>
            </View>
          </View>
          <Text style={[styles.label, { color: t.inkSoft }]}>Start with a size</Text>
          <View style={styles.quickRow}>
            {quick.map((p) => (
              <PressableScale key={p.id} onPress={() => onCreate({ width: p.width, height: p.height })} style={[styles.quick, { backgroundColor: t.well }]} accessibilityRole="button" accessibilityLabel={`New ${p.name}`}>
                <View style={[styles.quickShape, { backgroundColor: t.card, width: p.width >= p.height ? 26 : (26 * p.width) / p.height, height: p.height >= p.width ? 26 : (26 * p.height) / p.width }]} />
                <Text style={[styles.quickRatio, { color: t.ink }]}>{p.ratio}</Text>
              </PressableScale>
            ))}
            <PressableScale onPress={() => setNewOpen(true)} style={[styles.quick, { backgroundColor: t.well }]} accessibilityRole="button" accessibilityLabel="More sizes">
              <ArrowRight size={20} color={t.ink} strokeWidth={2} />
              <Text style={[styles.quickRatio, { color: t.ink }]}>More</Text>
            </PressableScale>
          </View>
        </Animated.View>

        <Animated.View entering={enter(2)} style={styles.sectionRow}>
          <Text style={[styles.h2, { color: t.ink }]}>Recent</Text>
          <Text style={[styles.count, { color: t.muted }]}>{designs.length}</Text>
        </Animated.View>

        <View style={styles.grid}>
          {designs.map((d, i) => (
            <Animated.View key={d.id} entering={enter(3 + i)} style={styles.cell}>
              <PressableScale onPress={() => onOpen(d.id)} pressedScale={0.97} style={[styles.card, { backgroundColor: t.card }, lift(t)]} accessibilityRole="button" accessibilityLabel={`Open ${d.name}`}>
                <View style={[styles.thumbWell, { backgroundColor: t.well }]}>
                  <DesignThumb project={d} maxW={130} maxH={150} />
                </View>
                <Text style={[styles.cardTitle, { color: t.ink }]} numberOfLines={1}>{d.name}</Text>
                <View style={styles.metaRow}>
                  <Text style={[styles.cardMeta, { color: t.muted }]}>{ratioLabel(d.width, d.height)} · {d.frames.length} {d.frames.length === 1 ? 'photo' : 'photos'}</Text>
                  {d.sample && <Text style={[styles.sample, { color: t.muted, borderColor: t.line }]}>Sample</Text>}
                </View>
              </PressableScale>
            </Animated.View>
          ))}
        </View>
      </ScrollView>

      <View style={[styles.cta, { bottom: insets.bottom + 14 }]} pointerEvents="box-none">
        <Pill label="New design" icon={Plus} onPress={() => setNewOpen(true)} style={[{ width: '100%' }, lift(t, 2)]} />
      </View>

      <Sheet open={newOpen} onClose={() => setNewOpen(false)} bottomInset={insets.bottom}>
        <Text style={[styles.sheetTitle, { color: t.ink }]}>New design</Text>
        <Text style={[styles.sheetSub, { color: t.muted }]}>Pick a size. You can change it any time.</Text>
        <SizePicker value={size} onChange={setSize} />
        <Pill label="Create design" icon={ArrowRight} style={{ marginTop: 18 }} onPress={() => { setNewOpen(false); onCreate(size); }} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 18 },
  kicker: { ...font.semibold, fontSize: 14, marginBottom: 2 },
  h1: { ...font.heavy, fontSize: 36, letterSpacing: -1.4, lineHeight: 40 },
  hero: { borderRadius: radius.lg, padding: 20, marginBottom: 26 },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 },
  big: { ...font.semibold, fontSize: 44, letterSpacing: -2, lineHeight: 48 },
  bigLight: { ...font.light, fontSize: 22, letterSpacing: -0.5 },
  heroSub: { ...font.medium, fontSize: 13, marginTop: 2 },
  badge: { borderRadius: radius.pill, paddingHorizontal: 12, height: 28, justifyContent: 'center' },
  badgeText: { ...font.bold, fontSize: 12 },
  label: { ...font.bold, fontSize: 13, marginBottom: 10 },
  quickRow: { flexDirection: 'row', gap: 8 },
  quick: { flex: 1, height: 78, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 8 },
  quickShape: { borderRadius: 4 },
  quickRatio: { ...font.bold, fontSize: 13 },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: 12 },
  h2: { ...font.heavy, fontSize: 22, letterSpacing: -0.6 },
  count: { ...font.semibold, fontSize: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cell: { width: '48.3%' },
  card: { borderRadius: radius.lg, padding: 10, paddingBottom: 14 },
  thumbWell: { height: 170, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  cardTitle: { ...font.bold, fontSize: 15, letterSpacing: -0.3, paddingHorizontal: 4 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, marginTop: 2 },
  cardMeta: { ...font.medium, fontSize: 12 },
  sample: { ...font.semibold, fontSize: 10, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 1 },
  cta: { position: 'absolute', left: 18, right: 18 },
  sheetTitle: { ...font.heavy, fontSize: 24, letterSpacing: -0.7 },
  sheetSub: { ...font.medium, fontSize: 14, marginTop: 2, marginBottom: 16 },
});
