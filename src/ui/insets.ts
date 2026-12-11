import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/** Width above which the web preview shows the app inside an iPhone 14 Plus frame. */
export const DEVICE_FRAME_MIN_WIDTH = 600;

/**
 * Safe-area insets. On a phone they come from the system. In the desktop web preview the
 * app sits inside a drawn iPhone 14 Plus frame, so we use that phone's insets instead.
 */
export function useInsets() {
  const sys = useSafeAreaInsets();
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.innerWidth > DEVICE_FRAME_MIN_WIDTH) {
    return { top: 47, bottom: 34, left: 0, right: 0 };
  }
  // On a phone browser the preview's version switcher sits at the top, so leave room for it.
  if (Platform.OS === 'web') return { ...sys, top: sys.top + 44 };
  return sys;
}
