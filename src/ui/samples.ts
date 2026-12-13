import { getContent } from '../data/content';
import { contentFileUrl } from '../data/contentFiles';

/**
 * Pictures used as artwork on screens (sign-in, intro, Home cards, template thumbnails), from the
 * content release (PRD 7.4). They are never put into a design. Before a release is loaded (or when it
 * has no picture by that name) there is none, and the screen shows its plain background.
 */
export function artUri(name: string): string | undefined {
  const c = getContent();
  const a = c.status === 'ready' ? c.release.artwork[name] : undefined;
  return a ? contentFileUrl(a.file) : undefined;
}

/** The names of every picture in the release, for screens that cycle through them. */
export function artNames(): string[] {
  const c = getContent();
  return c.status === 'ready' ? Object.keys(c.release.artwork) : [];
}
