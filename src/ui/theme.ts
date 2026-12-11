/** Design tokens: one soft palette, type scale, radii and motion, shared by every component. */
export const colors = {
  bgTop: '#F4F0FF',
  bgMid: '#FBF3F6',
  bgBottom: '#EEF7F5',
  ink: '#1B1530',
  inkSoft: '#4A4466',
  muted: '#8E88A8',
  line: 'rgba(27,21,48,0.08)',
  glass: 'rgba(255,255,255,0.62)',
  glassStrong: 'rgba(255,255,255,0.82)',
  glassBorder: 'rgba(255,255,255,0.9)',
  accent: '#7A5CFA',
  accentSoft: '#EDE7FF',
  peach: '#FFB59E',
  pink: '#FF8DB8',
  mint: '#7FD8C3',
  sky: '#9CC8FF',
  danger: '#F0567A',
  white: '#FFFFFF',
};

/** The AI's signature gradient: violet into pink into peach. */
export const aiGradient = ['#7A5CFA', '#C86BEF', '#FF8DB8', '#FFB59E'] as const;

export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  heavy: 'PlusJakartaSans_800ExtraBold',
};

export const radius = { sm: 12, md: 18, lg: 26, xl: 34, pill: 999 };

/** Spring presets: snappy for taps, soft for panels. Same values work on device and web. */
export const springs = {
  snappy: { damping: 18, stiffness: 320, mass: 0.6 },
  soft: { damping: 22, stiffness: 180, mass: 0.9 },
  bouncy: { damping: 12, stiffness: 220, mass: 0.7 },
};

export const shadow = {
  card: { shadowColor: '#2A1E5C', shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 8 },
  float: { shadowColor: '#2A1E5C', shadowOpacity: 0.18, shadowRadius: 30, shadowOffset: { width: 0, height: 14 }, elevation: 12 },
};

/** Soft background colours for the canvas. */
export const backgroundSwatches = ['#FFFFFF', '#F6F1EA', '#FDE7EF', '#EAE4FF', '#E2F4EF', '#E3EEFF', '#FFF1D6', '#1B1530'];
