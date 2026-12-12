import { ArrowRight, ImagePlus, Type } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';
import { formatLabel, type Project } from '../core';
import { Pill } from './components/Pill';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { DesignThumb } from './DesignThumb';
import { font, lift, type, useTheme } from './theme';

/** A shared layout arrived by link: show it, then open it as a new design with empty photo spots. */
export function LayoutInviteSheet({ layout, onUse, onClose, bottomInset }: { layout: Project | null; onUse: (p: Project) => void; onClose: () => void; bottomInset: number }) {
  const t = useTheme();
  const spots = layout?.frames.filter((f) => !f.text).length ?? 0;
  const texts = layout?.frames.filter((f) => f.text).length ?? 0;
  return (
    <Sheet open={!!layout} onClose={onClose} bottomInset={bottomInset}>
      {layout && (
        <>
          <Text style={[type.title, { color: t.ink }]}>A layout for you</Text>
          <Text style={[styles.sub, { color: t.muted }]}>Someone shared this Framely layout. It came inside the link, with no photos, and nothing was downloaded.</Text>
          <View style={[styles.preview, { backgroundColor: t.well }]}>
            <View style={[styles.thumb, lift(t, 2)]}><DesignThumb project={layout} maxW={300} maxH={200} /></View>
          </View>
          <View style={styles.facts}>
            <View style={[styles.fact, { backgroundColor: t.well }]}><ImagePlus size={16} color={t.ink} strokeWidth={2.2} /><Text style={[styles.factText, { color: t.ink }]}>{spots} photo {spots === 1 ? 'spot' : 'spots'}</Text></View>
            {texts > 0 && <View style={[styles.fact, { backgroundColor: t.well }]}><Type size={16} color={t.ink} strokeWidth={2.2} /><Text style={[styles.factText, { color: t.ink }]}>{texts} text</Text></View>}
            <View style={[styles.fact, { backgroundColor: t.well }]}><Text style={[styles.factText, { color: t.ink }]}>{formatLabel(layout)}</Text></View>
          </View>
          <Pill label="Use this layout" icon={ArrowRight} variant="accent" style={{ marginTop: 18 }} onPress={() => onUse(layout)} />
          <PressableScale onPress={onClose} accessibilityRole="button" accessibilityLabel="Not now" style={styles.later}>
            <Text style={[styles.laterText, { color: t.muted }]}>Not now</Text>
          </PressableScale>
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sub: { ...font.medium, fontSize: 14, lineHeight: 20, marginTop: 4, marginBottom: 16 },
  preview: { height: 230, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  thumb: { borderRadius: 6, overflow: 'hidden' },
  facts: { flexDirection: 'row', gap: 8, marginTop: 14, flexWrap: 'wrap' },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 12, height: 34 },
  factText: { ...font.bold, fontSize: 13 },
  later: { alignSelf: 'center', paddingVertical: 12, marginTop: 4 },
  laterText: { ...font.bold, fontSize: 14 },
});
