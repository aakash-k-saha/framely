import { HEADERS } from '@framely/shared';
import type { FastifyInstance } from 'fastify';
import type { AuthService } from '../auth/service';

/**
 * Every route registered after this in the same plugin needs an access token. The signed-in
 * user and session are on the request; the user id also goes on the request's log line.
 */
export function requireAuth(app: FastifyInstance, auth: AuthService) {
  app.decorateRequest('session', null as never);
  app.decorateRequest('user', null as never);
  app.addHook('onRequest', async (req) => {
    const { user, session } = await auth.authenticate(req.headers.authorization);
    req.userId = user.id;
    req.user = user;
    req.session = session;
  });
}

/** The device id the app sends, so a device can skip its own change events. */
export const deviceOf = (headers: Record<string, unknown>) => (typeof headers[HEADERS.deviceId] === 'string' ? (headers[HEADERS.deviceId] as string) : null);
