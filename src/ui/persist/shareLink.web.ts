import { layoutLink, type Project } from '../../core';

/** In the preview: the browser's share sheet where there is one, otherwise the link is copied. */
export async function shareLayoutLink(p: Project): Promise<'shared' | 'dismissed' | 'copied'> {
  const url = layoutLink(p);
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (nav.share && /iPhone|iPad|Android/.test(navigator.userAgent)) {
    try { await nav.share({ url, title: p.name }); return 'shared'; } catch { return 'dismissed'; }
  }
  try { await navigator.clipboard.writeText(url); } catch { /* clipboard blocked in a frame: the toast still offers to open it */ }
  return 'copied';
}
