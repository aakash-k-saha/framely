import { API_URL } from './client';

/** Pictures and fonts of a content release, named by the hash of their bytes (PRD 7.4). */
export const contentFileUrl = (name: string) => `${API_URL}/content/files/${name}`;

/** The browser caches them itself (they are served as immutable). */
export async function contentFile(name: string): Promise<string> {
  return contentFileUrl(name);
}
