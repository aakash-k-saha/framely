import { z } from 'zod';

/**
 * Every setting the API needs, read once from the environment at start.
 * A missing or invalid value stops the API with a message naming each problem: no defaults
 * are guessed for anything that differs between machines (PRD section 3, "No fallbacks").
 */
const bool = z.enum(['true', 'false']).transform((v) => v === 'true');

const Env = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  PORT: z.coerce.number().int().min(1).max(65535),
  HOST: z.string().min(1).default('0.0.0.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  S3_ENDPOINT: z.url(),
  /** The storage address the phone uses for signed upload and download links (the API may reach storage another way). */
  S3_PUBLIC_ENDPOINT: z.url(),
  S3_REGION: z.string().min(1),
  S3_BUCKET: z.string().min(3),
  /**
   * How the API proves itself to storage: "keys" (the two keys below; local SeaweedFS) or "task-role" (the
   * IAM role AWS gives the running container; hosted, so no storage key exists anywhere).
   */
  S3_CREDENTIALS: z.enum(['keys', 'task-role']),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  S3_FORCE_PATH_STYLE: bool,
  /** Signs access tokens and keys the hashes of codes, refresh tokens and IPs. At least 32 characters. */
  AUTH_SECRET: z.string().min(32, 'must be at least 32 characters'),
  SMTP_URL: z.url({ protocol: /^smtps?$/ }),
  MAIL_FROM: z.string().min(3),
  /** Comma-separated Google OAuth client ids allowed to sign in, or "none" to switch Google sign-in off. */
  GOOGLE_CLIENT_IDS: z.string().min(1),
  /**
   * Browser origins allowed to call the API, comma-separated, or "none". Only for the web design
   * preview on a developer's machine (D-8); refused in production.
   */
  WEB_PREVIEW_ORIGINS: z.string().min(1),
  /** Sentry project DSN for server crashes and errors (D-15), or "none" to switch it off; required in production. */
  SENTRY_DSN: z.union([z.literal('none'), z.url()]),
  /** Who runs Framely and how to reach them, shown on the privacy policy page (GET /privacy). */
  OPERATOR_NAME: z.string().min(2),
  PRIVACY_CONTACT_EMAIL: z.email(),
  /** Proxies in front of the API whose client address to trust: 0 locally, 1 behind the AWS load balancer. Rate limits count by this address. */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(3),
}).refine((e) => e.NODE_ENV !== 'production' || e.WEB_PREVIEW_ORIGINS.trim() === 'none', {
  path: ['WEB_PREVIEW_ORIGINS'],
  message: 'must be "none" in production (the web preview is for development only)',
}).refine((e) => (e.S3_CREDENTIALS === 'keys') === Boolean(e.S3_ACCESS_KEY_ID && e.S3_SECRET_ACCESS_KEY), {
  path: ['S3_ACCESS_KEY_ID'],
  message: 'S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY are needed with S3_CREDENTIALS=keys, and must be left out with task-role',
}).refine((e) => e.NODE_ENV !== 'production' || e.SENTRY_DSN !== 'none', {
  path: ['SENTRY_DSN'],
  message: 'must be set in production (crash reporting is required when hosted)',
});

export type Config = {
  env: 'development' | 'test' | 'production';
  port: number;
  host: string;
  logLevel: z.infer<typeof Env>['LOG_LEVEL'];
  version: string;
  databaseUrl: string;
  /** credentials null: the AWS SDK takes the container's IAM role (S3_CREDENTIALS=task-role). */
  s3: { endpoint: string; publicEndpoint: string; region: string; bucket: string; credentials: { accessKeyId: string; secretAccessKey: string } | null; forcePathStyle: boolean };
  trustProxyHops: number;
  authSecret: string;
  smtpUrl: string;
  mailFrom: string;
  googleClientIds: string[];
  webPreviewOrigins: string[];
  sentryDsn: string | null;
  operator: { name: string; contactEmail: string };
};

export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`The API can't start because its settings are incomplete:\n${problems.map((p) => `  - ${p}`).join('\n')}\nSee api/.env.example for every setting.`);
    this.name = 'ConfigError';
  }
}

export function loadConfig(env: Record<string, string | undefined>, version: string): Config {
  const parsed = Env.safeParse(env);
  if (!parsed.success) {
    throw new ConfigError(parsed.error.issues.map((i) => `${i.path.join('.') || 'environment'}: ${i.message}`));
  }
  const e = parsed.data;
  return {
    env: e.NODE_ENV,
    port: e.PORT,
    host: e.HOST,
    logLevel: e.LOG_LEVEL,
    version,
    databaseUrl: e.DATABASE_URL,
    s3: {
      endpoint: e.S3_ENDPOINT,
      publicEndpoint: e.S3_PUBLIC_ENDPOINT,
      region: e.S3_REGION,
      bucket: e.S3_BUCKET,
      credentials: e.S3_CREDENTIALS === 'keys' ? { accessKeyId: e.S3_ACCESS_KEY_ID!, secretAccessKey: e.S3_SECRET_ACCESS_KEY! } : null,
      forcePathStyle: e.S3_FORCE_PATH_STYLE,
    },
    authSecret: e.AUTH_SECRET,
    smtpUrl: e.SMTP_URL,
    mailFrom: e.MAIL_FROM,
    googleClientIds: list(e.GOOGLE_CLIENT_IDS),
    webPreviewOrigins: list(e.WEB_PREVIEW_ORIGINS),
    sentryDsn: e.SENTRY_DSN === 'none' ? null : e.SENTRY_DSN,
    operator: { name: e.OPERATOR_NAME, contactEmail: e.PRIVACY_CONTACT_EMAIL },
    trustProxyHops: e.TRUST_PROXY_HOPS,
  };
}

/** A comma-separated setting, where "none" means an empty list. */
const list = (v: string) => (v.trim() === 'none' ? [] : v.split(',').map((x) => x.trim()).filter(Boolean));
