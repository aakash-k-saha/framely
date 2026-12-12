import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { endsLabel, type Template, type TrendPack } from '../core';
import { PressableScale } from './components/PressableScale';
import { TemplateThumb } from './TemplateThumb';
import { font, lift, useTheme } from './theme';

const W = 164;

/** Thumbnail width that fits the short card well (1.05 of the card width tall) for each shape. */
export const thumbWidth = (format: Template['format'], w: number) => (format === 'story' ? w * 0.52 : format === 'square' ? w * 0.82 : w * 0.72);
const PAD = 20;

/** A row of trend-pack templates, each card tagged with its pack (and, while live, when it ends). */
export function PackRow({ packs, live, onUse }: { packs: TrendPack[]; live: boolean; onUse: (tpl: Template, pack: TrendPack) => void }) {
  const t = useTheme();
  const items = packs.flatMap((pack) => pack.templates.map((tpl) => ({ pack, tpl })));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} decelerationRate="fast" snapToInterval={W + 12}>
      {items.map(({ pack, tpl }, i) => (
        <PressableScale key={tpl.id} onPress={() => onUse(tpl, pack)} pressedScale={0.96} accessibilityRole="button" accessibilityLabel={`Use ${pack.name} template ${tpl.name}`}
          style={[styles.card, { backgroundColor: t.card }, lift(t), !live && { opacity: 0.92 }]}>
          <View style={[styles.well, { backgroundColor: tpl.background, height: W * 1.05 }]}>
            <View style={styles.shadow}>
              <TemplateThumb tpl={tpl} width={thumbWidth(tpl.format, W)} offset={i * 3} />
            </View>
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
  card: { width: W, borderRadius: 24, padding: 8, paddingBottom: 12 },
  well: { borderRadius: 18, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  shadow: { shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  badge: { position: 'absolute', top: 8, left: 8, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { ...font.bold, fontSize: 10.5 },
  pack: { ...font.heavy, fontSize: 10, letterSpacing: 1.1, marginTop: 8, paddingHorizontal: 4 },
  name: { ...font.bold, fontSize: 13, letterSpacing: -0.2, marginTop: 1, paddingHorizontal: 4 },
});
