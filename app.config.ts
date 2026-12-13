import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * The app's configuration: app.json, plus the services that are switched on per build by environment
 * values (PRD 7.8). Each is either fully on (its value is set) or explicitly off, never half set up:
 *
 * - EAS_PROJECT_ID: the Expo project (from `npx eas-cli@latest init`). On: over-the-air updates from EAS Update
 *   on the build's channel, for builds of the same app version. Off: updates disabled.
 * - EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: the Google OAuth iOS client id. On: "Continue with Google" on sign-in
 *   (its URL scheme is added to the build). Off: email code only.
 * - EXPO_PUBLIC_SENTRY_DSN (read by the app at run time): crash and error reporting. SENTRY_ORG and SENTRY_PROJECT,
 *   with SENTRY_AUTH_TOKEN at build time: source maps uploaded, for readable traces (off in a free local build).
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const env = process.env;
  const projectId = env.EAS_PROJECT_ID?.trim() || null;
  const googleIos = env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || null;
  const plugins: NonNullable<ExpoConfig['plugins']> = [...(config.plugins ?? [])];

  // Google's iOS URL scheme is the client id reversed: 123-abc.apps.googleusercontent.com → com.googleusercontent.apps.123-abc
  if (googleIos) {
    const id = googleIos.replace(/\.apps\.googleusercontent\.com$/, '');
    plugins.push(['@react-native-google-signin/google-signin', { iosUrlScheme: `com.googleusercontent.apps.${id}` }]);
  }

  // Source-map upload runs in the Xcode build and fails it without an organisation, project and auth token, so the
  // plugin is added only with them. Crash reports work without it (EXPO_PUBLIC_SENTRY_DSN), with minified traces.
  const sentryOrg = env.SENTRY_ORG?.trim() || null;
  const sentryProject = env.SENTRY_PROJECT?.trim() || null;
  if (sentryOrg && sentryProject) {
    plugins.push(['@sentry/react-native/expo', { url: 'https://sentry.io/', organization: sentryOrg, project: sentryProject }]);
  }

  return {
    ...(config as ExpoConfig),
    plugins,
    runtimeVersion: { policy: 'appVersion' },
    updates: projectId
      ? { enabled: true, url: `https://u.expo.dev/${projectId}`, checkAutomatically: 'ON_LOAD', fallbackToCacheTimeout: 0 }
      : { enabled: false },
    extra: { ...config.extra, ...(projectId ? { eas: { projectId } } : {}) },
  };
};
