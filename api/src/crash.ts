import * as Sentry from '@sentry/node';

export type CrashReport = (err: unknown, context: { requestId?: string; userId?: string | null; job?: string }) => void;

/**
 * Crash reporting (PRD D-15): errors that are not one of ours go to Sentry, tagged with the request id
 * that the app shows the user, so a support message can be matched to the stack trace.
 * Only the account id is sent: no emails, no IP addresses, no request bodies or headers.
 * Returns null when SENTRY_DSN is "none" (local and tests); production config refuses "none".
 */
export function startCrashReporting(dsn: string | null, release: string, environment: string): CrashReport | null {
  if (!dsn) return null;
  Sentry.init({
    dsn,
    release: `framely-api@${release}`,
    environment,
    // Every category off: Sentry 11 collects all of these by default. `satisfies` breaks the build when an SDK update adds one.
    dataCollection: {
      userInfo: false, cookies: false, httpHeaders: { request: false, response: false }, httpBodies: [], urlQueryParams: false,
      graphQL: { document: false, variables: false }, genAI: { inputs: false, outputs: false }, mcp: { inputs: false, outputs: false },
      databaseQueryData: false, queues: false, stackFrameVariables: false, frameContextLines: 5,
    } satisfies Sentry.ExhaustiveDataCollection,
    tracesSampleRate: 0,
    // Our own error handler reports unexpected errors; nothing else is captured automatically.
    defaultIntegrations: false,
    integrations: [Sentry.onUncaughtExceptionIntegration(), Sentry.onUnhandledRejectionIntegration(), Sentry.linkedErrorsIntegration()],
    beforeSend: scrubEvent,
  });
  return (err, { requestId, userId, job }) => {
    Sentry.withScope((scope) => {
      if (requestId) scope.setTag('request_id', requestId);
      if (job) scope.setTag('job', job);
      if (userId) scope.setUser({ id: userId });
      Sentry.captureException(err);
    });
  };
}

/** Keeps only the account id and drops request data, in case anything adds it later. */
export function scrubEvent<E extends { user?: { id?: string | number } | undefined; request?: unknown; server_name?: string }>(event: E): E {
  const id = event.user?.id;
  event.user = id === undefined ? undefined : { id };
  delete event.request;
  delete event.server_name;
  return event;
}
