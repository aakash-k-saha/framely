/**
 * Design tokens. Apple-style restraint: neutral system greys, solid fills,
 * one accent colour, frosted glass for floating surfaces, and the system font.
 */
export const colors = {
  bg: '#F2F2F7',
  ink: '#1C1C1E',
  inkSoft: '#3A3A3C',
  muted: '#8E8E93',
  line: 'rgba(60,60,67,0.12)',
  fill: 'rgba(118,118,128,0.12)',
  glass: 'rgba(255,255,255,0.68)',
  glassStrong: 'rgba(255,255,255,0.84)',
  glassBorder: 'rgba(255,255,255,0.7)',
  accent: '#007AFF',
  accentSoft: 'rgba(0,122,255,0.1)',
  danger: '#FF3B30',
  white: '#FFFFFF',
};

/** System font (SF Pro on iPhone), set by weight. */
export const fonts = {
  regular: { fontWeight: '400' as const },
  medium: { fontWeight: '500' as const },
  semibold: { fontWeight: '600' as const },
  bold: { fontWeight: '700' as const },
  heavy: { fontWeight: '800' as const },
};

export const radius = { sm: 12, md: 18, lg: 26, xl: 32, pill: 999 };

/** Spring presets: snappy for taps, soft for panels. Same values work on device and web. */
export const springs = {
  snappy: { damping: 18, stiffness: 320, mass: 0.6 },
  soft: { damping: 22, stiffness: 180, mass: 0.9 },
  bouncy: { damping: 12, stiffness: 220, mass: 0.7 },
};

export const shadow = {
  card: { shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  float: { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
};

/** Canvas background colours: soft neutrals plus white and black. */
export const backgroundSwatches = ['#FFFFFF', '#F5F2EC', '#EDEBE7', '#E8EDF2', '#EEF0EA', '#F4ECEA', '#D9D9DE', '#1C1C1E'];
