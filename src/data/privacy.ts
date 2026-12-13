import { Linking } from 'react-native';
import { API_URL } from './client';
import { ApiError } from './errors';

/** The privacy policy page the API serves (PRD 9), opened in the browser. */
export async function openPrivacyPolicy(): Promise<void> {
  if (!API_URL) throw ApiError.local('SERVICE_UNAVAILABLE', null, { reason: 'This build has no server address (EXPO_PUBLIC_API_URL).' });
  await Linking.openURL(`${API_URL}/privacy`);
}
