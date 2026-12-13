import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/config';

const full = {
  NODE_ENV: 'development',
  PORT: '8080',
  LOG_LEVEL: 'info',
  DATABASE_URL: 'postgres://framely:pw@localhost:5432/framely',
  S3_ENDPOINT: 'http://localhost:8333',
  S3_PUBLIC_ENDPOINT: 'http://localhost:8333',
  S3_REGION: 'ap-south-1',
  S3_BUCKET: 'framely-local',
  S3_CREDENTIALS: 'keys',
  S3_ACCESS_KEY_ID: 'framely',
  S3_SECRET_ACCESS_KEY: 'secret',
  S3_FORCE_PATH_STYLE: 'true',
  AUTH_SECRET: 'x'.repeat(32),
  SMTP_URL: 'smtp://localhost:1025',
  MAIL_FROM: 'Framely <no-reply@framely.local>',
  GOOGLE_CLIENT_IDS: 'a.apps.googleusercontent.com, b.apps.googleusercontent.com',
  WEB_PREVIEW_ORIGINS: 'http://localhost:8081',
  SENTRY_DSN: 'none',
  OPERATOR_NAME: 'Framely',
  PRIVACY_CONTACT_EMAIL: 'privacy@framely.app',
  TRUST_PROXY_HOPS: '0',
};

describe('config', () => {
  it('reads every setting', () => {
    const c = loadConfig(full, '1.0.0');
    expect(c).toMatchObject({ port: 8080, host: '0.0.0.0', s3: { bucket: 'framely-local', forcePathStyle: true }, googleClientIds: ['a.apps.googleusercontent.com', 'b.apps.googleusercontent.com'] });
    expect(loadConfig({ ...full, GOOGLE_CLIENT_IDS: 'none' }, '1').googleClientIds).toEqual([]);
  });

  it('refuses to start and names every missing or invalid setting', () => {
    const { DATABASE_URL: _d, S3_BUCKET: _b, ...rest } = full;
    try {
      loadConfig({ ...rest, PORT: 'eighty' }, '1.0.0');
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(ConfigError);
      const msg = (e as ConfigError).message;
      for (const k of ['DATABASE_URL', 'S3_BUCKET', 'PORT']) expect(msg).toContain(k);
    }
  });

  it('lets the web preview in only outside production', () => {
    expect(loadConfig(full, '1').webPreviewOrigins).toEqual(['http://localhost:8081']);
    expect(() => loadConfig({ ...full, NODE_ENV: 'production' }, '1')).toThrow(/WEB_PREVIEW_ORIGINS/);
    expect(loadConfig({ ...full, NODE_ENV: 'production', WEB_PREVIEW_ORIGINS: 'none', SENTRY_DSN: 'https://k@o1.ingest.sentry.io/2' }, '1').webPreviewOrigins).toEqual([]);
  });

  it('requires crash reporting in production, and can switch it off elsewhere', () => {
    expect(() => loadConfig({ ...full, NODE_ENV: 'production', WEB_PREVIEW_ORIGINS: 'none' }, '1')).toThrow(/SENTRY_DSN/);
    expect(loadConfig(full, '1').sentryDsn).toBeNull();
    expect(loadConfig({ ...full, SENTRY_DSN: 'https://k@o1.ingest.sentry.io/2' }, '1').sentryDsn).toBe('https://k@o1.ingest.sentry.io/2');
  });
  it('takes storage keys only with S3_CREDENTIALS=keys, and none with the task role', () => {
    const { S3_ACCESS_KEY_ID: _a, S3_SECRET_ACCESS_KEY: _s, ...noKeys } = full;
    expect(loadConfig({ ...noKeys, S3_CREDENTIALS: 'task-role' }, '1').s3.credentials).toBeNull();
    expect(loadConfig(full, '1').s3.credentials).toEqual({ accessKeyId: 'framely', secretAccessKey: 'secret' });
    expect(() => loadConfig({ ...full, S3_CREDENTIALS: 'task-role' }, '1')).toThrow(/S3_ACCESS_KEY_ID/);
    expect(() => loadConfig({ ...noKeys, S3_CREDENTIALS: 'keys' }, '1')).toThrow(/S3_ACCESS_KEY_ID/);
  });
});
