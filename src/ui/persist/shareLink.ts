import { Share } from 'react-native';
import { layoutLink, type Project } from '../../core';

/** Opens the iOS share sheet with the layout link. Returns 'shared', or 'dismissed' if the sheet was closed. */
export async function shareLayoutLink(p: Project): Promise<'shared' | 'dismissed' | 'copied'> {
  const res = await Share.share({ url: layoutLink(p), message: `Try my Framely layout "${p.name}". Add your own photos.` });
  return res.action === Share.dismissedAction ? 'dismissed' : 'shared';
}
