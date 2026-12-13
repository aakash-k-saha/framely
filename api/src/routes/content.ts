import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ApiErrorBody, ContentFileName, ContentRelease, HEADERS } from '@framely/shared';
import { CONTENT_TYPES } from '../content/files';
import { contentFileKey, type ContentService } from '../content/service';
import { AppError } from '../errors';
import type { Storage } from '../storage';

/**
 * GET /content: the current content release (PRD 7.4). Public, like the sign-in screen that shows its
 * artwork; it holds nothing personal. An app older than the release's minAppVersion gets 426.
 * GET /content/files/:name: a picture or font of a release. Named by the hash of its bytes, so it can be
 * cached forever.
 */
export function contentRoutes(content: ContentService, storage: Pick<Storage, 'stream'>): FastifyPluginAsyncZod {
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

    app.get('/content/files/:name', {
      config: { logGroup: 'read' as const },
      schema: { tags: ['content'], params: z.object({ name: ContentFileName }), response: { 400: ApiErrorBody, 404: ApiErrorBody } },
    }, async (req, reply) => {
      const name = req.params.name;
      let body: NodeJS.ReadableStream;
      try {
        body = await storage.stream(contentFileKey(name));
      } catch (e) {
        if ((e as { name?: string }).name === 'NoSuchKey') throw new AppError('NOT_FOUND', { file: name });
        throw e;
      }
      reply.header('content-type', CONTENT_TYPES[name.slice(name.lastIndexOf('.'))] ?? 'application/octet-stream');
      reply.header('cache-control', 'public, max-age=31536000, immutable');
      return reply.send(body as never);
    });
  };
}
