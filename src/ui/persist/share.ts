import { File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';
import type { ExportFormat } from './render';

export const SHARE_LABEL = 'Share';

/**
 * Opens the iOS share sheet with the finished image, so it can go straight to Instagram,
 * Messages, AirDrop or Files. Returns false if the person closed the sheet without choosing.
 */
export async function shareImage(base64: string, format: ExportFormat, name: string): Promise<boolean> {
  if (!(await isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  const file = new File(Paths.cache, `${name.replace(/[^\w-]+/g, '-') || 'Framely'}.${format}`);
  if (file.exists) file.delete();
  file.write(base64, { encoding: 'base64' });
  try {
    await shareAsync(file.uri, {
      mimeType: format === 'png' ? 'image/png' : 'image/jpeg',
      UTI: format === 'png' ? 'public.png' : 'public.jpeg',
      dialogTitle: name,
    });
    return true;
  } finally {
    // The share sheet has finished with the file once shareAsync resolves.
    setTimeout(() => { try { file.delete(); } catch { /* already gone */ } }, 60_000);
  }
}
