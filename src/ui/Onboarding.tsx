import { ArrowRight } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { PressableScale } from './components/PressableScale';
import { samplePhoto, type SampleKey } from './samples';
import { font, photoGlass, radius, springs, useTheme } from './theme';

const PAGES: { photo: SampleKey; kicker: string; title: string; body: string }[] = [
  {
    photo: 'greenhouse',
    kicker: 'FRAMELY',
    title: 'Turn moments into frames.',
    body: 'Posts, squares and stories at any size. Start from a template or a blank canvas, then add text in four type styles.',
  },
  {
    photo: 'blossom',
    kicker: 'THE ASSISTANT',
    title: 'Just say what you want.',
    body: '“Make it a 3-photo grid.” “Move the dog photo left.” “Write a caption.” Every change can be undone.',
  },
  {
    photo: 'reddress',
    kicker: 'PRIVATE BY DESIGN',
    title: 'Private by design.',
    body: 'Only you can see what you make. The assistant runs right on this iPhone, so your photos are never sent to an AI service.',
  },
];

/** First-run intro: three photo-led pages, swipe or tap Next. Shown once. */
export function Onboarding({ onDone, insets }: { onDone: () => void; insets: { top: number; bottom: number } }) {
  const t = useTheme();
  // Page size comes from the screen's own layout (on the web preview that is the phone frame, not the window).
  const win = useWindowDimensions();
  const [size, setSize] = useState({ width: win.width, height: win.height });
  const { width } = size;
  const [page, setPage] = useState(0);
  const scroll = useRef<ScrollViewInstance>(null);
  const last = page === PAGES.length - 1;

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
    if (i !== page) setPage(Math.max(0, Math.min(PAGES.length - 1, i)));
  };
  const next = () => {
    if (last) return onDone();
    scroll.current?.scrollTo({ x: (page + 1) * width, animated: true });
    setPage(page + 1);
  };

  return (
    <View style={[styles.root, { backgroundColor: '#0E0E10' }]} onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      <ScrollView ref={scroll} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={32} style={StyleSheet.absoluteFill}>
        {PAGES.map((p, i) => (
          <View key={p.photo} style={{ width, height: size.height }} accessible accessibilityLabel={`${p.title} ${p.body}`} accessibilityHint={`Page ${i + 1} of ${PAGES.length}`}>
            <Image source={{ uri: samplePhoto(p.photo).uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            <View style={[StyleSheet.absoluteFill, styles.shade]} />
          </View>
        ))}
      </ScrollView>

      <View style={[styles.top, { paddingTop: insets.top + 12 }]} pointerEvents="box-none">
        <View style={[styles.brand, photoGlass()]}>
          <View style={[styles.markDot, { backgroundColor: t.accent }]} />
          <Text style={styles.brandText}>Framely</Text>
        </View>
        {!last && (
          <PressableScale onPress={onDone} style={[styles.skip, photoGlass()]} accessibilityRole="button" accessibilityLabel="Skip intro">
            <Text style={styles.skipText}>Skip</Text>
          </PressableScale>
        )}
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 24 }]} pointerEvents="box-none">
        <Animated.View key={page} entering={FadeInDown.springify().damping(springs.soft.damping)}>
          <Text style={[styles.kicker, { color: t.accent }]}>{PAGES[page].kicker}</Text>
          <Text style={styles.title} accessibilityRole="header">{PAGES[page].title}</Text>
          <Text style={styles.body}>{PAGES[page].body}</Text>
        </Animated.View>
        <View style={styles.row}>
          <View style={styles.dots} accessibilityLabel={`Page ${page + 1} of ${PAGES.length}`}>
            {PAGES.map((p, i) => (
              <Animated.View key={p.photo} entering={FadeIn} style={[styles.dot, i === page ? { width: 22, backgroundColor: t.accent } : { backgroundColor: 'rgba(255,255,255,0.4)' }]} />
            ))}
          </View>
          <PressableScale onPress={next} haptic="medium" pressedScale={0.95} accessibilityRole="button" accessibilityLabel={last ? 'Start creating' : 'Next'}
            style={[styles.cta, { backgroundColor: t.accent }]}>
            <Text style={[styles.ctaText, { color: t.onAccent }]}>{last ? 'Start creating' : 'Next'}</Text>
            <View style={styles.ctaArrow}>
              <ArrowRight size={18} color="#141416" strokeWidth={2.6} />
            </View>
          </PressableScale>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  shade: { backgroundColor: 'rgba(8,8,10,0.45)' },
  top: { position: 'absolute', left: 20, right: 20, top: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, borderRadius: radius.pill, paddingHorizontal: 14 },
  markDot: { width: 12, height: 12, borderRadius: 6 },
  brandText: { ...font.heavy, fontSize: 15, color: '#FFFFFF', letterSpacing: -0.3 },
  skip: { height: 40, borderRadius: radius.pill, paddingHorizontal: 18, justifyContent: 'center' },
  skipText: { ...font.bold, fontSize: 14, color: '#FFFFFF' },
  bottom: { position: 'absolute', left: 24, right: 24, bottom: 0 },
  kicker: { ...font.heavy, fontSize: 12, letterSpacing: 1.8, marginBottom: 10 },
  title: { ...font.heavy, fontSize: 40, lineHeight: 43, letterSpacing: -1.8, color: '#FFFFFF' },
  body: { ...font.medium, fontSize: 16, lineHeight: 23, color: 'rgba(255,255,255,0.8)', marginTop: 14, maxWidth: 360 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 30 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  cta: { height: 56, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', paddingLeft: 22, paddingRight: 6, gap: 12 },
  ctaText: { ...font.bold, fontSize: 16 },
  ctaArrow: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
});
