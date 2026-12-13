import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { ApiErrorBody, ContentRelease, HEADERS } from '@framely/shared';
import type { ContentService } from '../content/service';

/**
 * GET /content: the current content release (PRD 7.4). Public, like the sign-in screen that may show
 * its wording; it holds nothing personal. An app older than the release's minAppVersion gets 426.
 */
export function contentRoutes(content: ContentService): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/content', {
      config: { logGroup: 'read' as const },
      schema: { tags: ['content'], response: { 200: ContentRelease, 400: ApiErrorBody, 426: ApiErrorBody, 503: ApiErrorBody } },
    }, async (req, reply) => {
      const v = req.headers[HEADERS.appVersion];
      const release = await content.current(Array.isArray(v) ? v[0] : v);
      reply.header('cache-control', 'no-cache');
      return release;
    });
  };
}
