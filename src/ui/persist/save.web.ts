import type { ExportFormat } from './render';

export const SAVE_LABEL = 'Download image';

/** In the web preview the image downloads as a file. */
export async function saveImage(base64: string, format: ExportFormat, name: string): Promise<string> {
  const a = document.createElement('a');
  a.href = `data:image/${format === 'png' ? 'png' : 'jpeg'};base64,${base64}`;
  a.download = `${name.replace(/[^\w-]+/g, '-')}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return 'Downloaded';
}
