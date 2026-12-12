import type { TrendPack } from '../../core';

/** The web preview has no local notifications; the schedule is only made on the phone. */
export async function notificationsAllowed(): Promise<boolean> { return false; }
export async function scheduleTrendAlerts(_packs?: TrendPack[]): Promise<void> {}
export async function scheduleRecapReminder(_on: boolean): Promise<void> {}
export async function syncReminders(_recapOn: boolean): Promise<void> {}
