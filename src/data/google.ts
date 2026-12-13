import { SignInResponse } from '@framely/shared';
import { GoogleSignin, isCancelledResponse, isErrorWithCode, statusCodes } from '@react-native-google-signin/google-signin';
import { Platform } from 'react-native';
import { finishSignIn } from './account';
import { api, deviceInfo } from './client';
import { ApiError } from './errors';

/**
 * Google sign-in (PRD 5.1, D-14). Shown on iPhone once the app is built with its Google iOS client id
 * (EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID); the API accepts the same id in GOOGLE_CLIENT_IDS.
 * Google gives the phone an ID token; our API checks it with Google and signs the phone in.
 */
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';

export const googleSignInAvailable = Platform.OS === 'ios' && iosClientId.length > 0;

let configured = false;

/** Returns false when the person closed Google's sheet without signing in: nothing to show then. */
export async function signInWithGoogle(): Promise<boolean> {
  if (!googleSignInAvailable) throw ApiError.local('GOOGLE_SIGNIN_UNAVAILABLE');
  if (!configured) {
    GoogleSignin.configure({ iosClientId });
    configured = true;
  }
  let idToken: string | null;
  try {
    const res = await GoogleSignin.signIn();
    if (isCancelledResponse(res)) return false;
    idToken = res.data.idToken;
  } catch (e) {
    if (isErrorWithCode(e) && (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS)) return false;
    throw ApiError.local('GOOGLE_SIGNIN_FAILED', null, { reason: isErrorWithCode(e) ? e.code : String(e) });
  }
  if (!idToken) throw ApiError.local('GOOGLE_SIGNIN_FAILED', null, { reason: 'no_id_token' });
  // Google keeps its own sign-in on the phone; ours is the one that counts, so Google's is ended at once.
  await GoogleSignin.signOut().catch(() => {});
  const res = await api('POST', '/auth/google', { body: { idToken, device: deviceInfo() }, schema: SignInResponse, auth: false });
  await finishSignIn(res);
  return true;
}
