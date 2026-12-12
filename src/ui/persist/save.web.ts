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

/** A carousel: one file per slide, numbered so they sort in order. */
export async function saveImages(list: string[], format: ExportFormat, name: string): Promise<string> {
  if (list.length === 1) return saveImage(list[0], format, name);
  for (const [i, b] of list.entries()) {
    await saveImage(b, format, `${name}-${String(i + 1).padStart(2, '0')}`);
    await new Promise((r) => setTimeout(r, 250));
  }
  return `Downloaded ${list.length} slides`;
}
export const saveManyLabel = (n: number) => `Download ${n} slides`;
