import * as Clipboard from 'expo-clipboard';
import { Check, ChevronDown, Copy } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import type { ApiError } from '../data/errors';
import { Pill } from './components/Pill';
import { PressableScale } from './components/PressableScale';
import { font, radius, useTheme } from './theme';

/**
 * The one way the app shows an error (PRD 8): a title, a plain message, the button its action
 * names, and Details with the code and reference id to copy for support.
 */
export function ErrorNotice({ error, onRetry, onSignIn, onDark = false, compact = false }: {
  error: ApiError; onRetry?: () => void; onSignIn?: () => void; onDark?: boolean; compact?: boolean;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ink = onDark ? '#FFFFFF' : t.ink;
  const soft = onDark ? 'rgba(255,255,255,0.72)' : t.muted;
  const ref = [`Code: ${error.code}`, error.requestId && `Reference: ${error.requestId}`, ...detailLines(error.details)].filter(Boolean).join('\n');
  const button = actionButton(error, { onRetry, onSignIn });

  const copy = async () => {
    try { await Clipboard.setStringAsync(ref); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard unavailable; the text is still on screen */ }
  };

  return (
    <View accessibilityRole="alert" style={compact ? undefined : styles.root}>
      <Text style={[compact ? styles.titleSm : styles.title, { color: ink }]}>{error.title}</Text>
      <Text style={[styles.message, { color: soft }]}>{error.message}</Text>
      {button && <Pill label={button.label} onPress={button.onPress} variant="accent" size={compact ? 'sm' : 'lg'} style={{ marginTop: 16, alignSelf: compact ? 'flex-start' : 'stretch' }} />}
      <PressableScale onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityLabel={open ? 'Hide details' : 'Show details'} style={styles.detailsToggle}>
        <Text style={[styles.detailsLabel, { color: soft }]}>Details</Text>
        <ChevronDown size={14} color={soft} strokeWidth={2.4} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </PressableScale>
      {open && (
        <View style={[styles.details, { backgroundColor: onDark ? 'rgba(255,255,255,0.1)' : t.well }]}>
          <Text selectable style={[styles.detailsText, { color: ink }]}>{ref}</Text>
          <PressableScale onPress={copy} accessibilityRole="button" accessibilityLabel="Copy details" style={styles.copy}>
            {copied ? <Check size={15} color={ink} strokeWidth={2.4} /> : <Copy size={15} color={ink} strokeWidth={2.2} />}
            <Text style={[styles.copyText, { color: ink }]}>{copied ? 'Copied' : 'Copy'}</Text>
          </PressableScale>
        </View>
      )}
    </View>
  );
}

function actionButton(e: ApiError, h: { onRetry?: () => void; onSignIn?: () => void }) {
  switch (e.action) {
    case 'retry': case 'reload': return h.onRetry ? { label: e.action === 'retry' ? 'Try again' : 'Reload', onPress: h.onRetry } : null;
    case 'sign_in': return h.onSignIn ? { label: 'Sign in again', onPress: h.onSignIn } : null;
    case 'open_settings': return { label: 'Open Settings', onPress: () => void Linking.openSettings() };
    // The App Store link arrives with the first store release; until then the message says what to do.
    case 'update_app': return null;
    default: return null;
  }
}

/** Plain facts from `details` (attempts left, wait time, the reason a check failed). */
function detailLines(details: Record<string, unknown> | undefined): string[] {
  if (!details) return [];
  return Object.entries(details).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
}

const styles = StyleSheet.create({
  root: { width: '100%' },
  title: { ...font.heavy, fontSize: 26, lineHeight: 30, letterSpacing: -0.8 },
  titleSm: { ...font.bold, fontSize: 15 },
  message: { ...font.medium, fontSize: 15, lineHeight: 21, marginTop: 6 },
  detailsToggle: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingVertical: 10, marginTop: 6 },
  detailsLabel: { ...font.bold, fontSize: 13 },
  details: { borderRadius: radius.sm, padding: 12, gap: 10 },
  detailsText: { ...font.medium, fontSize: 12, lineHeight: 17 },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  copyText: { ...font.bold, fontSize: 13 },
});
