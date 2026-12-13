import * as Sentry from '@sentry/react-native';
import appJson from '../../app.json';

/**
 * Crash reporting (PRD 8, decision D-15): crashes and errors nobody caught go to Sentry, with the app
 * version and the account id, never the email, photos, captions or prompts. Errors the app catches
 * itself are shown on screen or reported to the Framely API (report.ts), with their request id.
 *
 * On when the build sets EXPO_PUBLIC_SENTRY_DSN; off otherwise, and the app says so once in the log.
 */
const DSN = (process.env.EXPO_PUBLIC_SENTRY_DSN ?? '').trim();
export const crashReportingOn = DSN.length > 0;

/** Signed links and tokens must never leave the phone in a report: query strings are cut from URLs. */
const stripQuery = (url: unknown) => (typeof url === 'string' ? url.split('?')[0] : url);

export function startCrashReporting(): void {
  if (!crashReportingOn) {
    console.info('[framely] crash reporting is off: this build has no EXPO_PUBLIC_SENTRY_DSN');
    return;
  }
  Sentry.init({
    dsn: DSN,
    release: `framely@${appJson.expo.version}`,
    environment: process.env.EXPO_PUBLIC_APP_ENV ?? (typeof __DEV__ !== 'undefined' && __DEV__ ? 'development' : 'production'),
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend(event) {
      if (event.user) event.user = { id: event.user.id };
      if (event.request) event.request = { url: stripQuery(event.request.url) as string | undefined };
      return event;
    },
    beforeBreadcrumb(crumb) {
      if (crumb.data?.url) crumb.data = { ...crumb.data, url: stripQuery(crumb.data.url) };
      // Console lines can hold anything the app printed; they stay on the phone.
      return crumb.category === 'console' ? null : crumb;
    },
  });
}

/** The signed-in account's id (or none after sign-out), so a crash can be matched to the account's logs. */
export function setCrashUser(userId: string | null): void {
  if (crashReportingOn) Sentry.setUser(userId ? { id: userId } : null);
}

export const withCrashReporting = Sentry.wrap;
