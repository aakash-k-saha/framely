import { reportError } from '../../data/report';
import * as Notifications from 'expo-notifications';
import { packStart, upcomingPacks, type TrendPack } from '../../core';
import { release } from '../../data/content';

/**
 * Local notifications only: scheduled on the phone, no server and no push token.
 * - A trend pack's start day (10:00).
 * - The monthly recap, on the 1st at 9:00 (on by default, can be turned off).
 */
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function notificationsAllowed(ask: boolean): Promise<boolean> {
  const now = await Notifications.getPermissionsAsync();
  if (now.granted || !ask || !now.canAskAgain) return now.granted;
  return (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: false, allowSound: false } })).granted;
}

async function cancelKind(kind: string) {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(all.filter((n) => n.content.data?.kind === kind).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

/** Re-plans the "new pack" notifications for every pack that has not started yet. */
export async function scheduleTrendAlerts(packs: TrendPack[] = upcomingPacks()): Promise<void> {
  await cancelKind('trend');
  const words = release().wording.notifications;
  for (const p of packs) {
    const at = new Date(packStart(p));
    at.setHours(10, 0, 0, 0);
    if (at.getTime() <= Date.now()) continue;
    await Notifications.scheduleNotificationAsync({
      content: { title: words.trendTitle.replace('{name}', p.name), body: words.trendBody.replace('{blurb}', p.blurb), data: { kind: 'trend', pack: p.id } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  }
}

/** The monthly recap reminder: on the 1st of every month at 9:00, or off. */
export async function scheduleRecapReminder(on: boolean): Promise<void> {
  await cancelKind('recap');
  if (!on) return;
  await Notifications.scheduleNotificationAsync({
    content: { title: release().wording.notifications.recapTitle, body: release().wording.notifications.recapBody, data: { kind: 'recap' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.MONTHLY, day: 1, hour: 9, minute: 0 },
  });
}

/** Called once the app is ready: asks once, then keeps both kinds of reminder up to date. */
export async function syncReminders(recapOn: boolean): Promise<void> {
  try {
    if (!(await notificationsAllowed(true))) return;
    await scheduleTrendAlerts();
    await scheduleRecapReminder(recapOn);
  } catch (e) {
    // Reminders have no screen of their own: the failure is reported, and the app carries on.
    reportError(e, 'reminders');
  }
}
