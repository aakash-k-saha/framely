import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ContentBody } from '@framely/shared';

/** Where the source pictures and fonts live: api/content/assets in the repo, /srv/content/assets in the image. */
export const CONTENT_ASSETS_DIR = process.env.CONTENT_ASSETS_DIR ?? fileURLToPath(new URL('../../content/assets', import.meta.url));

export const CONTENT_TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.png': 'image/png', '.ttf': 'font/ttf', '.otf': 'font/otf' };

export interface ContentFile { name: string; bytes: Buffer; contentType: string }

/**
 * The source names files by their path under the assets folder (`fonts/Caveat_700Bold.ttf`). This
 * reads each one and renames it to the SHA-256 of its bytes, the name the release and the app use.
 */
export function resolveFiles(body: ContentBody, dir = CONTENT_ASSETS_DIR): { body: ContentBody; files: ContentFile[] } {
  const files = new Map<string, ContentFile>();
  const named = (path: string) => {
    const ext = extname(path).toLowerCase();
    const contentType = CONTENT_TYPES[ext];
    if (!contentType) throw new Error(`${path}: only ${Object.keys(CONTENT_TYPES).join(', ')} files can be published`);
    const bytes = readFileSync(join(dir, path));
    const name = `${createHash('sha256').update(bytes).digest('hex')}${ext}`;
    files.set(name, { name, bytes, contentType });
    return name;
  };
  return {
    body: {
      ...body,
      fonts: body.fonts.map((f) => ({ ...f, file: named(f.file) })),
      artwork: Object.fromEntries(Object.entries(body.artwork).map(([k, a]) => [k, { ...a, file: named(a.file) }])),
    },
    files: [...files.values()],
  };
}
