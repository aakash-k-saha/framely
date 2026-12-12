import { Linking } from 'react-native';
import { decodeLayout, layoutCodeFrom, type Project } from '../core';

/**
 * Shared layout links: iOS hands the app a framely.app/l/#… or framely://layout#… link, and
 * the layout is decoded right here on the phone. The preview uses `openLayoutUrl` to act out
 * a friend tapping the link.
 */
type Listener = (p: Project) => void;
const listeners = new Set<Listener>();

export function openLayoutUrl(url: string | null | undefined): boolean {
  const code = url ? layoutCodeFrom(url) : null;
  const p = code ? decodeLayout(code) : null;
  if (!p) return false;
  listeners.forEach((l) => l(p));
  return true;
}

export function onSharedLayout(l: Listener): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** Starts listening for links: the one that launched the app, and any later ones. */
export function watchLinks(): () => void {
  void Linking.getInitialURL().then(openLayoutUrl).catch(() => undefined);
  const sub = Linking.addEventListener?.('url', (e) => { openLayoutUrl(e.url); });
  return () => sub?.remove();
}
