import { z } from 'zod';

/** Where a sign-in comes from, so the devices list can name each one. */
export const DeviceInfo = z.object({
  name: z.string().trim().min(1).max(80),
  platform: z.enum(['ios', 'android', 'web']),
});
export type DeviceInfo = z.infer<typeof DeviceInfo>;

/** Phone keyboards add spaces and capitals; trim and lower-case before checking. */
const EmailInput = z.string().trim().toLowerCase().pipe(z.email().max(254));

export const EmailStartRequest = z.object({ email: EmailInput });
export const EmailStartResponse = z.object({
  /** When the code stops working (ISO time). */
  expiresAt: z.iso.datetime(),
});

export const EmailVerifyRequest = z.object({
  email: EmailInput,
  code: z.string().regex(/^\d{6}$/, 'The code is 6 digits'),
  device: DeviceInfo,
});

export const GoogleSignInRequest = z.object({
  /** The ID token Google Sign-In gives the app. */
  idToken: z.string().min(20).max(8192),
  device: DeviceInfo,
});

export const RefreshRequest = z.object({ refreshToken: z.string().min(20).max(200) });

export const AccountStatus = z.enum(['active', 'deletion_scheduled']);

export const User = z.object({
  id: z.uuid(),
  email: z.email(),
  status: AccountStatus,
  /** Set while deletion is scheduled: when the account and its data are removed for good. */
  deleteAfter: z.iso.datetime().nullable(),
  signInMethods: z.array(z.enum(['email', 'google'])),
  createdAt: z.iso.datetime(),
});
export type User = z.infer<typeof User>;

export const Tokens = z.object({
  accessToken: z.string(),
  /** When the access token expires (ISO time); refresh before then. */
  accessTokenExpiresAt: z.iso.datetime(),
  refreshToken: z.string(),
});
export type Tokens = z.infer<typeof Tokens>;

export const SignInResponse = z.object({ user: User, sessionId: z.uuid(), tokens: Tokens });
export type SignInResponse = z.infer<typeof SignInResponse>;

export const Settings = z.object({
  theme: z.enum(['light', 'dark']).nullable(),
  onboarded: z.boolean(),
  recapEnabled: z.boolean(),
  recapLastMonth: z.string().regex(/^\d{4}-\d{2}$/).nullable(),
  recapDesignId: z.uuid().nullable(),
  recapHidden: z.boolean(),
});
export type Settings = z.infer<typeof Settings>;
export const SettingsPatch = Settings.partial().refine((p) => Object.keys(p).length > 0, 'Send at least one setting');

export const MeResponse = z.object({ user: User, settings: Settings });
export type MeResponse = z.infer<typeof MeResponse>;

export const Session = z.object({
  id: z.uuid(),
  deviceName: z.string(),
  platform: z.string(),
  appVersion: z.string().nullable(),
  createdAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
  /** True for the session making this request. */
  current: z.boolean(),
});
export type Session = z.infer<typeof Session>;
export const SessionsResponse = z.object({ sessions: z.array(Session) });

export const DeletionResponse = z.object({ user: User });
