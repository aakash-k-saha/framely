import rateLimit from '@fastify/rate-limit';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import {
  ApiErrorBody, CompletePhotoUpload, PhotoAnnotation, PartLinksRequest, PartLinksResponse, Photo, PhotoIdParams, PhotoUploadResponse, StartPhotoUpload, UploadedPartsResponse,
} from '@framely/shared';
import type { AuthService } from '../auth/service';
import type { PhotoService } from '../photos/service';
import { deviceOf, requireAuth } from './requireAuth';

const errors = { 400: ApiErrorBody, 401: ApiErrorBody, 404: ApiErrorBody, 502: ApiErrorBody };
const cfg = { logGroup: 'upload' as const };

export function photoRoutes(auth: AuthService, photos: PhotoService): FastifyPluginAsyncZod {
  return async (app) => {
    // PRD 9: uploads are rate-limited. 600 calls in 15 minutes is about 150 photos.
    await app.register(rateLimit, { max: 600, timeWindow: '15 minutes', errorResponseBuilder: (_req, ctx) => Object.assign(new Error('rate limited'), { statusCode: 429, retryAfterSeconds: Math.ceil(ctx.ttl / 1000) }) });
    requireAuth(app, auth);

    app.post('/photos', { config: cfg, schema: { tags: ['photos'], body: StartPhotoUpload, response: { 201: PhotoUploadResponse, ...errors } } }, async (req, reply) =>
      reply.status(201).send(await photos.start(req.user.id, req.body)),
    );

    app.post('/photos/:id/parts', { config: cfg, schema: { tags: ['photos'], params: PhotoIdParams, body: PartLinksRequest, response: { 200: PartLinksResponse, ...errors } } }, async (req) =>
      photos.partLinks(req.user.id, req.params.id, req.body.partNumbers),
    );

    app.get('/photos/:id/parts', { config: cfg, schema: { tags: ['photos'], params: PhotoIdParams, response: { 200: UploadedPartsResponse, ...errors } } }, async (req) =>
      photos.uploadedParts(req.user.id, req.params.id),
    );

    app.post('/photos/:id/complete', { config: cfg, schema: { tags: ['photos'], params: PhotoIdParams, body: CompletePhotoUpload, response: { 200: Photo, ...errors } } }, async (req) =>
      photos.complete(req.user.id, req.params.id, req.body.parts),
    );

    app.put('/photos/:id/annotation', { config: { logGroup: 'ai' as const }, schema: { tags: ['photos'], params: PhotoIdParams, body: PhotoAnnotation, response: { 200: Photo, ...errors } } }, async (req) =>
      photos.annotate(req.user.id, req.params.id, req.body, deviceOf(req.headers)),
    );

    app.get('/photos/:id', { config: { logGroup: 'read' as const }, schema: { tags: ['photos'], params: PhotoIdParams, response: { 200: Photo, ...errors } } }, async (req) =>
      photos.get(req.user.id, req.params.id),
    );
  };
}
