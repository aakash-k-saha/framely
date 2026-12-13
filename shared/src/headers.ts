/** HTTP headers the app and the API agree on. */
export const HEADERS = {
  /** Set by the API on every response; the app may send one to continue a trace. */
  requestId: 'x-request-id',
  /** A random id the app makes once per install, so logs can tell devices apart. */
  deviceId: 'x-device-id',
  /** The app's version, e.g. 1.0.0, so logs and content releases can tell builds apart. */
  appVersion: 'x-app-version',
} as const;
