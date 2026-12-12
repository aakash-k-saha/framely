import type { ExportFormat } from './render';

export const SHARE_LABEL = 'Share';

/** In the preview: the browser's own share sheet where it can share files, otherwise an error the sheet shows. */
export async function shareImage(base64: string, format: ExportFormat, name: string): Promise<boolean> {
  const type = format === 'png' ? 'image/png' : 'image/jpeg';
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const file = new File([bytes], `${name.replace(/[^\w-]+/g, '-') || 'Framely'}.${format}`, { type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (!nav.share || !nav.canShare?.({ files: [file] })) throw new Error('This browser cannot share images. On iPhone this opens the share sheet.');
  try {
    await nav.share({ files: [file], title: name });
    return true;
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return false;
    throw e;
  }
}
