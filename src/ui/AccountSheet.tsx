import type { Session, User } from '@framely/shared';
import { Download, LogOut, Shield, Smartphone, Trash2 } from './icons';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { cancelDeletion, listSessions, requestDeletion, signOut, signOutDevice } from '../data/account';
import { asApiError, type ApiError } from '../data/errors';
import { downloadMyData } from '../data/exportData';
import { openPrivacyPolicy } from '../data/privacy';
import { ErrorNotice } from './ErrorNotice';
import { Pill } from './components/Pill';
import { PressableScale } from './components/PressableScale';
import { Sheet } from './components/Sheet';
import { font, radius, type, useTheme } from './theme';

const dateText = (iso: string) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
const seenText = (iso: string) => new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** Account (PRD 5.1): who is signed in, the signed-in devices, sign out, and delete account. */
export function AccountSheet({ open, user, onClose, bottomInset }: { open: boolean; user: User; onClose: () => void; bottomInset: number }) {
  // The body mounts each time the sheet opens, so the devices list is always fresh from the server.
  return (
    <Sheet open={open} onClose={onClose} bottomInset={bottomInset}>
      {open && <AccountBody user={user} />}
    </Sheet>
  );
}

function AccountBody({ user }: { user: User }) {
  const t = useTheme();
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    try { setSessions(await listSessions()); setError(null); } catch (e) { setError(asApiError(e)); }
  }, []);
  useEffect(() => {
    let live = true;
    listSessions().then((list) => { if (live) setSessions(list); }, (e) => { if (live) setError(asApiError(e)); });
    return () => { live = false; };
  }, []);

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try { await fn(); } catch (e) { setError(asApiError(e)); } finally { setBusy(null); }
  };
  const scheduled = user.status === 'deletion_scheduled' && user.deleteAfter;

  return (
    <ScrollView style={{ maxHeight: 620 }} showsVerticalScrollIndicator={false}>
        <Text style={[type.title, { color: t.ink }]}>Account</Text>
        <Text style={[styles.sub, { color: t.muted }]}>{user.email} · signed in with {user.signInMethods.map((m) => (m === 'google' ? 'Google' : 'email code')).join(' or ')}</Text>

        {scheduled && (
          <View style={[styles.notice, { backgroundColor: t.well }]}>
            <Text style={[styles.noticeTitle, { color: t.danger }]}>Your account will be deleted on {dateText(user.deleteAfter!)}</Text>
            <Text style={[styles.noticeBody, { color: t.inkSoft }]}>{"Everything in it goes then and can't be brought back. Until that day you can keep it."}</Text>
            <Pill label="Keep my account" variant="accent" size="sm" style={{ marginTop: 12, alignSelf: 'flex-start' }} disabled={busy !== null}
              onPress={() => run('cancel', cancelDeletion)} />
          </View>
        )}

        {error && <View style={[styles.notice, { backgroundColor: t.well }]}><ErrorNotice error={error} compact onRetry={load} /></View>}

        <Text style={[type.section, styles.heading, { color: t.ink }]}>Signed-in devices</Text>
        {!sessions && !error && <ActivityIndicator color={t.muted} style={{ marginVertical: 16 }} />}
        {sessions?.map((s) => (
          <View key={s.id} style={[styles.device, { backgroundColor: t.well }]}>
            <Smartphone size={18} color={t.ink} strokeWidth={2.2} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.deviceName, { color: t.ink }]}>{s.deviceName}{s.current ? ' · this phone' : ''}</Text>
              <Text style={[styles.deviceSeen, { color: t.muted }]}>Last used {seenText(s.lastSeenAt)}{s.appVersion ? ` · Framely ${s.appVersion}` : ''}</Text>
            </View>
            {!s.current && (
              <PressableScale onPress={() => run(s.id, async () => { await signOutDevice(s.id); await load(); })} disabled={busy !== null}
                accessibilityRole="button" accessibilityLabel={`Sign out ${s.deviceName}`} style={[styles.small, { backgroundColor: t.card }]}>
                {busy === s.id ? <ActivityIndicator color={t.ink} /> : <Text style={[styles.smallText, { color: t.ink }]}>Sign out</Text>}
              </PressableScale>
            )}
          </View>
        ))}

        <Pill label="Download my data" icon={Download} variant="soft" style={{ marginTop: 22 }} disabled={busy !== null}
          onPress={() => run('export', downloadMyData)} />
        <Text style={[styles.hint, { color: t.muted }]}>A zip of your designs and every photo as you uploaded it.</Text>

        <Pill label="Privacy policy" icon={Shield} variant="soft" style={{ marginTop: 14 }} disabled={busy !== null}
          onPress={() => run('privacy', openPrivacyPolicy)} />

        <Pill label="Sign out of this phone" icon={LogOut} variant="soft" style={{ marginTop: 14 }} disabled={busy !== null}
          onPress={() => run('signout', signOut)} />

        {!scheduled && (confirmDelete ? (
          <View style={[styles.notice, { backgroundColor: t.well, marginTop: 14 }]}>
            <Text style={[styles.noticeTitle, { color: t.ink }]}>Delete your account?</Text>
            <Text style={[styles.noticeBody, { color: t.inkSoft }]}>
              Your account, designs, photos and settings are deleted after 7 days. Other devices are signed out now. You can change your mind here until then.
            </Text>
            <View style={styles.row}>
              <Pill label="Delete in 7 days" variant="primary" size="sm" disabled={busy !== null} onPress={() => run('delete', async () => { await requestDeletion(); setConfirmDelete(false); await load(); })} />
              <Pill label="Cancel" variant="card" size="sm" disabled={busy !== null} onPress={() => setConfirmDelete(false)} />
            </View>
          </View>
        ) : (
          <PressableScale onPress={() => setConfirmDelete(true)} accessibilityRole="button" accessibilityLabel="Delete account" style={styles.delete}>
            <Trash2 size={16} color={t.danger} strokeWidth={2.2} />
            <Text style={[styles.deleteText, { color: t.danger }]}>Delete account</Text>
          </PressableScale>
        ))}
      </ScrollView>
  );
}

const styles = StyleSheet.create({
  sub: { ...font.medium, fontSize: 14, lineHeight: 20, marginTop: 4, marginBottom: 6 },
  heading: { marginTop: 18, marginBottom: 10 },
  notice: { borderRadius: radius.md, padding: 16, marginTop: 12 },
  noticeTitle: { ...font.bold, fontSize: 15 },
  noticeBody: { ...font.medium, fontSize: 14, lineHeight: 20, marginTop: 4 },
  row: { flexDirection: 'row', gap: 8, marginTop: 12 },
  device: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.md, padding: 14, marginBottom: 8 },
  deviceName: { ...font.bold, fontSize: 15 },
  deviceSeen: { ...font.medium, fontSize: 12, marginTop: 2 },
  small: { height: 34, borderRadius: radius.pill, paddingHorizontal: 14, justifyContent: 'center', minWidth: 80, alignItems: 'center' },
  smallText: { ...font.bold, fontSize: 13 },
  hint: { ...font.medium, fontSize: 12, textAlign: 'center', marginTop: 6 },
  delete: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', paddingVertical: 16, marginTop: 6 },
  deleteText: { ...font.bold, fontSize: 14 },
});
