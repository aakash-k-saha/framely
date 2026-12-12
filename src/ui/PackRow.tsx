import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { endsLabel, type Template, type TrendPack } from '../core';
import { PressableScale } from './components/PressableScale';
import { TemplateThumb } from './TemplateThumb';
import { font, lift, useTheme } from './theme';

const W = 164;

const INSET = 6;
/**
 * The template exactly as it will post, edge to edge at its real shape. Posts and squares fill the
 * card's width; a story is as tall as a post, so its card is narrower instead of very tall.
 */
export const thumbWidth = (format: Template['format'], w: number) => {
  const inner = w - INSET * 2;
  return format === 'story' ? Math.round(inner * 1.25 * (9 / 16)) : inner;
};
export const cardWidth = (format: Template['format'], w: number) => thumbWidth(format, w) + INSET * 2;
const PAD = 20;

/** A row of trend-pack templates, each card tagged with its pack (and, while live, when it ends). */
export function PackRow({ packs, live, onUse }: { packs: TrendPack[]; live: boolean; onUse: (tpl: Template, pack: TrendPack) => void }) {
  const t = useTheme();
  const items = packs.flatMap((pack) => pack.templates.map((tpl) => ({ pack, tpl })));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {items.map(({ pack, tpl }, i) => (
        <PressableScale key={tpl.id} onPress={() => onUse(tpl, pack)} pressedScale={0.96} accessibilityRole="button" accessibilityLabel={`Use ${pack.name} template ${tpl.name}`}
          style={[styles.card, { width: cardWidth(tpl.format, W), backgroundColor: t.card }, lift(t), !live && { opacity: 0.92 }]}>
          <View style={styles.thumb}>
            <TemplateThumb tpl={tpl} width={thumbWidth(tpl.format, W)} offset={i * 3} />
            {live && <View style={[styles.badge, { backgroundColor: t.accent }]}><Text style={[styles.badgeText, { color: t.onAccent }]}>{endsLabel(pack)}</Text></View>}
          </View>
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
  thumb: { borderRadius: 16, overflow: 'hidden', alignSelf: 'flex-start' },
  badge: { position: 'absolute', top: 8, left: 8, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { ...font.bold, fontSize: 10.5 },
  pack: { ...font.heavy, fontSize: 10, letterSpacing: 1.1, marginTop: 9, paddingHorizontal: 4 },
  name: { ...font.bold, fontSize: 13, letterSpacing: -0.2, marginTop: 1, paddingHorizontal: 4 },
});
