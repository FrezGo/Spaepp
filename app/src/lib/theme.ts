// Späpp design tokens (Material 3 Expressive). Light values match /design/theme.js.
// Design rules: /design/README.md

/** Light scheme: Späpp's own spinach-green palette. */
export const lightPalette = {
  primary: '#1B6B43', // Spinat: main actions, best-price cookie
  onPrimary: '#FFFFFF',
  primaryContainer: '#A6F4C1', // Minze
  onPrimaryContainer: '#00210F',
  secondaryContainer: '#D2E8D6', // Salbei: chips, tonal buttons
  onSecondaryContainer: '#0F1F15',
  tertiaryContainer: '#FFE24D', // Angebotsgelb: only for saving money
  onTertiaryContainer: '#221B00',
  infoContainer: '#C9E1F7',
  onInfoContainer: '#0B1D2B',
  toolbar: '#1B3B28', // floating toolbar
  onToolbar: '#D7F0DF',
  surface: '#F4FBF4',
  surfaceContainer: '#E9F1EA', // screen background
  surfaceContainerHigh: '#E1EAE2', // pressed rows
  surfaceContainerLowest: '#FFFFFF', // list rows and cards
  surfaceDone: '#DFE8E0', // checked rows
  onSurface: '#161D18',
  onSurfaceVariant: '#3F4941',
  outline: '#8F9A91',
  outlineVariant: '#BFD3C3',
  error: '#8C1D18',
  errorContainer: '#FFDAD5',
  onErrorContainer: '#410002',
  shadow: '#0A2816',
};

export type Palette = typeof lightPalette;
export type ColorScheme = 'light' | 'dark';

/** Dark scheme: same roles, tones from the M3 tonal palettes of spinach green. */
export const darkPalette: Palette = {
  primary: '#8BD7A6',
  onPrimary: '#00391E',
  primaryContainer: '#00522E',
  onPrimaryContainer: '#A6F4C1',
  secondaryContainer: '#374B3D',
  onSecondaryContainer: '#D2E8D6',
  tertiaryContainer: '#EBCF3C', // Angebotsgelb stays bright: it marks savings
  onTertiaryContainer: '#221B00',
  infoContainer: '#24455F',
  onInfoContainer: '#C9E1F7',
  toolbar: '#2C4D39',
  onToolbar: '#D7F0DF',
  surface: '#0F1511',
  surfaceContainer: '#0F1511', // screen background
  surfaceContainerHigh: '#2A322D',
  surfaceContainerLowest: '#1B221D', // rows lift off the background, as in light mode
  surfaceDone: '#141A16',
  onSurface: '#DEE4DD',
  onSurfaceVariant: '#BFC9C0',
  outline: '#89938A',
  outlineVariant: '#3F4941',
  error: '#FFB4AB',
  errorContainer: '#93000A',
  onErrorContainer: '#FFDAD6',
  shadow: '#000000',
};

/** Material You roles (Android 12+ system colours) mapped onto Späpp's palette roles. */
type DynamicRole = string;
const DYNAMIC_MAP: Record<ColorScheme, Partial<Record<keyof Palette, DynamicRole>>> = {
  light: {
    primary: 'primary',
    onPrimary: 'onPrimary',
    primaryContainer: 'primaryContainer',
    onPrimaryContainer: 'onPrimaryContainer',
    secondaryContainer: 'secondaryContainer',
    onSecondaryContainer: 'onSecondaryContainer',
    infoContainer: 'tertiaryContainer',
    onInfoContainer: 'onTertiaryContainer',
    toolbar: 'onPrimaryFixedVariant',
    onToolbar: 'primaryFixed',
    surface: 'surface',
    surfaceContainer: 'surfaceContainer',
    surfaceContainerHigh: 'surfaceContainerHighest',
    surfaceContainerLowest: 'surfaceContainerLowest',
    surfaceDone: 'surfaceContainerHighest',
    onSurface: 'onSurface',
    onSurfaceVariant: 'onSurfaceVariant',
    outline: 'outline',
    outlineVariant: 'outlineVariant',
  },
  dark: {
    primary: 'primary',
    onPrimary: 'onPrimary',
    primaryContainer: 'primaryContainer',
    onPrimaryContainer: 'onPrimaryContainer',
    secondaryContainer: 'secondaryContainer',
    onSecondaryContainer: 'onSecondaryContainer',
    infoContainer: 'tertiaryContainer',
    onInfoContainer: 'onTertiaryContainer',
    toolbar: 'primaryContainer',
    onToolbar: 'onPrimaryContainer',
    surface: 'surface',
    surfaceContainer: 'surface',
    surfaceContainerHigh: 'surfaceContainerHighest',
    surfaceContainerLowest: 'surfaceContainerHigh',
    surfaceDone: 'surfaceContainerLow',
    onSurface: 'onSurface',
    onSurfaceVariant: 'onSurfaceVariant',
    outline: 'outline',
    outlineVariant: 'outlineVariant',
  },
};

