import { describe, expect, it, vi } from 'vitest';

const init = vi.fn();
vi.mock('@sentry/react-native', () => ({ init: (o: unknown) => init(o), setUser: vi.fn(), wrap: (c: unknown) => c }));

describe('crash reporting', () => {
  it('is off without a DSN, and never sends emails, signed links or console lines', async () => {
    vi.resetModules();
    delete process.env.EXPO_PUBLIC_SENTRY_DSN;
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    (await import('../crash')).startCrashReporting();
    expect(init).not.toHaveBeenCalled();
    expect(info).toHaveBeenCalledWith(expect.stringContaining('crash reporting is off'));

    vi.resetModules();
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://key@o1.ingest.sentry.io/1';
    (await import('../crash')).startCrashReporting();
    const o = init.mock.calls[0]![0];
    expect(o).toMatchObject({ dsn: 'https://key@o1.ingest.sentry.io/1', sendDefaultPii: false });
    expect(o.beforeSend({ user: { id: 'u1', email: 'a@example.com', ip_address: '1.2.3.4' }, request: { url: 'https://s3/x?X-Amz-Signature=abc', data: 'body' } }))
      .toEqual({ user: { id: 'u1' }, request: { url: 'https://s3/x' } });
    expect(o.beforeBreadcrumb({ category: 'fetch', data: { url: 'https://api/x?token=1' } })).toEqual({ category: 'fetch', data: { url: 'https://api/x' } });
    expect(o.beforeBreadcrumb({ category: 'console', message: 'anything' })).toBeNull();
    delete process.env.EXPO_PUBLIC_SENTRY_DSN;
    info.mockRestore();
  });
});
