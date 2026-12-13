/**
 * The settings screens use. They are stored on the server with the account (`src/data/account.ts`,
 * `user_settings`); the app keeps them in memory only.
 */
export interface Prefs {
  theme: 'light' | 'dark' | null;
  onboarded: boolean;
  /** Monthly recap: build it on the 1st and send a reminder. On by default. */
  recap: boolean;
  /** The month (YYYY-MM) whose recap was last made, so it is made once. */
  recapDone?: string;
  /** The recap design for that month, and whether its Home card was hidden. */
  recapId?: string;
  recapHidden?: boolean;
}
