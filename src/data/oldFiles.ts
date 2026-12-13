import { Directory, Paths } from 'expo-file-system';

/**
 * Before accounts, Framely kept designs, settings and photo copies in Documents/framely and read a
 * test model from Documents/models. Nothing reads them now (the server is the one source, PRD 4),
 * so they are deleted once at start rather than left on the phone.
 */
export function removeOldFiles(): void {
  for (const d of [new Directory(Paths.document, 'framely'), new Directory(Paths.document, 'models')]) {
    try {
      if (d.exists) d.delete();
    } catch {
      /* tried again at the next start */
    }
  }
}
