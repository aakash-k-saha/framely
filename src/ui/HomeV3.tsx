import { Aperture, ArrowRight, Ellipsis, Flame, Images, LayoutGrid, LayoutTemplate, Moon, Plus, Ratio, Smartphone, Sparkles, Square, Sun, House, UserRound } from './icons';
import { useMemo, useRef, useState } from 'react';
import { release, useContent } from '../data/content';
import { FlatList, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInRight } from 'react-native-reanimated';
import { formatLabel, livePacks, pastPacks, projectFromTemplate, templateFormats, templatesFor, type Photo, type Project, type SlideShape, type TemplateFormat } from '../core';
import { CarouselSheet } from './CarouselSheet';
import { DumpSheet } from './DumpSheet';
import { CardThumb, PackRow } from './PackRow';
import { Pill } from './components/Pill';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { DesignActionsSheet } from './DesignActions';
import { MagicPicker } from './MagicPicker';
import { DesignThumb } from './DesignThumb';
import { greeting } from './HomeScreen';
import { artUri } from './samples';
import { SizePicker, type Size } from './SizePicker';
import { font, glass, lift, photoGlass, radius, springs, type, useTheme, useThemeToggle } from './theme';

const PAD = 20;
const TPL_W = 164;
const enter = (i: number) => FadeInDown.delay(70 * i).springify().damping(springs.soft.damping).stiffness(springs.soft.stiffness);

type Filter = 'all' | 'post' | 'square' | 'story';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'post', label: 'Posts' },
  { id: 'square', label: 'Square' },
  { id: 'story', label: 'Stories' },
];
const matches = (d: Project, f: Filter) =>
  f === 'all' || (f === 'post' && d.height > d.width * 1.1 && d.height < d.width * 1.6) || (f === 'square' && d.width === d.height) || (f === 'story' && d.height >= d.width * 1.6);

/**
 * V3: photo-led home. A full-bleed photo hero with glass controls and an accent CTA, big
 * numerals on a card that overlaps the photo, filter chips, quick tools, photo cards with
 * overlaid titles, and a floating glass nav with a raised centre + button.
 */
