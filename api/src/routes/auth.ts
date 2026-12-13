import rateLimit from '@fastify/rate-limit';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { ApiErrorBody, EmailStartRequest, EmailStartResponse, EmailVerifyRequest, GoogleSignInRequest, HEADERS, RefreshRequest, SignInResponse, Tokens } from '@framely/shared';
import type { AuthService, RequestMeta } from '../auth/service';

export function requestMeta(req: FastifyRequest): RequestMeta {
  const h = (n: string) => (typeof req.headers[n] === 'string' ? (req.headers[n] as string) : null);
  return { requestId: req.id, ip: req.ip, userAgent: h('user-agent'), appVersion: h(HEADERS.appVersion)?.slice(0, 32) ?? null };
}

const errors = { 400: ApiErrorBody, 401: ApiErrorBody, 429: ApiErrorBody, 502: ApiErrorBody, 503: ApiErrorBody };

/** Sign-in by email code or Google, token refresh. No access token needed here. */
export function authRoutes(auth: AuthService): FastifyPluginAsyncZod {
  return async (app) => {
    // Per-IP limit on top of the per-email limit in the service.
    await app.register(rateLimit, { max: 20, timeWindow: '15 minutes', errorResponseBuilder: (_req, ctx) => Object.assign(new Error('rate limited'), { statusCode: 429, retryAfterSeconds: Math.ceil(ctx.ttl / 1000) }) });
    const cfg = { logGroup: 'auth' as const };

    app.post('/auth/email/start', { config: cfg, schema: { tags: ['auth'], body: EmailStartRequest, response: { 202: EmailStartResponse, ...errors } } }, async (req, reply) => {
      reply.status(202);
      return auth.startEmail(req.body.email, requestMeta(req));
    });

    app.post('/auth/email/verify', { config: cfg, schema: { tags: ['auth'], body: EmailVerifyRequest, response: { 200: SignInResponse, ...errors } } }, async (req) =>
      auth.verifyEmail(req.body.email, req.body.code, req.body.device, requestMeta(req)),
    );

    app.post('/auth/google', { config: cfg, schema: { tags: ['auth'], body: GoogleSignInRequest, response: { 200: SignInResponse, ...errors } } }, async (req) =>
      auth.signInWithGoogle(req.body.idToken, req.body.device, requestMeta(req)),
    );

    app.post('/auth/refresh', { config: cfg, schema: { tags: ['auth'], body: RefreshRequest, response: { 200: Tokens, ...errors } } }, async (req) => auth.refresh(req.body.refreshToken, requestMeta(req)));
  };
}
