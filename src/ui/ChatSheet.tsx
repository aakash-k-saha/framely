import { LinearGradient } from 'expo-linear-gradient';
import { ArrowUp, Sparkles, X } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance } from 'react-native';
import Animated, {
  FadeIn,
  FadeInUp,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import type { AiService, Editor } from '../core';
import { AiOrb } from './components/AiOrb';
import { Glass } from './components/Glass';
import { PressableScale } from './components/PressableScale';
import { aiGradient, colors, fonts, radius, shadow, springs } from './theme';

interface Msg {
  id: number;
  from: 'you' | 'ai';
  text: string;
}

const SUGGESTIONS = [
  'Move the beach photo to the top left',
  'Make frame 1 bigger',
  'Rotate it 10 degrees',
  'Swap frame 1 and 2',
  'Make the background pink',
  'Duplicate this photo',
];

function Dot({ delay }: { delay: number }) {
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withDelay(delay, withRepeat(withSequence(withTiming(1, { duration: 320 }), withTiming(0, { duration: 320 })), -1));
  }, [delay, v]);
  const st = useAnimatedStyle(() => ({ opacity: 0.35 + v.value * 0.65, transform: [{ translateY: -3 * v.value }] }));
  return <Animated.View style={[styles.dot, st]} />;
}

/** The assistant: a spring-loaded sheet with a chat like a current AI app. */
export function ChatSheet({ editor, ai, open, onClose, bottomInset }: { editor: Editor; ai: AiService; open: boolean; onClose: () => void; bottomInset: number }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<Msg[]>([
    { id: 0, from: 'ai', text: 'Hi! Tell me what to change and I’ll do it. Everything stays on your phone, and you can undo any edit.' },
  ]);
  const seq = useRef(1);
  const scroll = useRef<ScrollViewInstance>(null);
  const [h, setH] = useState(420);

  const y = useSharedValue(1);
  useEffect(() => {
    y.value = withSpring(open ? 0 : 1, springs.soft);
  }, [open, y]);
  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: y.value * (h + 40) }] }));
  const backdrop = useAnimatedStyle(() => ({ opacity: (1 - y.value) * 0.18 }));

  const send = async (raw?: string) => {
    const msg = (raw ?? text).trim();
    if (!msg || busy) return;
    setText('');
    setLog((l) => [...l, { id: seq.current++, from: 'you', text: msg }]);
    setBusy(true);
    try {
      const reply = await editor.chat(ai, msg);
      setLog((l) => [...l, { id: seq.current++, from: 'ai', text: reply }]);
    } catch (e) {
      setLog((l) => [...l, { id: seq.current++, from: 'ai', text: `Something went wrong: ${String(e)}` }]);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
  }, [log.length, busy]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={open ? 'auto' : 'none'}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.ink }, backdrop]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close assistant" />
      </Animated.View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.kav} pointerEvents="box-none">
        <Animated.View style={[styles.sheetWrap, sheet]} onLayout={(e) => setH(e.nativeEvent.layout.height)}>
          <Glass strong intensity={60} style={[styles.sheet, { paddingBottom: 12 + bottomInset }]}>
            <View style={styles.grabber} />
            <View style={styles.head}>
              <AiOrb size={34}>
                <Sparkles size={17} color={colors.white} strokeWidth={2.2} />
              </AiOrb>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>Framely AI</Text>
                <Text style={styles.sub}>{ai.name}</Text>
              </View>
              <PressableScale onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close">
                <X size={18} color={colors.inkSoft} strokeWidth={2.2} />
              </PressableScale>
            </View>

            <ScrollView ref={scroll} style={styles.log} contentContainerStyle={{ gap: 8, paddingVertical: 6 }} showsVerticalScrollIndicator={false}>
              {log.map((m) => (
                <Animated.View
                  key={m.id}
                  entering={FadeInUp.springify().damping(springs.soft.damping).stiffness(springs.soft.stiffness)}
                  layout={LinearTransition.springify()}
                  style={[styles.row, m.from === 'you' && { justifyContent: 'flex-end' }]}
                >
                  {m.from === 'you' ? (
                    <View style={[styles.bubble, styles.youBubble]}>
                      <LinearGradient colors={[aiGradient[0], aiGradient[1]]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                      <Text style={[styles.msg, { color: colors.white }]}>{m.text}</Text>
                    </View>
                  ) : (
                    <View style={[styles.bubble, styles.aiBubble]}>
                      <Text style={styles.msg}>{m.text}</Text>
                    </View>
                  )}
                </Animated.View>
              ))}
              {busy && (
                <Animated.View entering={FadeIn.duration(150)} style={[styles.bubble, styles.aiBubble, styles.typing]}>
                  <Dot delay={0} />
                  <Dot delay={140} />
                  <Dot delay={280} />
                </Animated.View>
              )}
            </ScrollView>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={{ flexGrow: 0 }}>
              {SUGGESTIONS.map((s) => (
                <PressableScale key={s} onPress={() => send(s)} style={styles.chip} accessibilityRole="button">
                  <Text style={styles.chipText}>{s}</Text>
                </PressableScale>
              ))}
            </ScrollView>

            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={text}
                onChangeText={setText}
                onSubmitEditing={() => send()}
                placeholder="Describe a change…"
                placeholderTextColor={colors.muted}
                returnKeyType="send"
              />
              <PressableScale onPress={() => send()} disabled={!text.trim() || busy} haptic="medium" style={styles.send} accessibilityLabel="Send">
                <LinearGradient colors={[...aiGradient]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
                <View style={styles.sendIcon}>
                  <ArrowUp size={20} color={colors.white} strokeWidth={2.6} />
                </View>
              </PressableScale>
            </View>
          </Glass>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  kav: { flex: 1, justifyContent: 'flex-end' },
  sheetWrap: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, ...shadow.float },
  sheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderRadius: 0, paddingHorizontal: 16, paddingTop: 8, height: 470 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: 'rgba(27,21,48,0.15)', marginBottom: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  title: { fontFamily: fonts.bold, fontSize: 16, color: colors.ink },
  sub: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.muted },
  close: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(27,21,48,0.06)', alignItems: 'center', justifyContent: 'center' },
  log: { flex: 1 },
  row: { flexDirection: 'row' },
  bubble: { maxWidth: '84%', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10, overflow: 'hidden' },
  youBubble: { borderBottomRightRadius: 6 },
  aiBubble: { backgroundColor: colors.white, borderBottomLeftRadius: 6, borderWidth: 1, borderColor: colors.line },
  msg: { fontFamily: fonts.medium, fontSize: 14.5, lineHeight: 20, color: colors.ink },
  typing: { flexDirection: 'row', gap: 5, alignSelf: 'flex-start', paddingVertical: 14 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  chips: { gap: 8, paddingVertical: 10 },
  chip: { paddingHorizontal: 14, height: 34, borderRadius: radius.pill, backgroundColor: colors.accentSoft, justifyContent: 'center' },
  chipText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.accent },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    flex: 1, height: 50, borderRadius: radius.pill, paddingHorizontal: 18, fontSize: 16, fontFamily: fonts.medium, color: colors.ink,
    backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line,
  },
  sendIcon: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  send: { width: 50, height: 50, borderRadius: 25, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
