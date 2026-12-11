import { createContext, useContext } from 'react';
import { Platform } from 'react-native';

/**
 * Design tokens. Soft grey ground, white cards with diffuse shadows, pill shapes,
 * one signature accent, and Manrope type. No gradients. Light and dark share the layout.
 */
export type ThemeMode = 'light' | 'dark';

export interface Theme {
  mode: ThemeMode;
  bg: string;
  card: string;
  /** Inset wells inside cards (thumbnails, inputs). */
  well: string;
  ink: string;
  inkSoft: string;
  muted: string;
  line: string;
  /** Signature accent and the ink that sits on it. */
  accent: string;
  onAccent: string;
  /** Strong pill buttons. */
  primary: string;
  onPrimary: string;
  danger: string;
  shadow: string;
  shadowOpacity: number;
  /** Frosted surfaces floating over photos and the canvas. */
  glass: string;
  glassLine: string;
  swatches: string[];
}

export const THEMES: Record<ThemeMode, Theme> = {
  light: {
    mode: 'light',
    bg: '#ECECEE', card: '#FFFFFF', well: '#F3F3F5',
    ink: '#141416', inkSoft: '#3A3A3F', muted: '#8E8E95', line: 'rgba(20,20,22,0.07)',
    accent: '#D4F25C', onAccent: '#141416',
    primary: '#141416', onPrimary: '#FFFFFF',
    danger: '#E5484D', shadow: '#1A1A2E', shadowOpacity: 0.07,
    glass: 'rgba(255,255,255,0.78)', glassLine: 'rgba(255,255,255,0.9)',
    swatches: ['#FFFFFF', '#F4F1EC', '#E9E7E2', '#E4E9EE', '#EBEFE4', '#F3E8E5', '#D4F25C', '#141416'],
  },
  dark: {
    mode: 'dark',
    bg: '#0F0F11', card: '#1B1B1E', well: '#242428',
    ink: '#F4F4F6', inkSoft: '#D0D0D6', muted: '#8A8A92', line: 'rgba(255,255,255,0.07)',
    accent: '#B983F2', onAccent: '#FFFFFF',
    primary: '#F4F4F6', onPrimary: '#0F0F11',
    danger: '#FF6369', shadow: '#000000', shadowOpacity: 0.35,
    glass: 'rgba(32,32,36,0.72)', glassLine: 'rgba(255,255,255,0.08)',
    swatches: ['#FFFFFF', '#F4F1EC', '#E9E7E2', '#E4E9EE', '#2A2A2E', '#1B1B1E', '#B983F2', '#0F0F11'],
  },
};

/** Design versions kept side by side so they can be compared. V1 and V2 share a palette. */
export type Variant = 'v1' | 'v2' | 'v3';
export const VARIANTS: { id: Variant; name: string }[] = [
  { id: 'v1', name: 'Soft cards' },
  { id: 'v2', name: 'Soft cards + photo header' },
  { id: 'v3', name: 'Photo-led, orange accent' },
];

const V3: Record<ThemeMode, Theme> = {
  light: {
    mode: 'light',
    bg: '#F4F3F0', card: '#FFFFFF', well: '#F0EEEA',
    ink: '#111113', inkSoft: '#3A3A3F', muted: '#8C8C93', line: 'rgba(17,17,19,0.07)',
    accent: '#FF6A1F', onAccent: '#FFFFFF',
    primary: '#111113', onPrimary: '#FFFFFF',
    danger: '#E5484D', shadow: '#2A1A0E', shadowOpacity: 0.08,
    glass: 'rgba(255,255,255,0.72)', glassLine: 'rgba(255,255,255,0.85)',
    swatches: ['#FFFFFF', '#F4F1EC', '#EDE6DC', '#E4E9EE', '#EBEFE4', '#FBE3D4', '#FF6A1F', '#111113'],
  },
  dark: {
    mode: 'dark',
    bg: '#0C0C0E', card: '#18181B', well: '#232327',
    ink: '#F5F5F7', inkSoft: '#D2D2D8', muted: '#8E8E96', line: 'rgba(255,255,255,0.08)',
    accent: '#FF7A30', onAccent: '#FFFFFF',
    primary: '#F5F5F7', onPrimary: '#0C0C0E',
    danger: '#FF6369', shadow: '#000000', shadowOpacity: 0.4,
    glass: 'rgba(30,30,34,0.62)', glassLine: 'rgba(255,255,255,0.10)',
    swatches: ['#FFFFFF', '#F4F1EC', '#EDE6DC', '#2A2A2E', '#18181B', '#3A2A20', '#FF7A30', '#0C0C0E'],
  },
};

