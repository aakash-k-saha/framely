import { Aperture, ArrowRight, ArrowUpRight, Moon, Plus, Sun } from 'lucide-react-native';
import { useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInRight } from 'react-native-reanimated';
import { ratioLabel, templateFormats, type Project } from '../core';
import { IconButton } from './components/IconButton';
import { Pill } from './components/Pill';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { DesignThumb } from './DesignThumb';
import { SizePicker, type Size } from './SizePicker';
import { samplePhoto } from './samples';
import { font, glass, lift, photoGlass, radius, springs, type, useTheme, useThemeToggle } from './theme';

const PAD = 20;
const enter = (i: number) => FadeInDown.delay(70 * i).springify().damping(springs.soft.damping).stiffness(springs.soft.stiffness);

export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function HomeScreen({ designs, onOpen, onCreate, insets, photoHeader = false }: {
  designs: Project[]; onOpen: (id: string) => void; onCreate: (s: Size) => void; insets: { top: number; bottom: number }; photoHeader?: boolean;
}) {
  const t = useTheme();
  const toggle = useThemeToggle();
  const [width, setWidth] = useState(428);
  const [newOpen, setNewOpen] = useState(false);
  const [size, setSize] = useState<Size>({ width: 1080, height: 1350 });
  const [hero, ...rest] = designs;
  const inner = width - PAD * 2;
  const starts = [
    { ...templateFormats().find((f) => f.id === 'portrait')!, label: 'Post' },
    { ...templateFormats().find((f) => f.id === 'square')!, label: 'Square' },
    { ...templateFormats().find((f) => f.id === 'story')!, label: 'Story' },
  ];

  return (
    <View style={[styles.root, { backgroundColor: t.bg }]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <ScrollView contentContainerStyle={{ paddingTop: photoHeader ? 0 : insets.top + 12, paddingBottom: insets.bottom + 120 }} showsVerticalScrollIndicator={false}>
        {photoHeader ? (
          <PhotoHeader designs={designs} topInset={insets.top} onToggle={toggle} />
        ) : (
          <>
        <Animated.View entering={enter(0)} style={[styles.header, { paddingHorizontal: PAD }]}>
          <Text style={[styles.hello, { color: t.muted }]}>{greeting()}</Text>
          <IconButton icon={t.mode === 'light' ? Moon : Sun} label={t.mode === 'light' ? 'Dark mode' : 'Light mode'} onPress={toggle} />
        </Animated.View>

        <Animated.View entering={enter(1)} style={{ paddingHorizontal: PAD, marginBottom: 24 }}>
          <Text style={[type.display, { color: t.ink }]}>Frame your</Text>
          <Text style={[type.displayLight, { color: t.muted }]}>best moments.</Text>
        </Animated.View>

          </>
        )}

        {hero && (
          <Animated.View entering={enter(2)} style={{ paddingHorizontal: PAD }}>
            <PressableScale onPress={() => onOpen(hero.id)} pressedScale={0.98} accessibilityRole="button" accessibilityLabel={`Continue ${hero.name}`}
              style={[styles.hero, { height: inner * 1.08 }, lift(t, 2)]}>
              <DesignThumb project={hero} maxW={inner} maxH={inner * 1.08} fit="cover" />
              <View style={[styles.heroChip, glass(t, 16)]}>
                <Text style={[styles.heroChipText, { color: t.ink }]}>Continue editing</Text>
              </View>
              <View style={[styles.heroPanel, glass(t)]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.heroTitle, { color: t.ink }]} numberOfLines={1}>{hero.name}</Text>
                  <Text style={[styles.heroMeta, { color: t.muted }]}>{ratioLabel(hero.width, hero.height)}  ·  {hero.frames.length} {hero.frames.length === 1 ? 'photo' : 'photos'}</Text>
                </View>
                <View style={[styles.heroGo, { backgroundColor: t.primary }]}>
                  <ArrowUpRight size={22} color={t.onPrimary} strokeWidth={2.2} />
                </View>
              </View>
            </PressableScale>
          </Animated.View>
        )}

        <Animated.View entering={enter(3)} style={[styles.sectionRow, { paddingHorizontal: PAD }]}>
          <Text style={[type.section, { color: t.ink }]}>Start new</Text>
          <PressableScale onPress={() => setNewOpen(true)} accessibilityRole="button" accessibilityLabel="All sizes">
            <Text style={[styles.link, { color: t.muted }]}>All sizes</Text>
          </PressableScale>
        </Animated.View>
        <Animated.View entering={enter(4)} style={[styles.starts, { paddingHorizontal: PAD }]}>
          {starts.map((p) => (
            <PressableScale key={p.id} onPress={() => onCreate({ width: p.width, height: p.height })} pressedScale={0.95}
              style={[styles.start, { backgroundColor: t.card }, lift(t)]} accessibilityRole="button" accessibilityLabel={`New ${p.label}`}>
              <View style={[styles.startChip, { backgroundColor: t.well }]}>
                <View style={[styles.startShape, { borderColor: t.ink, width: p.width >= p.height ? 22 : (22 * p.width) / p.height, height: p.height >= p.width ? 22 : (22 * p.height) / p.width }]} />
              </View>
              <Text style={[styles.startLabel, { color: t.ink }]}>{p.label}</Text>
              <Text style={[styles.startMeta, { color: t.muted }]}>{ratioLabel(p.width, p.height)}</Text>
            </PressableScale>
          ))}
          <PressableScale onPress={() => setNewOpen(true)} pressedScale={0.95} style={[styles.start, { backgroundColor: t.primary }, lift(t)]} accessibilityRole="button" accessibilityLabel="Custom size">
            <View style={[styles.startChip, { backgroundColor: t.accent }]}>
              <Plus size={20} color={t.onAccent} strokeWidth={2.4} />
            </View>
            <Text style={[styles.startLabel, { color: t.onPrimary }]}>Custom</Text>
            <Text style={[styles.startMeta, { color: t.onPrimary, opacity: 0.55 }]}>Any size</Text>
          </PressableScale>
        </Animated.View>

        {rest.length > 0 && (
          <>
            <Animated.View entering={enter(5)} style={[styles.sectionRow, { paddingHorizontal: PAD }]}>
              <Text style={[type.section, { color: t.ink }]}>Recent</Text>
              <Text style={[styles.link, { color: t.muted }]}>{designs.length} designs</Text>
            </Animated.View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: PAD, gap: 14, paddingBottom: 24 }}
              snapToInterval={214} decelerationRate="fast">
              {rest.map((d, i) => (
                <Animated.View key={d.id} entering={FadeInRight.delay(380 + 80 * i).springify().damping(springs.soft.damping)}>
                  <PressableScale onPress={() => onOpen(d.id)} pressedScale={0.97} style={[styles.card, lift(t)]} accessibilityRole="button" accessibilityLabel={`Open ${d.name}`}>
                    <DesignThumb project={d} maxW={200} maxH={260} fit="cover" />
                    <View style={[styles.cardRatio, glass(t, 12)]}>
                      <Text style={[styles.cardRatioText, { color: t.ink }]}>{ratioLabel(d.width, d.height)}</Text>
                    </View>
                    <View style={[styles.cardPanel, glass(t)]}>
                      <Text style={[styles.cardTitle, { color: t.ink }]} numberOfLines={1}>{d.name}</Text>
                      <Text style={[styles.cardMeta, { color: t.muted }]}>{d.frames.length} {d.frames.length === 1 ? 'photo' : 'photos'}</Text>
                    </View>
                  </PressableScale>
                </Animated.View>
              ))}
            </ScrollView>
          </>
        )}
      </ScrollView>

      <View style={[styles.cta, { bottom: insets.bottom + 12, left: PAD, right: PAD }]} pointerEvents="box-none">
        <Pill label="New design" icon={Plus} onPress={() => setNewOpen(true)} style={lift(t, 2)} />
      </View>

      <Sheet open={newOpen} onClose={() => setNewOpen(false)} bottomInset={insets.bottom}>
        <Text style={[type.title, { color: t.ink }]}>New design</Text>
        <Text style={[styles.sheetSub, { color: t.muted }]}>Choose a size. You can change it any time.</Text>
        <SizePicker value={size} onChange={setSize} />
        <Pill label="Create design" icon={ArrowRight} style={{ marginTop: 20 }} onPress={() => { setNewOpen(false); onCreate(size); }} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  hello: { ...font.semibold, fontSize: 15 },
  hero: { borderRadius: radius.xl, overflow: 'hidden', marginBottom: 32 },
  heroChip: { position: 'absolute', top: 14, left: 14, borderRadius: radius.pill, paddingHorizontal: 12, height: 30, justifyContent: 'center' },
  heroChipText: { ...font.bold, fontSize: 12 },
  heroPanel: { position: 'absolute', left: 10, right: 10, bottom: 10, borderRadius: 24, padding: 10, paddingLeft: 18, flexDirection: 'row', alignItems: 'center' },
  heroTitle: { ...font.heavy, fontSize: 20, letterSpacing: -0.6 },
  heroMeta: { ...font.medium, fontSize: 13, marginTop: 2 },
  heroGo: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 14 },
  link: { ...font.semibold, fontSize: 13 },
  starts: { flexDirection: 'row', gap: 10, marginBottom: 32 },
  start: { flex: 1, borderRadius: 24, paddingVertical: 14, alignItems: 'center' },
  startChip: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  startShape: { borderWidth: 1.8, borderRadius: 4 },
  startLabel: { ...font.bold, fontSize: 13, letterSpacing: -0.2 },
  startMeta: { ...font.medium, fontSize: 11, marginTop: 1 },
  card: { width: 200, height: 260, borderRadius: 28, overflow: 'hidden' },
  cardRatio: { position: 'absolute', top: 10, left: 10, borderRadius: radius.pill, paddingHorizontal: 10, height: 26, justifyContent: 'center' },
  cardRatioText: { ...font.bold, fontSize: 11 },
  cardPanel: { position: 'absolute', left: 8, right: 8, bottom: 8, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10 },
  cardTitle: { ...font.bold, fontSize: 15, letterSpacing: -0.3 },
  cardMeta: { ...font.medium, fontSize: 12, marginTop: 1 },
  cta: { position: 'absolute' },
  sheetSub: { ...font.medium, fontSize: 14, marginTop: 4, marginBottom: 18 },
});

