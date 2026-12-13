import { z } from 'zod';

export const HealthResponse = z.object({
  status: z.literal('ok'),
  version: z.string(),
  uptimeSeconds: z.number(),
});
export type HealthResponse = z.infer<typeof HealthResponse>;

export const DependencyCheck = z.object({
  name: z.string(),
  ok: z.boolean(),
  ms: z.number(),
  /** Why the check failed, in plain words. */
  error: z.string().optional(),
});
export type DependencyCheck = z.infer<typeof DependencyCheck>;

export const ReadyResponse = z.object({
  status: z.literal('ready'),
  checks: z.array(DependencyCheck),
});
export type ReadyResponse = z.infer<typeof ReadyResponse>;
