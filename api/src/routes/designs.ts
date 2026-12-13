import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ApiErrorBody, Design, DesignIdParams, DesignInput, DesignsResponse, HEADERS, SaveDesignRequest } from '@framely/shared';
import type { AuthService } from '../auth/service';
import type { DesignService } from '../designs/service';
import { toDesign } from '../designs/service';
import type { Events } from '../events';
import { requestLogLine } from '../logging';
import { requireAuth } from './requireAuth';

const errors = { 400: ApiErrorBody, 401: ApiErrorBody, 404: ApiErrorBody, 409: ApiErrorBody };
const deviceOf = (headers: Record<string, unknown>) => (typeof headers[HEADERS.deviceId] === 'string' ? (headers[HEADERS.deviceId] as string) : null);

/** How long one change stream stays open: the access token's life, so a signed-out device stops hearing changes. */
export const EVENTS_STREAM_MS = 15 * 60_000;
const HEARTBEAT_MS = 25_000;

export function designRoutes(auth: AuthService, designs: DesignService, events: Events, opts: { streamMs?: number } = {}): FastifyPluginAsyncZod {
  return async (app) => {
    requireAuth(app, auth);

    app.get('/designs', { config: { logGroup: 'read' }, schema: { tags: ['designs'], querystring: z.object({ deleted: z.enum(['true', 'false']).optional() }), response: { 200: DesignsResponse, ...errors } } }, async (req) => ({
      designs: (await designs.list(req.user.id, { deleted: req.query.deleted === 'true' })).map(toDesign),
    }));

    app.get('/designs/:id', { config: { logGroup: 'read' }, schema: { tags: ['designs'], params: DesignIdParams, response: { 200: Design, ...errors } } }, async (req) =>
      toDesign(await designs.get(req.user.id, req.params.id)),
    );

    app.post('/designs', { config: { logGroup: 'write' }, schema: { tags: ['designs'], body: DesignInput, response: { 201: Design, ...errors } } }, async (req, reply) =>
      reply.status(201).send(toDesign(await designs.create(req.user.id, req.body, deviceOf(req.headers)))),
    );

    app.put('/designs/:id', { config: { logGroup: 'write' }, schema: { tags: ['designs'], params: DesignIdParams, body: SaveDesignRequest, response: { 200: Design, ...errors } } }, async (req) =>
      toDesign(await designs.save(req.user.id, req.params.id, req.body.baseVersion, req.body.design, deviceOf(req.headers))),
    );

    app.delete('/designs/:id', { config: { logGroup: 'write' }, schema: { tags: ['designs'], params: DesignIdParams, response: { 200: Design, ...errors } } }, async (req) =>
      toDesign(await designs.remove(req.user.id, req.params.id, deviceOf(req.headers))),
    );

    app.post('/designs/:id/restore', { config: { logGroup: 'write' }, schema: { tags: ['designs'], params: DesignIdParams, response: { 200: Design, ...errors } } }, async (req) =>
      toDesign(await designs.restore(req.user.id, req.params.id, deviceOf(req.headers))),
    );

    /** Server-Sent Events: one `change` event per design or photo change in this account. */
    app.get('/events', { config: { logGroup: 'read' }, schema: { tags: ['sync'] } }, async (req, reply) => {
      reply.hijack();
      const res = reply.raw;
      // Headers Fastify already prepared (request id, CORS for the web preview) go out with the stream.
      res.writeHead(200, {
        ...(reply.getHeaders() as Record<string, string>),
        'content-type': 'text/event-stream',
        'cache-control': 'no-store',
        connection: 'keep-alive',
      });
      res.write(': connected\n\n');
      const unsubscribe = events.subscribe(req.user.id, (e) => res.write(`event: change\ndata: ${JSON.stringify(e)}\n\n`));
      const beat = setInterval(() => res.write(': heartbeat\n\n'), HEARTBEAT_MS);
      const end = setTimeout(() => res.end(), opts.streamMs ?? EVENTS_STREAM_MS);
      req.raw.on('close', () => {
        // A taken-over reply skips Fastify's onResponse, so the stream writes its own request line.
        req.log.info({ ...requestLogLine(req, reply), status: 200 }, 'request');
        unsubscribe();
        clearInterval(beat);
        clearTimeout(end);
      });
    });
  };
}
