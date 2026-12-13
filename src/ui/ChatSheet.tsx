import { ArrowUp, Check, Sparkles, Type } from 'lucide-react-native';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import Animated, { FadeIn, FadeInUp, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import type { AiService, Caption, ChatReply, Editor } from '../core';
import type { ApiError } from '../data/errors';
import { aiErrorFor } from './aiError';
import { PressableScale } from './components/PressableScale';
import { ErrorNotice } from './ErrorNotice';
import { Sheet } from './components/Sheet';
import { font, radius, springs, useTheme } from './theme';

interface Msg {
  id: number;
  from: 'you' | 'ai';
  text: string;
  caption?: Caption;
  added?: boolean;
  /** The AI couldn't run: shown as the error card, with Try again resending this message. */
  error?: ApiError;
  retry?: string;
}

const SUGGESTIONS = ['Make it a 3-photo grid', 'Write a caption for these photos', 'Make a photo dump from my weekend', 'Move the greenhouse photo to the top left', 'Make frame 1 bigger', 'Rotate it 10 degrees', 'Swap frame 1 and 2', 'Make it a story', 'Duplicate this photo'];

function Dot({ delay, color }: { delay: number; color: string }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 320 }), withTiming(0, { duration: 320 })), -1));
  }, [delay, v]);
  const st = useAnimatedStyle(() => ({ opacity: 0.3 + v.value * 0.7, transform: [{ translateY: -3 * v.value }] }));
  return <Animated.View style={[styles.dot, { backgroundColor: color }, st]} />;
}