export const themeFor = (v: Variant, m: ThemeMode): Theme => (v === 'v3' ? V3[m] : THEMES[m]);

export const VariantContext = createContext<{ variant: Variant; setVariant: (v: Variant) => void }>({ variant: 'v3', setVariant: () => {} });
export const useVariant = () => useContext(VariantContext).variant;

/** Dark frosted glass that sits on photos in either theme, with white text on it. */
export const photoGlass = (blur = 20) => ({
  backgroundColor: 'rgba(18,18,20,0.38)',
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.16)',
  ...(Platform.OS === 'web' ? ({ backdropFilter: `blur(${blur}px) saturate(150%)`, WebkitBackdropFilter: `blur(${blur}px) saturate(150%)` } as object) : {}),
});

export const ThemeContext = createContext<{ t: Theme; toggle: () => void }>({ t: THEMES.light, toggle: () => {} });
export const useTheme = () => useContext(ThemeContext).t;
export const useThemeToggle = () => useContext(ThemeContext).toggle;

/** Manrope weights. Loaded in App. */
export const font = {
  light: { fontFamily: 'Manrope_300Light' },
  regular: { fontFamily: 'Manrope_400Regular' },
  medium: { fontFamily: 'Manrope_500Medium' },
  semibold: { fontFamily: 'Manrope_600SemiBold' },
  bold: { fontFamily: 'Manrope_700Bold' },
  heavy: { fontFamily: 'Manrope_800ExtraBold' },
};

export const radius = { sm: 14, md: 20, lg: 28, xl: 32, pill: 999 };

/** Spring presets: snappy for taps, soft for sheets. Same values on device and web. */
export const springs = {
  snappy: { damping: 18, stiffness: 320, mass: 0.6 },
  soft: { damping: 24, stiffness: 190, mass: 0.9 },
  bouncy: { damping: 13, stiffness: 230, mass: 0.7 },
};

/** Very soft, diffuse elevation. */
export const lift = (t: Theme, level: 1 | 2 = 1) => ({
  shadowColor: t.shadow,
  shadowOpacity: level === 1 ? t.shadowOpacity : t.shadowOpacity * 1.8,
  shadowRadius: level === 1 ? 24 : 32,
  shadowOffset: { width: 0, height: level === 1 ? 10 : 16 },
  elevation: level === 1 ? 4 : 10,
});

/** Frosted glass: translucent fill plus a real backdrop blur where the platform supports it. */
export const glass = (t: Theme, blur = 24) => ({
  backgroundColor: t.glass,
  borderWidth: 1,
  borderColor: t.glassLine,
  ...(Platform.OS === 'web' ? ({ backdropFilter: `blur(${blur}px) saturate(160%)`, WebkitBackdropFilter: `blur(${blur}px) saturate(160%)` } as object) : {}),
});

/** Type scale on an 8 pt rhythm: big tight display, quiet small labels. */
export const type = {
  display: { ...font.heavy, fontSize: 40, lineHeight: 44, letterSpacing: -1.8 },
  displayLight: { ...font.light, fontSize: 40, lineHeight: 44, letterSpacing: -1.6 },
  title: { ...font.heavy, fontSize: 24, lineHeight: 28, letterSpacing: -0.8 },
  section: { ...font.bold, fontSize: 18, letterSpacing: -0.4 },
  body: { ...font.medium, fontSize: 15, lineHeight: 21 },
  label: { ...font.semibold, fontSize: 12, letterSpacing: 0.1 },
  caption: { ...font.medium, fontSize: 12 },
};
