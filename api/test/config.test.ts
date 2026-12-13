import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from '../src/config';

const full = {
  NODE_ENV: 'development',
  PORT: '8080',
  LOG_LEVEL: 'info',
  DATABASE_URL: 'postgres://framely:pw@localhost:5432/framely',
  S3_ENDPOINT: 'http://localhost:8333',
  S3_REGION: 'ap-south-1',
  S3_BUCKET: 'framely-local',
  S3_ACCESS_KEY_ID: 'framely',
  S3_SECRET_ACCESS_KEY: 'secret',
  S3_FORCE_PATH_STYLE: 'true',
};

describe('config', () => {
  it('reads every setting', () => {
    const c = loadConfig(full, '1.0.0');
    expect(c).toMatchObject({ port: 8080, host: '0.0.0.0', s3: { bucket: 'framely-local', forcePathStyle: true } });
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
});
