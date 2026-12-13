import { beforeEach, describe, expect, it, vi } from 'vitest';

const signIn = vi.fn();
const api = vi.fn();
const finishSignIn = vi.fn();
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('@react-native-google-signin/google-signin', () => ({
  GoogleSignin: { configure: vi.fn(), signIn: () => signIn(), signOut: async () => null },
  isCancelledResponse: (r: { type: string }) => r.type === 'cancelled',
  isErrorWithCode: (e: unknown) => typeof e === 'object' && e !== null && 'code' in e,
  statusCodes: { SIGN_IN_CANCELLED: 'cancelled', IN_PROGRESS: 'in_progress' },
}));
vi.mock('../client', () => ({ api: (...a: unknown[]) => api(...a), deviceInfo: () => ({ name: 'iPhone', platform: 'ios' }) }));
vi.mock('../account', () => ({ finishSignIn: (r: unknown) => finishSignIn(r) }));

async function load() {
  vi.resetModules();
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = '123-abc.apps.googleusercontent.com';
  return import('../google');
}

describe('Google sign-in', () => {
  beforeEach(() => { signIn.mockReset(); api.mockReset(); finishSignIn.mockReset(); });

  it('is hidden until the app is built with a Google client id', async () => {
    vi.resetModules();
    delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
    const g = await import('../google');
    expect(g.googleSignInAvailable).toBe(false);
    await expect(g.signInWithGoogle()).rejects.toMatchObject({ code: 'GOOGLE_SIGNIN_UNAVAILABLE' });
  });

  it("sends Google's ID token to our API and signs in with what it answers", async () => {
    const g = await load();
    signIn.mockResolvedValue({ type: 'success', data: { idToken: 'google-id-token' } });
    api.mockResolvedValue({ tokens: 't' });
    expect(await g.signInWithGoogle()).toBe(true);
    expect(api.mock.calls[0]!.slice(0, 2)).toEqual(['POST', '/auth/google']);
    expect(api.mock.calls[0]![2]).toMatchObject({ body: { idToken: 'google-id-token', device: { platform: 'ios' } }, auth: false });
    expect(finishSignIn).toHaveBeenCalledWith({ tokens: 't' });
  });

  it('shows nothing when the person closes Google, and a friendly error when Google fails', async () => {
    const g = await load();
    signIn.mockResolvedValue({ type: 'cancelled', data: null });
    expect(await g.signInWithGoogle()).toBe(false);
    signIn.mockRejectedValue({ code: 'cancelled' });
    expect(await g.signInWithGoogle()).toBe(false);
    signIn.mockRejectedValue({ code: 'NETWORK_ERROR' });
    await expect(g.signInWithGoogle()).rejects.toMatchObject({ code: 'GOOGLE_SIGNIN_FAILED', title: "Google sign-in didn't finish", details: { reason: 'NETWORK_ERROR' } });
    expect(api).not.toHaveBeenCalled();
  });
});