/** The assistant, in a bottom sheet. */
export function ChatSheet({ editor, ai, open, onClose, bottomInset, onAction }: {
  editor: Editor; ai: AiService; open: boolean; onClose: () => void; bottomInset: number;
  /** Runs a reply's app action (e.g. a photo dump). Returns text to show if it could not be done; null when done. */
  onAction?: (a: NonNullable<ChatReply['action']>) => Promise<string | null>;
}) {
  const t = useTheme();
  const status = useSyncExternalStore(ai.onStatus, ai.status);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<Msg[]>([{ id: 0, from: 'ai', text: 'Tell me what to change. Everything runs on your phone, and every edit can be undone.' }]);
  const seq = useRef(1);
  const scroll = useRef<ScrollViewInstance>(null);

  const send = async (raw?: string) => {
    const msg = (raw ?? text).trim();
    if (!msg || busy) return;
    setText('');
    setLog((l) => [...l, { id: seq.current++, from: 'you', text: msg }]);
    setBusy(true);
    try {
      const reply = await editor.chatTurn(ai, msg);
      setLog((l) => [...l, { id: seq.current++, from: 'ai', text: reply.text, caption: reply.caption }]);
      if (reply.action && onAction) {
        const problem = await onAction(reply.action);
        if (problem) setLog((l) => [...l, { id: seq.current++, from: 'ai', text: problem }]);
      }
    } catch (e) {
      const error = aiErrorFor(e);
      setLog((l) => [...l, error ? { id: seq.current++, from: 'ai', text: '', error, retry: msg } : { id: seq.current++, from: 'ai', text: `Something went wrong: ${String(e)}` }]);
    } finally {
      setBusy(false);
    }
  };

  const addCaption = (m: Msg) => {
    if (!m.caption || m.added) return;
    editor.addCaption(m.caption);
    setLog((l) => l.map((x) => (x.id === m.id ? { ...x, added: true } : x)));
    onClose();
  };

  useEffect(() => {
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);
  }, [log.length, busy]);

  return (
    <Sheet open={open} onClose={onClose} bottomInset={bottomInset} height={500}>
      <View style={styles.head}>
        <View style={[styles.orb, { backgroundColor: t.accent }]}>
          <Sparkles size={18} color={t.onAccent} strokeWidth={2.2} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: t.ink }]}>Assistant</Text>
          <View style={styles.statusRow}>
            <View style={[styles.statusDot, { backgroundColor: status.state === 'ready' ? '#2FB463' : status.state === 'loading' ? t.accent : status.state === 'missing' || status.state === 'error' ? t.danger : t.muted }]} />
            <Text style={[styles.sub, { color: t.muted }]} numberOfLines={1} accessibilityLabel={`Assistant status: ${status.detail}`}>{status.detail}</Text>
          </View>
        </View>
        <PressableScale onPress={onClose} style={[styles.done, { backgroundColor: t.well }]} accessibilityRole="button" accessibilityLabel="Done">
          <Text style={[styles.doneText, { color: t.ink }]}>Done</Text>
        </PressableScale>
      </View>

      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ gap: 8, paddingVertical: 8 }} showsVerticalScrollIndicator={false}>
        {log.map((m) => (
          <Animated.View key={m.id} entering={FadeInUp.springify().damping(springs.soft.damping).stiffness(springs.soft.stiffness)}
            style={[styles.bubble, m.from === 'you' ? [styles.you, { backgroundColor: t.primary }] : [styles.ai, { backgroundColor: t.well }]]}>
            {m.error ? <ErrorNotice error={m.error} compact onRetry={m.retry ? () => void send(m.retry) : undefined} />
              : <Text style={[styles.msg, { color: m.from === 'you' ? t.onPrimary : t.ink }]}>{m.text}</Text>}
            {m.caption && (
              <PressableScale onPress={() => addCaption(m)} disabled={m.added} pressedScale={0.95} haptic="medium" accessibilityRole="button"
                accessibilityLabel={m.added ? 'Caption added' : 'Add caption to design'} style={[styles.addCap, { backgroundColor: m.added ? t.card : t.accent }]}>
                {m.added ? <Check size={15} color={t.ink} strokeWidth={2.6} /> : <Type size={15} color={t.onAccent} strokeWidth={2.6} />}
                <Text style={[styles.addCapText, { color: m.added ? t.ink : t.onAccent }]}>{m.added ? 'Added to design' : 'Add to design'}</Text>
              </PressableScale>
            )}
          </Animated.View>
        ))}
        {busy && (
          <Animated.View entering={FadeIn.duration(150)} style={[styles.bubble, styles.ai, styles.typing, { backgroundColor: t.well }]}>
            <Dot delay={0} color={t.muted} />
            <Dot delay={140} color={t.muted} />
            <Dot delay={280} color={t.muted} />
          </Animated.View>
        )}
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.chips}>
        {SUGGESTIONS.map((s) => (
          <PressableScale key={s} onPress={() => send(s)} style={[styles.chip, { borderColor: t.line }]} accessibilityRole="button">
            <Text style={[styles.chipText, { color: t.inkSoft }]}>{s}</Text>
          </PressableScale>
        ))}
      </ScrollView>

      <View style={[styles.inputRow, { backgroundColor: t.well }]}>
        <TextInput style={[styles.input, { color: t.ink }]} value={text} onChangeText={setText} onSubmitEditing={() => send()}
          placeholder="Describe a change…" placeholderTextColor={t.muted} returnKeyType="send" />
        <PressableScale onPress={() => send()} disabled={!text.trim() || busy} haptic="medium" style={[styles.send, { backgroundColor: t.accent }]} accessibilityRole="button" accessibilityLabel="Send">
          <ArrowUp size={20} color={t.onAccent} strokeWidth={2.6} />
        </PressableScale>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  addCap: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, height: 36, borderRadius: 18, paddingHorizontal: 14, marginTop: 10 },
  addCapText: { ...font.bold, fontSize: 13 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  orb: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { ...font.heavy, fontSize: 20, letterSpacing: -0.5 },
  sub: { ...font.medium, fontSize: 12 },
  done: { paddingHorizontal: 16, height: 36, borderRadius: radius.pill, justifyContent: 'center' },
  doneText: { ...font.bold, fontSize: 14 },
  bubble: { maxWidth: '84%', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 11 },
  you: { alignSelf: 'flex-end', borderBottomRightRadius: 8 },
  ai: { alignSelf: 'flex-start', borderBottomLeftRadius: 8 },
  msg: { ...font.medium, fontSize: 15, lineHeight: 21 },
  typing: { flexDirection: 'row', gap: 5, paddingVertical: 15 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  chips: { gap: 8, paddingVertical: 10 },
  chip: { paddingHorizontal: 14, height: 36, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center' },
  chipText: { ...font.semibold, fontSize: 13 },
  inputRow: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.pill, paddingLeft: 20, padding: 5 },
  input: { flex: 1, height: 46, fontSize: 16, ...font.medium },
  send: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
