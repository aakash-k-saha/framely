import { z } from 'zod';

/**
 * Every error the API or the app can show, defined once.
 * The API sends `code`; the app looks up the same entry to show the title, message and action.
 * Wording here is the default; later it can be served by the content API (PRD 7.4).
 */
export const ERROR_ACTIONS = ['retry', 'reload', 'sign_in', 'update_app', 'open_settings', 'none'] as const;
export type ErrorAction = (typeof ERROR_ACTIONS)[number];

export interface ErrorDefinition {
  /** HTTP status the API answers with. */
  status: number;
  title: string;
  message: string;
  action: ErrorAction;
  retryable: boolean;
}

export const ERRORS = {
  NETWORK_OFFLINE: { status: 0, title: "You're offline", message: 'Framely needs a connection to open and save designs. Check your Wi-Fi or mobile data.', action: 'retry', retryable: true },
  VALIDATION_FAILED: { status: 400, title: "That didn't look right", message: 'Some of the information sent to Framely was missing or not valid.', action: 'none', retryable: false },
  AUTH_REQUIRED: { status: 401, title: 'Please sign in', message: 'You need to sign in to continue.', action: 'sign_in', retryable: false },
  AUTH_EXPIRED: { status: 401, title: 'Signed out', message: 'Your sign-in has expired. Sign in again to continue.', action: 'sign_in', retryable: false },
  AUTH_REVOKED: { status: 401, title: 'Signed out on this device', message: 'This device was signed out from another device or for your security. Sign in again to continue.', action: 'sign_in', retryable: false },
  AUTH_CODE_INVALID: { status: 400, title: "That code didn't match", message: 'Check the 6-digit code in the email and try again.', action: 'none', retryable: false },
  AUTH_CODE_EXPIRED: { status: 400, title: 'Code expired', message: 'Sign-in codes work for 10 minutes. Ask for a new code.', action: 'none', retryable: false },
  AUTH_CODE_TOO_MANY_TRIES: { status: 429, title: 'Too many wrong codes', message: 'For your security this code no longer works. Ask for a new code.', action: 'none', retryable: false },
  EMAIL_SEND_FAILED: { status: 502, title: "Couldn't send the email", message: 'Framely could not send your sign-in code. Try again in a moment.', action: 'retry', retryable: true },
  GOOGLE_SIGNIN_UNAVAILABLE: { status: 503, title: 'Google sign-in is not set up', message: 'Google sign-in is not available on this server yet. Use your email instead.', action: 'none', retryable: false },
  GOOGLE_TOKEN_INVALID: { status: 401, title: "Google sign-in didn't work", message: 'Google could not confirm who you are. Try again.', action: 'retry', retryable: true },
  GOOGLE_SIGNIN_FAILED: { status: 502, title: "Google sign-in didn't finish", message: "Google couldn't finish signing you in on this phone. Try again, or sign in with your email.", action: 'retry', retryable: true },
  GOOGLE_EMAIL_NOT_VERIFIED: { status: 401, title: 'Email not verified with Google', message: 'Verify your email address with Google first, or sign in with an email code.', action: 'none', retryable: false },
  SESSION_NOT_FOUND: { status: 404, title: 'Device not found', message: 'This device is already signed out.', action: 'reload', retryable: false },
  FORBIDDEN: { status: 403, title: 'Not allowed', message: "You don't have access to this.", action: 'none', retryable: false },
  NOT_FOUND: { status: 404, title: 'Not found', message: "Framely couldn't find what you asked for.", action: 'none', retryable: false },
  DESIGN_NOT_FOUND: { status: 404, title: 'Design not found', message: 'This design was deleted or is no longer available.', action: 'reload', retryable: false },
  DESIGN_CHANGED_ELSEWHERE: { status: 409, title: 'Changed on another device', message: 'This design was edited on another device after you opened it. Load the latest version to continue.', action: 'reload', retryable: false },
  PHOTO_TOO_LARGE: { status: 413, title: 'Photo too large', message: 'This photo has more pixels than Framely can process.', action: 'none', retryable: false },
  PHOTO_TYPE_NOT_SUPPORTED: { status: 415, title: 'Photo type not supported', message: 'Framely can use JPEG, HEIC and PNG photos.', action: 'none', retryable: false },
  PHOTO_PROCESSING_FAILED: { status: 500, title: "Couldn't prepare the photo", message: 'The photo uploaded but could not be prepared for editing.', action: 'retry', retryable: true },
  UPLOAD_FAILED: { status: 502, title: 'Upload failed', message: "The photo didn't finish uploading.", action: 'retry', retryable: true },
  PHOTOS_PERMISSION_DENIED: { status: 0, title: 'Photos access is off', message: 'Allow Framely to use your photos in Settings to add them to designs.', action: 'open_settings', retryable: false },
  AI_MODEL_MISSING: { status: 0, title: "AI isn't available", message: "Framely's AI model is missing on this phone. Reinstall Framely to restore it.", action: 'none', retryable: false },
  AI_MODEL_LOAD_FAILED: { status: 0, title: "AI isn't available right now", message: "The AI model couldn't start on this phone.", action: 'retry', retryable: true },
  AI_TIMEOUT: { status: 0, title: 'AI took too long', message: 'The AI did not answer in time.', action: 'retry', retryable: true },
  AI_SETTINGS_MISSING: { status: 0, title: "AI isn't available right now", message: "Framely couldn't find the AI settings for this phone's model. Try again later, or update Framely.", action: 'retry', retryable: true },
  CONTENT_UNAVAILABLE: { status: 503, title: "Templates aren't ready", message: "Framely couldn't load its templates and settings. Try again in a moment.", action: 'retry', retryable: true },
  CONTENT_NEEDS_UPDATE: { status: 426, title: 'Update Framely', message: 'A newer version of Framely is needed for the latest templates.', action: 'update_app', retryable: false },
  RATE_LIMITED: { status: 429, title: 'Too many tries', message: 'Please wait a moment and try again.', action: 'retry', retryable: true },
  SERVICE_UNAVAILABLE: { status: 503, title: 'Framely is unavailable', message: "Framely's servers aren't ready right now.", action: 'retry', retryable: true },
  SERVER_ERROR: { status: 500, title: 'Something went wrong', message: 'Framely hit an unexpected problem. It has been recorded.', action: 'retry', retryable: true },
  APP_ERROR: { status: 0, title: 'Something went wrong', message: 'Framely hit an unexpected problem on this phone. It has been recorded.', action: 'retry', retryable: true },
} as const satisfies Record<string, ErrorDefinition>;