/**
 * Builds the palette for a scheme. With `systemColor` (a lookup of Android's Material You
 * colours, or null when the phone has none) the green roles follow the phone's colours.
 * Offer yellow and error red keep their meaning and never change.
 */
export function buildPalette(scheme: ColorScheme, systemColor: ((role: string, scheme: ColorScheme) => string | null) | null): Palette {
  const base = scheme === 'dark' ? darkPalette : lightPalette;
  if (!systemColor) return base;
  const out = { ...base };
  for (const [key, role] of Object.entries(DYNAMIC_MAP[scheme]) as [keyof Palette, DynamicRole][]) {
    const value = systemColor(role, scheme);
    if (value && /^#[0-9a-f]{6}$/i.test(value)) out[key] = value;
  }
  return out;
}

/** Google Sans Flex ships as static weights; React Native picks the weight by family name. */
export const font = {
  regular: 'GoogleSansFlex_400Regular',
  medium: 'GoogleSansFlex_500Medium',
  semibold: 'GoogleSansFlex_600SemiBold',
  bold: 'GoogleSansFlex_700Bold',
  extrabold: 'GoogleSansFlex_800ExtraBold',
};

export const type = {
  priceHero: { fontFamily: font.extrabold, fontSize: 66, lineHeight: 70, letterSpacing: -1.5 },
  display: { fontFamily: font.bold, fontSize: 40, lineHeight: 46, letterSpacing: -0.5 },
  title: { fontFamily: font.bold, fontSize: 32, lineHeight: 38, letterSpacing: -0.3 },
  bar: { fontFamily: font.semibold, fontSize: 22, lineHeight: 28 },
  item: { fontFamily: font.medium, fontSize: 17, lineHeight: 22 },
  label: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20 },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22 },
  hint: { fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
} as const;

export const shape = {
  groupOuter: 24,
  groupInner: 6,
  groupGap: 3,
  card: 28,
  field: 18,
  fab: 20,
  full: 999,
};

/** Corner radii for a row inside a grouped list: round outer ends, tight inner corners. */
export function segmentRadius(index: number, count: number) {
  const top = index === 0 ? shape.groupOuter : shape.groupInner;
  const bottom = index === count - 1 ? shape.groupOuter : shape.groupInner;
  return {
    borderTopLeftRadius: top,
    borderTopRightRadius: top,
    borderBottomLeftRadius: bottom,
    borderBottomRightRadius: bottom,
  };
}

/** M3 Expressive spring tokens. Spatial motion may overshoot, effects (colour, opacity) never. */
export const springs = {
  spatialFast: { stiffness: 1400, damping: 2 * 0.9 * Math.sqrt(1400), mass: 1 },
  spatialDefault: { stiffness: 700, damping: 2 * 0.9 * Math.sqrt(700), mass: 1 },
  spatialSlow: { stiffness: 300, damping: 2 * 0.9 * Math.sqrt(300), mass: 1 },
  effectsFast: { stiffness: 3800, damping: 2 * Math.sqrt(3800), mass: 1 },
};

/** Shapes from the M3 Expressive shape library, as SVG paths in a 100×100 box. */
function polarShape(lobes: number, depth: number) {
  const pts: string[] = [];
  for (let i = 0; i < 120; i++) {
    const t = (2 * Math.PI * i) / 120;
    const r = 50 * (1 - depth + depth * Math.cos(lobes * t));
    pts.push(`${(50 + r * Math.cos(t)).toFixed(1)} ${(50 + r * Math.sin(t)).toFixed(1)}`);
  }
  return `M${pts.join(' L')}Z`;
}

export const shapes = {
  /** 12-sided cookie: only for the cheapest store / brand mark. */
  cookie: polarShape(12, 0.06),
  /** Burst: only for discounts. */
  burst: polarShape(10, 0.13),
  /** Four-leaf clover: avatars. */
  clover: polarShape(4, 0.16),
  /** Soft 6-lobe flower: avatars. */
  flower: polarShape(6, 0.1),
};