export function HomeV3({ designs, onOpen, onCreate, onCreateFrom, onRename, onDuplicate, onDelete, onMagic, onCarousel, onDump, onShareLayout, recap, onAccount, insets }: {
  designs: Project[]; onOpen: (id: string) => void; onCreate: (s: Size) => void; onCreateFrom: (p: Project) => void;
  onMagic: (photos: Photo[]) => void;
  onCarousel: (slides: number, shape: SlideShape) => void;
  onDump: (photos: Photo[], title: string) => void;
  onShareLayout: (id: string) => void;
  /** Last month's recap, while it is offered on Home. */
  recap?: React.ReactNode;
  /** Opens the account sheet (devices, sign out, delete account). */
  onAccount?: () => void;
  onRename: (id: string, name: string) => void; onDuplicate: (id: string) => void; onDelete: (id: string) => void;
  insets: { top: number; bottom: number };
}) {
  const t = useTheme();
  const toggle = useThemeToggle();
  const scroll = useRef<FlatList<Project[]>>(null);
  const [designsY, setDesignsY] = useState(0);
  const [newOpen, setNewOpen] = useState(false);
  const [size, setSize] = useState<Size>({ width: 1080, height: 1350 });
  const [filter, setFilter] = useState<Filter>('all');
  const [tplFormat, setTplFormat] = useState<TemplateFormat>('portrait');
  const [templatesY, setTemplatesY] = useState(0);
  // Trend packs come with the content release; the date decides which show. Read again when a new release arrives.
  const content = useContent();
  const contentVersion = content.status === 'ready' ? content.release.version : 0;
  const trending = useMemo(() => livePacks(), [contentVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const seasonal = useMemo(() => pastPacks(), [contentVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  const formats = templateFormats();
  const sizeOf = (id: TemplateFormat) => formats.find((f) => f.id === id)!;
  const tplList = templatesFor(tplFormat);
  const hero = release().wording.homeHero;
  const [actionsId, setActionsId] = useState<string | null>(null);
  const [magicOpen, setMagicOpen] = useState(false);
  const [carouselOpen, setCarouselOpen] = useState(false);
  const [dumpOpen, setDumpOpen] = useState(false);
  const [dumpPick, setDumpPick] = useState(false);
  const actionsFor = designs.find((d) => d.id === actionsId) ?? null;
  const photos = designs.reduce((n, d) => n + d.frames.length, 0);
  const shown = designs.filter((d) => matches(d, filter));
  // Two cards a row, in a recycled list: only the rows near the screen are drawn (PRD 5.8).
  const rows = useMemo(() => Array.from({ length: Math.ceil(shown.length / 2) }, (_, i) => shown.slice(i * 2, i * 2 + 2)), [shown]);
  const tools = [
    { label: 'Post', sub: '4:5', Icon: Smartphone, size: sizeOf('portrait') },
    { label: 'Square', sub: '1:1', Icon: Square, size: sizeOf('square') },
    { label: 'Story', sub: '9:16', Icon: Ratio, size: sizeOf('story') },
  ];

  return (
    <View style={[styles.root, { backgroundColor: t.bg }]}>
      <FlatList ref={scroll} data={rows} keyExtractor={(r) => r.map((d) => d.id).join('+')} contentContainerStyle={{ paddingBottom: insets.bottom + 130 }} showsVerticalScrollIndicator={false}
        initialNumToRender={4} windowSize={5} removeClippedSubviews
        ListHeaderComponent={<>
        <Animated.View entering={FadeIn.duration(600)} style={[styles.hero, { paddingTop: insets.top + 8 }]}>
          <Image source={{ uri: artUri(hero.art) }} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10,10,12,0.42)' }]} />
          <View style={styles.heroTop}>
            <View style={[styles.brand, photoGlass()]}>
              <View style={[styles.mark, { backgroundColor: t.accent }]}><Aperture size={16} color={t.onAccent} strokeWidth={2.4} /></View>
              <View>
                <Text style={styles.hello}>{greeting()}</Text>
                <Text style={styles.brandName}>Framely</Text>
              </View>
            </View>
            <View style={styles.heroButtons}>
              <PressableScale onPress={toggle} style={[styles.round, photoGlass()]} accessibilityRole="button" accessibilityLabel={t.mode === 'light' ? 'Dark mode' : 'Light mode'}>
                {t.mode === 'light' ? <Moon size={19} color="#FFFFFF" strokeWidth={2} /> : <Sun size={19} color="#FFFFFF" strokeWidth={2} />}
              </PressableScale>
              {onAccount && (
                <PressableScale onPress={onAccount} style={[styles.round, photoGlass()]} accessibilityRole="button" accessibilityLabel="Account">
                  <UserRound size={19} color="#FFFFFF" strokeWidth={2} />
                </PressableScale>
              )}
            </View>
          </View>
          <Animated.View entering={enter(1)}>
            <Text style={[styles.kicker, { color: t.accent }]}>{hero.kicker}</Text>
            <Text style={styles.display}>{hero.line1}</Text>
            <Text style={styles.display}>{hero.line2} <Text style={{ color: t.accent }}>{hero.accent}</Text></Text>
            <Text style={styles.heroSub}>{hero.subtitle}</Text>
            <View style={styles.heroActions}>
              <PressableScale onPress={() => setNewOpen(true)} haptic="medium" pressedScale={0.96} style={[styles.cta, { backgroundColor: t.accent }]} accessibilityRole="button" accessibilityLabel="Start creating">
                <Text style={[styles.ctaText, { color: t.onAccent }]}>Start creating</Text>
                <View style={styles.ctaArrow}><ArrowRight size={16} color={t.accent} strokeWidth={2.6} /></View>
              </PressableScale>
              {designs[0] && (
                <PressableScale onPress={() => onOpen(designs[0].id)} pressedScale={0.96} style={[styles.ghost, photoGlass()]} accessibilityRole="button" accessibilityLabel="Continue last design">
                  <Text style={styles.ghostText}>Continue</Text>
                </PressableScale>
              )}
            </View>
          </Animated.View>
        </Animated.View>

        <Animated.View entering={enter(2)} style={[styles.stats, { backgroundColor: t.card }, lift(t, 2)]}>
          {[
            { n: String(designs.length), l: 'Designs' },
            { n: String(photos), l: 'Photos' },
            { n: '0', l: 'Uploads' },
          ].map((s, i) => (
            <View key={s.l} style={[styles.stat, i > 0 && { borderLeftWidth: 1, borderColor: t.line }]}>
              <Text style={[styles.num, { color: t.ink }]}>{s.n}</Text>
              <Text style={[styles.statLabel, { color: t.muted }]}>{s.l}</Text>
            </View>
          ))}
        </Animated.View>

        {recap ? <Animated.View entering={enter(3)}>{recap}</Animated.View> : null}

        <Animated.View entering={enter(3)}>
          <PressableScale onPress={() => setMagicOpen(true)} haptic="medium" pressedScale={0.97} accessibilityRole="button" accessibilityLabel="Make it for me"
            style={[styles.magic, { backgroundColor: t.mode === 'light' ? '#141416' : '#1E1E22' }, lift(t, 2)]}>
            <View style={styles.magicPics}>
              {(['reddress', 'blossom', 'waterfall'] as const).map((k, i) => (
                <Image key={k} source={{ uri: artUri(k) }} style={[styles.magicPic, { transform: [{ rotate: `${(i - 1) * 8}deg` }], left: i * 22, zIndex: i === 1 ? 2 : 1 }]} />
              ))}
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.magicTop}>
                <Sparkles size={14} color={t.accent} strokeWidth={2.4} />
                <Text style={[styles.magicKicker, { color: t.accent }]}>ONE TAP</Text>
              </View>
              <Text style={styles.magicTitle}>Make it for me</Text>
              <Text style={styles.magicBody}>Pick 5–10 photos. The assistant lays them out and writes the caption.</Text>
            </View>
            <View style={[styles.magicGo, { backgroundColor: t.accent }]}>
              <ArrowRight size={18} color={t.onAccent} strokeWidth={2.6} />
            </View>
          </PressableScale>
        </Animated.View>

        <Animated.View entering={enter(3)} style={styles.pair}>
          <PressableScale onPress={() => setCarouselOpen(true)} pressedScale={0.96} accessibilityRole="button" accessibilityLabel="New seamless carousel"
            style={[styles.feature, { backgroundColor: t.card }, lift(t)]}>
            <View style={styles.art}>
              {[0, 1, 2].map((i) => <View key={i} style={[styles.stripSlide, { left: i * 34, borderColor: t.line, backgroundColor: t.well }]} />)}
              {(['blossom', 'waterfall'] as const).map((k, j) => (
                <Image key={k} source={{ uri: artUri(k) }} style={[styles.stripPic, { left: (j + 1) * 34 - 15, top: j ? 20 : 4, transform: [{ rotate: j ? '5deg' : '-5deg' }] }]} />
              ))}
            </View>
            <Text style={[styles.featureKicker, { color: t.accent }]}>SWIPE-WORTHY</Text>
            <Text style={[styles.featureTitle, { color: t.ink }]}>Seamless carousel</Text>
            <Text style={[styles.featureBody, { color: t.muted }]}>2–10 slides that flow into each other.</Text>
          </PressableScale>
          <PressableScale onPress={() => setDumpOpen(true)} pressedScale={0.96} accessibilityRole="button" accessibilityLabel="New photo dump"
            style={[styles.feature, { backgroundColor: t.card }, lift(t)]}>
            <View style={styles.art}>
              {(['tulips', 'reddress', 'fern', 'portrait'] as const).map((k, i) => (
                <Image key={k} source={{ uri: artUri(k) }} style={[styles.dumpPic, { left: 4 + i * 22, top: i % 2 ? 10 : 2, transform: [{ rotate: `${[-7, 5, -3, 8][i]}deg` }] }]} />
              ))}
            </View>
            <Text style={[styles.featureKicker, { color: t.accent }]}>ONE TAP</Text>
            <Text style={[styles.featureTitle, { color: t.ink }]}>Photo dump</Text>
            <Text style={[styles.featureBody, { color: t.muted }]}>Your weekend in one post.</Text>
          </PressableScale>
        </Animated.View>

        {trending.length > 0 && (
          <Animated.View entering={enter(3)}>
            <View style={styles.sectionRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Flame size={18} color={t.accent} strokeWidth={2.4} />
                <Text style={[type.section, { color: t.ink }]}>Trending</Text>
              </View>
              <Text style={[styles.link, { color: t.muted }]}>Free · new each season</Text>
            </View>
            <PackRow packs={trending} live onUse={(tpl, pack) => onCreateFrom(projectFromTemplate(tpl, pack.name))} />
          </Animated.View>
        )}

        <Animated.View entering={enter(3)} style={styles.sectionRow}>
          <Text style={[type.section, { color: t.ink }]}>Quick start</Text>
          <PressableScale onPress={() => setNewOpen(true)} accessibilityRole="button" accessibilityLabel="All sizes">
            <Text style={[styles.link, { color: t.accent }]}>All sizes</Text>
          </PressableScale>
        </Animated.View>
        <Animated.View entering={enter(4)} style={styles.tools}>
          {tools.map(({ label, sub, Icon, size: s }) => (
            <PressableScale key={label} onPress={() => onCreate({ width: s.width, height: s.height })} pressedScale={0.95}
              style={[styles.tool, { backgroundColor: t.card }, lift(t)]} accessibilityRole="button" accessibilityLabel={`New ${label}`}>
              <View style={[styles.toolChip, { backgroundColor: t.mode === 'light' ? '#FFF0E6' : 'rgba(255,122,48,0.16)' }]}>
                <Icon size={21} color={t.accent} strokeWidth={2} />
              </View>
              <View style={styles.toolText}>
                <Text style={[styles.toolLabel, { color: t.ink }]} numberOfLines={1}>{label}</Text>
                <Text style={[styles.toolSub, { color: t.muted }]} numberOfLines={1}>{sub}</Text>
              </View>
            </PressableScale>
          ))}
          <PressableScale onPress={() => setNewOpen(true)} pressedScale={0.95} style={[styles.tool, { backgroundColor: t.primary }, lift(t)]} accessibilityRole="button" accessibilityLabel="Custom size">
            <View style={[styles.toolChip, { backgroundColor: t.accent }]}>
              <Sparkles size={21} color={t.onAccent} strokeWidth={2} />
            </View>
            <View style={styles.toolText}>
              <Text style={[styles.toolLabel, { color: t.onPrimary }]} numberOfLines={1}>Custom</Text>
              <Text style={[styles.toolSub, { color: t.onPrimary, opacity: 0.55 }]} numberOfLines={1}>Any size</Text>
            </View>
          </PressableScale>
        </Animated.View>

        <View onLayout={(e) => setTemplatesY(e.nativeEvent.layout.y)}>
          <Animated.View entering={enter(5)} style={styles.sectionRow}>
            <Text style={[type.section, { color: t.ink }]}>Templates</Text>
            <Text style={[styles.link, { color: t.muted }]}>{tplList.length} layouts</Text>
          </Animated.View>
          <View style={[styles.chips, { flexDirection: 'row' }]}>
            {formats.map((f) => {
              const on = f.id === tplFormat;
              return (
                <PressableScale accessibilityState={{ selected: on }} key={f.id} onPress={() => setTplFormat(f.id)} pressedScale={0.94} accessibilityRole="button" accessibilityLabel={`${f.label} templates`}
                  style={[styles.chip, on ? { backgroundColor: t.primary } : { backgroundColor: t.card, borderColor: t.line, borderWidth: 1 }]}>
                  <Text style={[styles.chipText, { color: on ? t.onPrimary : t.inkSoft }]}>{f.label}</Text>
                </PressableScale>
              );
            })}
          </View>
          <ScrollView key={tplFormat} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tplRow}>
            {tplList.map((tpl, i) => (
              <Animated.View key={tpl.id} entering={FadeInRight.delay(Math.min(i, 5) * 60).springify().damping(springs.soft.damping)}>
                <PressableScale onPress={() => onCreateFrom(projectFromTemplate(tpl))} pressedScale={0.96} accessibilityRole="button" accessibilityLabel={`Use template ${tpl.name}`}
                  style={[styles.tplCard, { width: TPL_W, backgroundColor: t.card }, lift(t)]}>
                  <CardThumb tpl={tpl} cardW={TPL_W} offset={i * 2} />
                  <Text style={[styles.tplName, { color: t.ink }]} numberOfLines={1}>{tpl.name}</Text>
                  <Text style={[styles.tplMeta, { color: t.muted }]}>{tpl.slots.length} {tpl.slots.length === 1 ? 'photo' : 'photos'}{tpl.texts.length ? ' · title' : ''}</Text>
                </PressableScale>
              </Animated.View>
            ))}
          </ScrollView>
          {seasonal.length > 0 && (
            <>
              <View style={styles.sectionRow}>
                <Text style={[type.section, { color: t.ink }]}>Seasonal</Text>
                <Text style={[styles.link, { color: t.muted }]}>Past packs, still free</Text>
              </View>
              <PackRow packs={seasonal} live={false} onUse={(tpl, pack) => onCreateFrom(projectFromTemplate(tpl, pack.name))} />
            </>
          )}
        </View>

        <View onLayout={(e) => setDesignsY(e.nativeEvent.layout.y)}>
          <Animated.View entering={enter(5)} style={styles.sectionRow}>
            <Text style={[type.section, { color: t.ink }]}>Your designs</Text>
            <Text style={[styles.link, { color: t.muted }]}>{shown.length} of {designs.length}</Text>
          </Animated.View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {FILTERS.map((f) => {
              const on = f.id === filter;
              return (
                <PressableScale accessibilityState={{ selected: on }} key={f.id} onPress={() => setFilter(f.id)} pressedScale={0.94} accessibilityRole="button" accessibilityLabel={`Show ${f.label}`}
                  style={[styles.chip, on ? { backgroundColor: t.accent } : { backgroundColor: t.card, borderColor: t.line, borderWidth: 1 }]}>
                  <Text style={[styles.chipText, { color: on ? t.onAccent : t.inkSoft }]}>{f.label}</Text>
                </PressableScale>
              );
            })}
          </ScrollView>
        </View>
        </>}
        renderItem={({ item: row, index: r }) => (
          <View style={styles.grid}>
            {row.map((d, j) => (
              <Animated.View key={d.id} entering={r < 3 ? FadeInRight.delay(80 * (r * 2 + j)).springify().damping(springs.soft.damping) : undefined} style={styles.cell}>
                <PressableScale onPress={() => onOpen(d.id)} onLongPress={() => setActionsId(d.id)} delayLongPress={350} pressedScale={0.97} style={[styles.card, lift(t)]} accessibilityRole="button" accessibilityLabel={`Open ${d.name}`}
                  accessibilityHint="Long press for rename, duplicate and delete">
                  <DesignThumb project={d} maxW={185} maxH={218} fit="cover" />
                  <View style={[styles.cardRatio, photoGlass(12)]}>
                    <Text style={styles.cardRatioText}>{formatLabel(d)}</Text>
                  </View>
                  <PressableScale onPress={() => setActionsId(d.id)} hitSlop={8} pressedScale={0.88} style={[styles.cardMore, photoGlass(15)]} accessibilityRole="button" accessibilityLabel={`More for ${d.name}`}>
                    <Ellipsis size={16} color="#FFFFFF" strokeWidth={2.6} />
                  </PressableScale>
                  <View style={[styles.cardFoot, photoGlass()]}>
                    <Text style={styles.cardTitle} numberOfLines={1}>{d.name}</Text>
                    <Text style={styles.cardMeta}>{d.frames.length} {d.frames.length === 1 ? 'photo' : 'photos'}</Text>
                  </View>
                </PressableScale>
              </Animated.View>
            ))}
          </View>
        )}
        ListFooterComponent={<>
            {shown.length === 0 && designs.length > 0 && (
              <View style={[styles.empty, { backgroundColor: t.card }]}>
                <Images size={22} color={t.muted} strokeWidth={1.8} />
                <Text style={[styles.emptyText, { color: t.muted }]}>No designs in this size yet</Text>
              </View>
            )}
            {designs.length === 0 && (
              <View style={[styles.emptyAll, { backgroundColor: t.card }, lift(t)]}>
                <View style={[styles.emptyIcon, { backgroundColor: t.accent }]}>
                  <Images size={24} color={t.onAccent} strokeWidth={2.2} />
                </View>
                <Text style={[styles.emptyTitle, { color: t.ink }]}>No designs yet</Text>
                <Text style={[styles.emptyBody, { color: t.muted }]}>Pick a template above, or start with a blank canvas in any size.</Text>
                <Pill label="Start creating" icon={Plus} variant="accent" style={{ marginTop: 18, alignSelf: 'stretch' }} onPress={() => setNewOpen(true)} />
              </View>
            )}
        </>}
      />

      <View style={[styles.navWrap, { bottom: insets.bottom + 10 }]} pointerEvents="box-none">
        <View style={[styles.nav, glass(t, 28), { backgroundColor: t.mode === 'light' ? 'rgba(255,255,255,0.9)' : 'rgba(28,28,32,0.88)' }, lift(t, 2)]}>
          <NavItem Icon={House} label="Home" active onPress={() => scroll.current?.scrollToOffset({ offset: 0, animated: true })} />
          <NavItem Icon={LayoutGrid} label="Designs" onPress={() => scroll.current?.scrollToOffset({ offset: designsY - 12, animated: true })} />
          <PressableScale onPress={() => setNewOpen(true)} haptic="medium" pressedScale={0.9} style={[styles.plus, { backgroundColor: t.accent }]} accessibilityRole="button" accessibilityLabel="New design">
            <Plus size={26} color={t.onAccent} strokeWidth={2.6} />
          </PressableScale>
          <NavItem Icon={LayoutTemplate} label="Templates" onPress={() => scroll.current?.scrollToOffset({ offset: templatesY - 12, animated: true })} />
          <NavItem Icon={t.mode === 'light' ? Moon : Sun} label="Theme" onPress={toggle} />
        </View>
      </View>

      <CarouselSheet open={carouselOpen} onClose={() => setCarouselOpen(false)} bottomInset={insets.bottom} action="Create carousel"
        onApply={(n, shape) => { setCarouselOpen(false); onCarousel(n, shape); }} />
      <DumpSheet open={dumpOpen} onClose={() => setDumpOpen(false)} bottomInset={insets.bottom}
        onMake={(ps, title) => { setDumpOpen(false); onDump(ps, title); }} onChoose={() => { setDumpOpen(false); setDumpPick(true); }} />
      <MagicPicker open={dumpPick} onClose={() => setDumpPick(false)} bottomInset={insets.bottom} title="Photo dump" action="Make dump"
        note="Pick 2 to 10 photos, in the order you like. They go in as loose prints with a title."
        onMake={(ps) => { setDumpPick(false); onDump(ps, 'photo dump'); }} />
      <MagicPicker open={magicOpen} onClose={() => setMagicOpen(false)} onMake={(ps) => { setMagicOpen(false); onMagic(ps); }} bottomInset={insets.bottom} />

      <DesignActionsSheet design={actionsFor} onClose={() => setActionsId(null)} onRename={onRename} onDuplicate={onDuplicate} onDelete={onDelete} onShareLayout={onShareLayout} bottomInset={insets.bottom} />

      <Sheet open={newOpen} onClose={() => setNewOpen(false)} bottomInset={insets.bottom}>
        <Text style={[type.title, { color: t.ink }]}>New design</Text>
        <Text style={[styles.sheetSub, { color: t.muted }]}>Choose a size. You can change it any time.</Text>
        <SizePicker value={size} onChange={setSize} />
        <Pill label="Create design" icon={ArrowRight} variant="accent" style={{ marginTop: 20 }} onPress={() => { setNewOpen(false); onCreate(size); }} />
      </Sheet>
    </View>
  );
}

function NavItem({ Icon, label, active, onPress }: { Icon: typeof House; label: string; active?: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <PressableScale onPress={onPress} style={styles.navItem} accessibilityRole="button" accessibilityLabel={label}>
      <Icon size={21} color={active ? t.accent : t.muted} strokeWidth={2} />
      <Text style={[styles.navLabel, { color: active ? t.accent : t.muted }]}>{label}</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hero: { height: 540, paddingHorizontal: PAD, paddingBottom: 64, justifyContent: 'space-between', borderBottomLeftRadius: 36, borderBottomRightRadius: 36, overflow: 'hidden' },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroButtons: { flexDirection: 'row', gap: 8 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.pill, padding: 6, paddingRight: 16 },
  mark: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  hello: { ...font.medium, fontSize: 11, color: 'rgba(255,255,255,0.75)' },
  brandName: { ...font.heavy, fontSize: 15, color: '#FFFFFF', letterSpacing: -0.3 },
  round: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  kicker: { ...font.heavy, fontSize: 11, letterSpacing: 1.6, marginBottom: 8 },
  display: { ...font.heavy, fontSize: 44, lineHeight: 47, letterSpacing: -2, color: '#FFFFFF' },
  heroSub: { ...font.medium, fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.78)', marginTop: 12, maxWidth: 320 },
  heroActions: { flexDirection: 'row', gap: 10, marginTop: 20 },
  cta: { height: 52, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', paddingLeft: 22, paddingRight: 6, gap: 12 },
  ctaText: { ...font.bold, fontSize: 15 },
  ctaArrow: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  ghost: { height: 52, borderRadius: radius.pill, paddingHorizontal: 22, justifyContent: 'center' },
  ghostText: { ...font.bold, fontSize: 15, color: '#FFFFFF' },
  stats: { flexDirection: 'row', marginHorizontal: PAD, marginTop: -40, borderRadius: 28, paddingVertical: 18, marginBottom: 30 },
  stat: { flex: 1, alignItems: 'center' },
  num: { ...font.light, fontSize: 34, letterSpacing: -1.4, lineHeight: 38 },
  unit: { ...font.medium, fontSize: 13, letterSpacing: 0 },
  statLabel: { ...font.semibold, fontSize: 12, marginTop: 2 },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: PAD, marginBottom: 14 },
  link: { ...font.bold, fontSize: 13 },
  // Quick start: a 2 by 2 grid of short, wide cards with the icon beside the label.
  tools: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: PAD, marginBottom: 32 },
  tool: { flexBasis: '45%', flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, paddingVertical: 15, paddingHorizontal: 14 },
  toolChip: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  toolText: { flex: 1, minWidth: 0 },
  toolLabel: { ...font.bold, fontSize: 15.5, letterSpacing: -0.2 },
  toolSub: { ...font.medium, fontSize: 12.5, marginTop: 1 },
  chips: { gap: 8, paddingHorizontal: PAD, marginBottom: 14 },
  chip: { height: 36, borderRadius: radius.pill, paddingHorizontal: 18, justifyContent: 'center' },
  chipText: { ...font.bold, fontSize: 13 },
  grid: { flexDirection: 'row', gap: 14, paddingHorizontal: PAD, marginBottom: 14 },
  tplRow: { gap: 12, paddingHorizontal: PAD, paddingBottom: 30 },
  tplCard: { borderRadius: 22, padding: 6, paddingBottom: 12 },
  tplName: { ...font.bold, fontSize: 13, letterSpacing: -0.2, marginTop: 9, paddingHorizontal: 4 },
  tplMeta: { ...font.medium, fontSize: 11, marginTop: 1, paddingHorizontal: 4 },
  cell: { width: 185 },
  card: { width: 185, height: 218, borderRadius: 24, overflow: 'hidden' },
  cardRatio: { position: 'absolute', top: 10, left: 10, borderRadius: radius.pill, paddingHorizontal: 10, height: 26, justifyContent: 'center' },
  magic: { marginHorizontal: PAD, marginBottom: 12, borderRadius: 28, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
  pair: { flexDirection: 'row', gap: 10, marginHorizontal: PAD, marginBottom: 28 },
  feature: { flex: 1, borderRadius: 24, padding: 12 },
  art: { height: 52, marginBottom: 6 },
  dumpPic: { position: 'absolute', width: 34, height: 42, borderRadius: 3, borderWidth: 2, borderColor: '#FFFFFF' },
  stripSlide: { position: 'absolute', top: 2, width: 34, height: 44, borderWidth: 1, borderRadius: 4 },
  stripPic: { position: 'absolute', width: 30, height: 24, borderRadius: 3, borderWidth: 1.5, borderColor: '#FFFFFF' },
  featureKicker: { ...font.heavy, fontSize: 11, letterSpacing: 1.4 },
  featureTitle: { ...font.heavy, fontSize: 16, letterSpacing: -0.4, marginTop: 2 },
  featureBody: { ...font.medium, fontSize: 12.5, lineHeight: 17, marginTop: 1 },
  magicPics: { width: 92, height: 72 },
  magicPic: { position: 'absolute', top: 4, width: 46, height: 62, borderRadius: 10, borderWidth: 2, borderColor: '#FFFFFF' },
  magicTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  magicKicker: { ...font.heavy, fontSize: 11, letterSpacing: 1.4 },
  magicTitle: { ...font.heavy, fontSize: 19, letterSpacing: -0.5, color: '#FFFFFF', marginTop: 2 },
  magicBody: { ...font.medium, fontSize: 12.5, lineHeight: 17, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  magicGo: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  emptyAll: { flex: 1, borderRadius: 28, padding: 24, alignItems: 'center' },
  emptyIcon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  emptyTitle: { ...font.heavy, fontSize: 18, letterSpacing: -0.4 },
  emptyBody: { ...font.medium, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 4, maxWidth: 280 },
  cardMore: { position: 'absolute', top: 10, right: 10, width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  cardRatioText: { ...font.bold, fontSize: 11, color: '#FFFFFF' },
  cardFoot: { position: 'absolute', left: 8, right: 8, bottom: 8, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 9 },
  cardTitle: { ...font.bold, fontSize: 14, letterSpacing: -0.3, color: '#FFFFFF' },
  cardMeta: { ...font.medium, fontSize: 11.5, marginTop: 1, color: 'rgba(255,255,255,0.75)' },
  empty: { width: '100%', height: 120, borderRadius: 24, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyText: { ...font.semibold, fontSize: 13 },
  navWrap: { position: 'absolute', left: PAD, right: PAD, alignItems: 'center' },
  nav: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, paddingHorizontal: 10, height: 70, width: '100%', justifyContent: 'space-between' },
  navItem: { width: 58, alignItems: 'center', gap: 3 },
  navLabel: { ...font.semibold, fontSize: 10.5 },
  plus: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginTop: -26, borderWidth: 4, borderColor: 'transparent' },
  sheetSub: { ...font.medium, fontSize: 14, marginTop: 4, marginBottom: 18 },
});
