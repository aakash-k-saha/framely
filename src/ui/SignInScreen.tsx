import { ArrowRight } from './icons';
import { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { startEmailSignIn, verifyEmailCode } from '../data/account';
import { ApiError, asApiError } from '../data/errors';
import { googleSignInAvailable, signInWithGoogle } from '../data/google';
import { openPrivacyPolicy } from '../data/privacy';
import { ErrorNotice } from './ErrorNotice';
import { GoogleMark } from './GoogleMark';
import { PressableScale } from './components/PressableScale';
import { artUri } from './samples';
import { font, photoGlass, radius, springs, useTheme } from './theme';

/**
 * Sign-in is required (D-1). Email, then the 6-digit code from the email; or Google, shown on iPhone
 * once the app is built with its Google client id (PRD 5.1, D-14).
 */
export function SignInScreen({ reason, insets }: { reason: ApiError | null; insets: { top: number; bottom: number } }) {
  const t = useTheme();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(reason);
  const [sentNote, setSentNote] = useState<string | null>(null);

  const emailOk = /^\S+@\S+\.\S+$/.test(email.trim());
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try { await fn(); } catch (e) { setError(asApiError(e)); } finally { setBusy(false); }
  };
  const send = () => run(async () => {
    const until = await startEmailSignIn(email.trim());
    setStep('code');
    setCode('');
    setSentNote(`It works until ${until.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`);
  });
  const google = () => run(async () => { await signInWithGoogle(); });
  const verify = (value = code) => run(() => verifyEmailCode(email.trim(), value));
  const onCode = (v: string) => {
    const digits = v.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    // A code pasted or filled from the email signs in without another tap.
    if (digits.length === 6 && !busy) void verify(digits);
  };

  return (
    <View style={styles.root}>
      <Image source={{ uri: artUri('greenhouse') }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      <View style={[StyleSheet.absoluteFill, styles.shade]} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
          <View style={[styles.brand, photoGlass()]}>
            <View style={[styles.markDot, { backgroundColor: t.accent }]} />
            <Text style={styles.brandText}>Framely</Text>
          </View>

          <Animated.View key={step} entering={FadeInDown.springify().damping(springs.soft.damping)} style={styles.bottom}>
            <Text style={[styles.kicker, { color: t.accent }]}>{step === 'email' ? 'SIGN IN' : 'CHECK YOUR EMAIL'}</Text>
            <Text style={styles.title} accessibilityRole="header">{step === 'email' ? 'Your frames, on every phone.' : 'Enter the 6-digit code.'}</Text>
            <Text style={styles.body}>
              {step === 'email'
                ? "Sign in with your email. We'll send a code, no password needed. New here? The same code creates your account."
                : `We sent it to ${email.trim()}. ${sentNote ?? ''}`}
            </Text>

            {step === 'email' ? (
              <TextInput value={email} onChangeText={setEmail} placeholder="you@example.com" placeholderTextColor="rgba(255,255,255,0.45)"
                autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="emailAddress" autoComplete="email"
                returnKeyType="send" onSubmitEditing={() => emailOk && !busy && void send()} editable={!busy}
                accessibilityLabel="Email address" style={[styles.input, photoGlass()]} />
            ) : (
              <TextInput value={code} onChangeText={onCode} placeholder="••••••" placeholderTextColor="rgba(255,255,255,0.45)"
                keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={6} autoFocus editable={!busy}
                accessibilityLabel="Sign-in code" style={[styles.input, styles.codeInput, photoGlass()]} />
            )}

            {error && <View style={[styles.error, photoGlass()]}><ErrorNotice error={error} onDark compact onRetry={step === 'code' ? () => verify() : error.code.startsWith('GOOGLE_') ? google : send} /></View>}

            <PressableScale onPress={step === 'email' ? send : () => verify()} disabled={busy || (step === 'email' ? !emailOk : code.length !== 6)}
              haptic="medium" pressedScale={0.96} accessibilityRole="button" accessibilityLabel={step === 'email' ? 'Email me a code' : 'Sign in'}
              style={[styles.cta, { backgroundColor: t.accent, opacity: busy || (step === 'email' ? emailOk : code.length === 6) ? 1 : 0.5 }]}>
              <Text style={[styles.ctaText, { color: t.onAccent }]}>{step === 'email' ? 'Email me a code' : 'Sign in'}</Text>
              <View style={styles.ctaArrow}>
                {busy ? <ActivityIndicator color="#141416" /> : <ArrowRight size={18} color="#141416" strokeWidth={2.6} />}
              </View>
            </PressableScale>

            {step === 'email' && googleSignInAvailable && (
              <>
                <View style={styles.or}>
                  <View style={styles.orLine} />
                  <Text style={styles.orText}>or</Text>
                  <View style={styles.orLine} />
                </View>
                <PressableScale onPress={google} disabled={busy} haptic="light" pressedScale={0.96} accessibilityRole="button"
                  accessibilityLabel="Continue with Google" style={[styles.google, { opacity: busy ? 0.6 : 1 }]}>
                  <GoogleMark />
                  <Text style={styles.googleText}>Continue with Google</Text>
                </PressableScale>
              </>
            )}

            {step === 'email' && (
              <PressableScale onPress={() => run(openPrivacyPolicy)} accessibilityRole="link" accessibilityLabel="Privacy policy" style={styles.privacy}>
                <Text style={styles.privacyText}>How Framely keeps your data private</Text>
              </PressableScale>
            )}

            {step === 'code' && (
              <View style={styles.links}>
                <PressableScale onPress={send} disabled={busy} accessibilityRole="button" accessibilityLabel="Send a new code" style={styles.link}>
                  <Text style={styles.linkText}>Send a new code</Text>
                </PressableScale>
                <PressableScale onPress={() => { setStep('email'); setError(null); }} disabled={busy} accessibilityRole="button" accessibilityLabel="Use a different email" style={styles.link}>
                  <Text style={styles.linkText}>Use a different email</Text>
                </PressableScale>
              </View>
            )}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0E0E10' },
  shade: { backgroundColor: 'rgba(8,8,10,0.55)' },
  scroll: { flexGrow: 1, paddingHorizontal: 24, justifyContent: 'space-between' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, borderRadius: radius.pill, paddingHorizontal: 14, alignSelf: 'flex-start' },
  markDot: { width: 12, height: 12, borderRadius: 6 },
  brandText: { ...font.heavy, fontSize: 15, color: '#FFFFFF', letterSpacing: -0.3 },
  bottom: { marginTop: 40 },
  kicker: { ...font.heavy, fontSize: 12, letterSpacing: 1.8, marginBottom: 10 },
  title: { ...font.heavy, fontSize: 38, lineHeight: 41, letterSpacing: -1.6, color: '#FFFFFF' },
  body: { ...font.medium, fontSize: 16, lineHeight: 23, color: 'rgba(255,255,255,0.8)', marginTop: 12, marginBottom: 22 },
  input: { ...font.semibold, height: 56, borderRadius: radius.pill, paddingHorizontal: 22, fontSize: 17, color: '#FFFFFF' },
  codeInput: { ...font.heavy, fontSize: 26, letterSpacing: 10, textAlign: 'center' },
  error: { borderRadius: radius.md, padding: 16, marginTop: 14 },
  cta: { height: 56, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 22, paddingRight: 6, marginTop: 16 },
  ctaText: { ...font.bold, fontSize: 16 },
  ctaArrow: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 18 },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.35)' },
  orText: { ...font.semibold, fontSize: 13, color: 'rgba(255,255,255,0.7)' },
  google: { height: 56, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 18, backgroundColor: '#FFFFFF' },
  googleText: { ...font.bold, fontSize: 16, color: '#1F1F1F' },
  privacy: { alignSelf: 'center', paddingVertical: 14, marginTop: 6 },
  privacyText: { ...font.semibold, fontSize: 13, color: 'rgba(255,255,255,0.75)', textDecorationLine: 'underline' },
  links: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  link: { paddingVertical: 12 },
  linkText: { ...font.bold, fontSize: 14, color: 'rgba(255,255,255,0.85)' },
});
