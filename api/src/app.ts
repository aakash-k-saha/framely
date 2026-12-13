import { randomUUID } from 'node:crypto';
import Fastify, { LogController, type FastifyServerOptions } from 'fastify';
import cors from '@fastify/cors';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { jsonSchemaTransform, serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import { HEADERS } from '@framely/shared';
import type { AuthService } from './auth/service';
import type { Check } from './checks';
import type { Db } from './db/client';
import type { ContentService } from './content/service';
import type { DesignService } from './designs/service';
import type { Events } from './events';
import type { PhotoService } from './photos/service';
import type { AiRunService } from './ai/service';
import { aiRoutes, clientErrorRoutes } from './routes/ai';
import { contentRoutes } from './routes/content';
import { designRoutes } from './routes/designs';
import { exportRoutes } from './routes/exportData';
import { photoRoutes } from './routes/photos';
import type { Storage } from './storage';
import { registerErrorHandling } from './errors';
import { REDACT_PATHS, requestIdFrom, requestLogLine } from './logging';
import { authRoutes } from './routes/auth';
import { privacyRoutes, type Operator } from './routes/privacy';
import { healthRoutes } from './routes/health';
import { meRoutes } from './routes/me';
import { runWithTimings } from './timing';

export interface AppOptions {
  version: string;
  env: 'development' | 'test' | 'production';
  logLevel: string;
  checks: Check[];
  /** Accounts and sign-in. Left out only by tests that exercise the framework alone. */
  accounts?: { auth: AuthService; db: Db };
  /** Designs, photos and change events (milestone 3). */
  /** appDb: the pool that runs as framely_app, where row-level security applies (Download my data reads through it). */
  content?: { designs: DesignService; photos: PhotoService; events: Events; storage: Storage; aiRuns: AiRunService; appDb: Db; eventsStreamMs?: number };
  /** Content releases (milestone 5): templates, packs, sizes, flags and AI prompts. */
  releases?: { service: ContentService; storage: Storage };
  /** Browser origins of the local web design preview; empty in production (config refuses otherwise). */
  webPreviewOrigins?: string[];
  /** Proxies in front whose X-Forwarded-For is trusted for the client address (1 behind the AWS load balancer). */
  trustProxyHops?: number;
  /** Who runs the service, named on the privacy page (GET /privacy). */
  operator?: Operator;
  /** Told about every unexpected error (crash reporting, D-15). */
  onUnexpectedError?: (err: unknown, requestId: string, userId: string | null) => void;
  /** Where log lines go; stdout unless a test passes its own stream. */
  logStream?: NodeJS.WritableStream;
}

export async function buildApp(opts: AppOptions) {
  const logger: FastifyServerOptions['logger'] = {
    level: opts.logLevel,
    base: { service: 'api', version: opts.version },
    redact: { paths: REDACT_PATHS, censor: '[redacted]' },
    ...(opts.logStream ? { stream: opts.logStream } : {}),
  };
  const app = Fastify({
    logger,
    // One line per request is written in onResponse below, with every field PRD 7.6 lists.
    logController: new LogController({ disableRequestLogging: true }),
    genReqId: (req) => requestIdFrom(req.headers[HEADERS.requestId], () => `req_${randomUUID()}`),
    requestIdHeader: false,
    bodyLimit: 1024 * 1024,
    // Trust the nearest `hops` proxies (the load balancer), so req.ip is the phone's address.
    trustProxy: (_addr: string, hop: number) => hop < (opts.trustProxyHops ?? 0),
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.decorateRequest('userId', null);
  app.decorateRequest('timings', null as never);
  app.decorateReply('errorCode', null);

  app.addHook('onRequest', (req, reply, done) => {
    req.timings = { dbMs: 0, storageMs: 0 };
    reply.header(HEADERS.requestId, req.id);
    // Security headers (PRD 9). The API answers JSON and files only: nothing may frame it, sniff types, or
    // keep a copy of an account's answers; HTTPS is required once hosted.
    reply.header('x-content-type-options', 'nosniff');
    reply.header('x-frame-options', 'DENY');
    reply.header('referrer-policy', 'no-referrer');
    reply.header('cross-origin-resource-policy', 'same-site');
    if (req.headers.authorization) reply.header('cache-control', 'no-store');
    if (opts.env === 'production') reply.header('strict-transport-security', 'max-age=31536000; includeSubDomains');
    runWithTimings(req.timings, done);
  });
  app.addHook('onResponse', async (req, reply) => {
    const line = requestLogLine(req, reply);
    if (reply.statusCode >= 500) req.log.error(line, 'request');
    else if (reply.statusCode >= 400) req.log.warn(line, 'request');
    else req.log.info(line, 'request');
  });

  registerErrorHandling(app, opts.onUnexpectedError);

  if (opts.webPreviewOrigins?.length) {
    await app.register(cors, {
      origin: opts.webPreviewOrigins,
      allowedHeaders: ['content-type', 'authorization', HEADERS.requestId, HEADERS.deviceId, HEADERS.appVersion],
      exposedHeaders: [HEADERS.requestId],
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    });
  }

  if (opts.env !== 'production') {
    await app.register(swagger, { openapi: { info: { title: 'Framely API', version: opts.version } }, transform: jsonSchemaTransform });
    await app.register(swaggerUi, { routePrefix: '/docs' });
  }

  if (opts.operator) await app.register(privacyRoutes(opts.operator));
  await app.register(healthRoutes({ version: opts.version, startedAt: Date.now(), checks: opts.checks }));
  if (opts.releases) await app.register(contentRoutes(opts.releases.service, opts.releases.storage));
  if (opts.accounts) {
    await app.register(authRoutes(opts.accounts.auth));
    await app.register(meRoutes(opts.accounts.auth, opts.accounts.db));
    if (opts.content) {
      await app.register(designRoutes(opts.accounts.auth, opts.content.designs, opts.content.events, { streamMs: opts.content.eventsStreamMs }));
      await app.register(photoRoutes(opts.accounts.auth, opts.content.photos));
      await app.register(exportRoutes(opts.accounts.auth, opts.accounts.db, opts.content.appDb, opts.content.storage));
      await app.register(aiRoutes(opts.accounts.auth, opts.content.aiRuns));
      await app.register(clientErrorRoutes(opts.accounts.auth));
    }
  }
  return app;
}
