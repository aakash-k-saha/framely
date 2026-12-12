import { ArrowUpFromLine, Bomb, Blend, Gift, GalleryHorizontalEnd, Layers, PartyPopper, SquareSplitHorizontal, ZoomOut } from 'lucide-react-native';
import { useSyncExternalStore } from 'react';
import type { RevealStyle } from '../core';

/** The reveal style picked last: shared by Play on the canvas and the reveal video, kept while the app is open. */
let current: RevealStyle = 'build';
const listeners = new Set<() => void>();

export function setRevealStyle(s: RevealStyle) {
  current = s;
  listeners.forEach((l) => l());
}

export function useRevealStyle(): RevealStyle {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => current, () => current);
}

export const REVEAL_ICONS: Record<RevealStyle, typeof Layers> = {
  build: Layers, fade: Blend, swipe: SquareSplitHorizontal, pop: PartyPopper, slideshow: GalleryHorizontalEnd, zoom: ZoomOut, explode: Bomb, rise: ArrowUpFromLine, unbox: Gift,
};