/** V2: a full-bleed photo header with glass controls, a white display heading and stat chips. */
function PhotoHeader({ designs, topInset, onToggle }: { designs: Project[]; topInset: number; onToggle: () => void }) {
  const t = useTheme();
  const photos = designs.reduce((n, d) => n + d.frames.length, 0);
  return (
    <Animated.View entering={FadeIn.duration(500)} style={[ph.wrap, { paddingTop: topInset + 8 }]}>
      <Image source={{ uri: samplePhoto('blossom').uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(12,12,14,0.32)' }]} />
      <View style={ph.top}>
        <View style={[ph.brand, photoGlass()]}>
          <View style={[ph.mark, { backgroundColor: t.accent }]}><Aperture size={16} color={t.onAccent} strokeWidth={2.4} /></View>
          <View>
            <Text style={ph.hello}>{greeting()}</Text>
            <Text style={ph.studio}>Your studio</Text>
          </View>
        </View>
        <PressableScale onPress={onToggle} style={[ph.round, photoGlass()]} accessibilityRole="button" accessibilityLabel={t.mode === 'light' ? 'Dark mode' : 'Light mode'}>
          {t.mode === 'light' ? <Moon size={19} color="#FFFFFF" strokeWidth={2} /> : <Sun size={19} color="#FFFFFF" strokeWidth={2} />}
        </PressableScale>
      </View>
      <Animated.View entering={enter(1)} style={ph.bottom}>
        <Text style={[type.display, { color: '#FFFFFF' }]}>Frame your</Text>
        <Text style={[type.displayLight, { color: 'rgba(255,255,255,0.78)' }]}>best moments.</Text>
        <View style={ph.chips}>
          {[`${designs.length} designs`, `${photos} photos`, 'Offline'].map((c, i) => (
            <View key={c} style={[ph.chip, i === 2 ? { backgroundColor: t.accent } : photoGlass(12)]}>
              <Text style={[ph.chipText, i === 2 && { color: t.onAccent }]}>{c}</Text>
            </View>
          ))}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const ph = StyleSheet.create({
  wrap: { height: 360, borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: 'hidden', marginBottom: 24, paddingHorizontal: PAD, justifyContent: 'space-between', paddingBottom: 24 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.pill, padding: 6, paddingRight: 16 },
  mark: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  hello: { ...font.medium, fontSize: 11, color: 'rgba(255,255,255,0.75)' },
  studio: { ...font.bold, fontSize: 14, color: '#FFFFFF', letterSpacing: -0.2 },
  round: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  bottom: {},
  chips: { flexDirection: 'row', gap: 8, marginTop: 16 },
  chip: { borderRadius: radius.pill, paddingHorizontal: 14, height: 32, justifyContent: 'center' },
  chipText: { ...font.bold, fontSize: 12, color: '#FFFFFF' },
});
