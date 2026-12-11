import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { AiService, Editor } from '../core';

interface Msg {
  from: 'you' | 'ai';
  text: string;
}

export function Chat({ editor, ai, bottomInset = 0 }: { editor: Editor; ai: AiService; bottomInset?: number }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<Msg[]>([
    { from: 'ai', text: 'Try "move the beach photo to the top left", "make frame 2 bigger" or "swap frame 1 and 2".' },
  ]);

  const send = async () => {
    const msg = text.trim();
    if (!msg || busy) return;
    setText('');
    setLog((l) => [...l, { from: 'you' as const, text: msg }].slice(-4));
    setBusy(true);
    try {
      const reply = await editor.chat(ai, msg);
      setLog((l) => [...l, { from: 'ai' as const, text: reply }].slice(-4));
    } catch (e) {
      setLog((l) => [...l, { from: 'ai' as const, text: `Something went wrong: ${String(e)}` }].slice(-4));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[s.wrap, { paddingBottom: 6 + bottomInset }]}>
      <View style={s.log}>
        {log.slice(-2).map((m, i) => (
          <Text key={i} style={[s.msg, m.from === 'you' ? s.you : s.ai]} numberOfLines={3}>
            {m.text}
          </Text>
        ))}
      </View>
      <View style={s.row}>
        <TextInput
          style={s.input}
          value={text}
          onChangeText={setText}
          onSubmitEditing={send}
          placeholder="Ask Framely to edit…"
          placeholderTextColor="#8d86a8"
          returnKeyType="send"
        />
        <Pressable style={s.send} onPress={send} accessibilityLabel="Send">
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={s.sendText}>Send</Text>}
        </Pressable>
      </View>
      <Text style={s.note}>{ai.name}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6, backgroundColor: '#ffffff', borderTopWidth: 1, borderColor: '#ece9f5' },
  log: { gap: 4, marginBottom: 8 },
  msg: { fontSize: 14, lineHeight: 19, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, maxWidth: '88%' },
  you: { alignSelf: 'flex-end', backgroundColor: '#6c4cf5', color: '#fff' },
  ai: { alignSelf: 'flex-start', backgroundColor: '#f1eefb', color: '#1d1833' },
  row: { flexDirection: 'row', gap: 8 },
  input: { flex: 1, height: 44, borderRadius: 22, paddingHorizontal: 16, fontSize: 16, backgroundColor: '#f5f3fb', color: '#1d1833' },
  send: { height: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: '#6c4cf5', alignItems: 'center', justifyContent: 'center' },
  sendText: { color: '#fff', fontWeight: '600', fontSize: 15 },
  note: { fontSize: 11, color: '#9a94b3', textAlign: 'center', marginTop: 6 },
});
