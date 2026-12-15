// Späpp design tokens (Material 3 Expressive). Same values as /design/theme.js.
// Design rules: /design/README.md

export const palette = {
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
  surfaceContainerHigh: '#E1EAE2',
  surfaceContainerLowest: '#FFFFFF', // list rows
  surfaceDone: '#DFE8E0', // checked rows
  onSurface: '#161D18',
  onSurfaceVariant: '#3F4941',
  outline: '#8F9A91',
  outlineVariant: '#BFD3C3',
  error: '#8C1D18',
  errorContainer: '#FFDAD5',
  onErrorContainer: '#410002',
};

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
