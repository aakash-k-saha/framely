import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { endsLabel, type Template, type TrendPack } from '../core';
import { PressableScale } from './components/PressableScale';
import { TemplateThumb } from './TemplateThumb';
import { font, lift, useTheme } from './theme';

const W = 164;

const INSET = 6;

/**
 * Every template card is the same size: a 4:5 thumbnail, the shape of a post. A post fills it
 * exactly; a square or a story fills it edge to edge from its centre, and a small badge says its
 * real shape. Opening the template gives the whole design.
 */
export function CardThumb({ tpl, cardW, offset = 0, children }: { tpl: Template; cardW: number; offset?: number; children?: React.ReactNode }) {
  const w = cardW - INSET * 2;
  const h = Math.round(w * 1.25);
  const s = Math.max(w / tpl.width, h / tpl.height);
  const tw = tpl.width * s;
  const th = tpl.height * s;
  const shape = tpl.format === 'story' ? '9:16' : tpl.format === 'square' ? '1:1' : null;
  return (
    <View style={[styles.thumb, { width: w, height: h }]}>
      <View style={{ position: 'absolute', left: (w - tw) / 2, top: (h - th) / 2 }}>
        <TemplateThumb tpl={tpl} width={tw} offset={offset} />
      </View>
      {shape && <View style={styles.shape}><Text style={styles.shapeText}>{shape}</Text></View>}
      {children}
    </View>
  );
}
const PAD = 20;

/** A row of trend-pack templates, each card tagged with its pack (and, while live, when it ends). */
export function PackRow({ packs, live, onUse }: { packs: TrendPack[]; live: boolean; onUse: (tpl: Template, pack: TrendPack) => void }) {
  const t = useTheme();
  const items = packs.flatMap((pack) => pack.templates.map((tpl) => ({ pack, tpl })));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {items.map(({ pack, tpl }, i) => (
        <PressableScale key={tpl.id} onPress={() => onUse(tpl, pack)} pressedScale={0.96} accessibilityRole="button" accessibilityLabel={`Use ${pack.name} template ${tpl.name}`}
          style={[styles.card, { width: W, backgroundColor: t.card }, lift(t), !live && { opacity: 0.92 }]}>
          <CardThumb tpl={tpl} cardW={W} offset={i * 3}>
            {live && <View style={[styles.badge, { backgroundColor: t.accent }]}><Text style={[styles.badgeText, { color: t.onAccent }]}>{endsLabel(pack)}</Text></View>}
          </CardThumb>
          <Text style={[styles.pack, { color: t.accent }]} numberOfLines={1}>{pack.name.toUpperCase()}</Text>
          <Text style={[styles.name, { color: t.ink }]} numberOfLines={1}>{tpl.name}</Text>
        </PressableScale>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 12, paddingHorizontal: PAD, paddingBottom: 30 },
  card: { borderRadius: 22, padding: INSET, paddingBottom: 12 },
  thumb: { borderRadius: 16, overflow: 'hidden' },
  shape: { position: 'absolute', top: 8, right: 8, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2, backgroundColor: 'rgba(18,18,20,0.62)' },
  shapeText: { ...font.bold, fontSize: 10.5, color: '#FFFFFF' },
  badge: { position: 'absolute', top: 8, left: 8, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { ...font.bold, fontSize: 10.5 },
  pack: { ...font.heavy, fontSize: 10, letterSpacing: 1.1, marginTop: 9, paddingHorizontal: 4 },
  name: { ...font.bold, fontSize: 13, letterSpacing: -0.2, marginTop: 1, paddingHorizontal: 4 },
});
