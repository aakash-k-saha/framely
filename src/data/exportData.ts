import { File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import { API_URL, authorizedHeaders, dropAccessToken } from './client';
import { ApiError } from './errors';

/** Download my data (PRD 5.1): the server's zip, then the share sheet to save it to Files or send it. */
export async function downloadMyData(): Promise<void> {
  const file = new File(Paths.cache, `framely-export-${new Date().toISOString().slice(0, 10)}.zip`);
  if (file.exists) file.delete();
  try {
    await File.downloadFileAsync(`${API_URL}/me/export`, file, { headers: await authorizedHeaders() });
  } catch (e) {
    if (String(e).includes('401')) dropAccessToken();
    throw ApiError.local('NETWORK_OFFLINE', null, { reason: String(e) });
  }
  try {
    if (!(await isAvailableAsync())) throw ApiError.local('SERVER_ERROR', null, { reason: 'Sharing is not available on this device' });
    await shareAsync(file.uri, { mimeType: 'application/zip', UTI: 'public.zip-archive', dialogTitle: 'Your Framely data' });
  } finally {
    if (file.exists) file.delete();
  }
}