export type ErrorCode = keyof typeof ERRORS;
export const ERROR_CODES = Object.keys(ERRORS) as [ErrorCode, ...ErrorCode[]];

/** The one error shape the API sends. */
export const ApiErrorBody = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    title: z.string(),
    message: z.string(),
    action: z.enum(ERROR_ACTIONS),
    retryable: z.boolean(),
    requestId: z.string(),
    /** Extra facts for the Details section, e.g. which fields failed validation. */
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBody>;

/**
 * An error the app caught and could not show on a screen, or a crash, reported so it is not lost
 * (PRD 8: no hidden errors). Never holds the person's photos, captions or prompts.
 */
export const ClientErrorReport = z.object({
  /** The catalogue code, or the error's name for anything else. */
  code: z.string().min(1).max(60),
  requestId: z.string().max(80).nullable(),
  /** Where it happened, e.g. "photo-reading" or "reminders". */
  where: z.string().min(1).max(80),
  message: z.string().max(500),
  stack: z.string().max(4000).nullable(),
  /** Reports that come in a batch, e.g. after the app was offline. */
  at: z.iso.datetime(),
});
export type ClientErrorReport = z.infer<typeof ClientErrorReport>;
export const ClientErrorsRequest = z.object({ errors: z.array(ClientErrorReport).min(1).max(50) });
