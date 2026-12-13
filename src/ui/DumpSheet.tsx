import { ArrowRight, CalendarDays, CalendarRange, Images, Sun } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { DUMP_MAX, DUMP_MIN, DUMP_RANGES, dumpSpan, type DumpRange, type Photo } from '../core';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { DUMP_FROM_SAMPLES, photosForDump } from './persist/recent';
import { font, radius, type, useTheme } from './theme';

const ICONS = { weekend: Sun, week: CalendarRange, month: CalendarDays } as const;
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "Sat 5", or "Sat 5 Dec" with the month. */
const day = (ms: number, withMonth = true) => { const d = new Date(ms); return `${WD[d.getDay()]} ${d.getDate()}${withMonth ? ` ${MON[d.getMonth()]}` : ''}`; };
/** "Sat 5 – Sun 6 Dec", or "Sat 12 Dec, so far" when the span is still today. */
function spanText(from: number, to: number): string {
  const a = new Date(from);
  const b = new Date(to - 1);
  if (a.toDateString() === b.toDateString()) return `${day(from)}, so far`;
  return `${day(from, a.getMonth() !== b.getMonth())} – ${day(to - 1)}`;
}

/** Gather photos from the time the dump should cover, then build a photo dump with one tap. */
export async function gatherDump(range: DumpRange): Promise<{ photos: Photo[]; title: string } | { error: string }> {
  const span = dumpSpan(range);
  try {
    const photos = await photosForDump(span.from, span.to, DUMP_MAX);
    if (photos.length < DUMP_MIN) return { error: `Only found ${photos.length} ${photos.length === 1 ? 'photo' : 'photos'} from ${span.label.toLowerCase()}. Try a longer time, or choose photos.` };
    return { photos, title: span.title };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not read your photos.' };
  }
}

export function DumpSheet({ open, onClose, onMake, onChoose, bottomInset }: {
  open: boolean; onClose: () => void; bottomInset: number;
  onMake: (photos: Photo[], title: string) => void;
  /** Pick the photos by hand instead. */
  onChoose: () => void;
}) {
  const t = useTheme();
  const [busy, setBusy] = useState<DumpRange | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (open) { setBusy(null); setError(null); } }, [open]);

  const run = async (range: DumpRange) => {
    if (busy) return;
    setBusy(range); setError(null);
    const res = await gatherDump(range);
    setBusy(null);
    if ('error' in res) setError(res.error);
    else onMake(res.photos, res.title);
  };

  return (
    <Sheet open={open} onClose={onClose} bottomInset={bottomInset}>
      <Text style={[type.title, { color: t.ink }]}>Photo dump</Text>
      <Text style={[styles.sub, { color: t.muted }]}>
        Up to {DUMP_MAX} photos spread across the time you pick, near-duplicates and screenshots skipped. Only the photos you use are uploaded, private to your account.
        {DUMP_FROM_SAMPLES ? ' This preview uses the sample photos.' : ''}
      </Text>
      {DUMP_RANGES.map((r) => {
        const span = dumpSpan(r);
        const Icon = ICONS[r];
        const when = r === 'month' ? `${MON[new Date(span.from).getMonth()]} 1 – today` : spanText(span.from, span.to);
        return (
          <PressableScale key={r} onPress={() => run(r)} pressedScale={0.97} haptic="medium" accessibilityRole="button" accessibilityLabel={`Dump from ${span.label.toLowerCase()}`}
            style={[styles.row, { backgroundColor: t.well }]}>
            <View style={[styles.icon, { backgroundColor: t.card }]}><Icon size={20} color={t.accent} strokeWidth={2.2} /></View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: t.ink }]}>{span.label}</Text>
              <Text style={[styles.when, { color: t.muted }]}>{when}</Text>
            </View>
            {busy === r ? <ActivityIndicator color={t.accent} /> : <ArrowRight size={18} color={t.muted} strokeWidth={2.4} />}
          </PressableScale>
        );
      })}
      <PressableScale onPress={onChoose} pressedScale={0.97} accessibilityRole="button" accessibilityLabel="Choose photos for a dump"
        style={[styles.row, { backgroundColor: t.primary }]}>
        <View style={[styles.icon, { backgroundColor: t.accent }]}><Images size={20} color={t.onAccent} strokeWidth={2.2} /></View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.label, { color: t.onPrimary }]}>Choose photos</Text>
          <Text style={[styles.when, { color: t.onPrimary, opacity: 0.6 }]}>Pick {DUMP_MIN} to {DUMP_MAX} yourself</Text>
        </View>
        <ArrowRight size={18} color={t.onPrimary} strokeWidth={2.4} />
      </PressableScale>
      {error && <Text style={[styles.err, { color: t.danger }]}>{error}</Text>}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sub: { ...font.medium, fontSize: 14, lineHeight: 20, marginTop: 4, marginBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.md, padding: 12, marginBottom: 8 },
  icon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  label: { ...font.bold, fontSize: 16, letterSpacing: -0.2 },
  when: { ...font.medium, fontSize: 12.5, marginTop: 1 },
  err: { ...font.semibold, fontSize: 13, marginTop: 6, lineHeight: 18 },
});
