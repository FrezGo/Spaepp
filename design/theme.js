// Späpp Design-Tokens nach Material 3 Expressive.
// Gemeinsame Quelle für die Expo-App (app/) und spätere Web-Ansicht.
// Entwurf zum Anschauen: https://claude.ai/artifact/FUVcwseqQKm6MwJSDGzWtd

export const colors = {
  primary: '#1B6B43',            // Spinat: Hauptaktionen, Bestpreis-Keks
  onPrimary: '#FFFFFF',
  primaryContainer: '#A6F4C1',   // Minze: Summenkarte, Avatar
  onPrimaryContainer: '#00210F',
  secondaryContainer: '#D2E8D6', // Salbei: Chips, Tonal-Buttons
  onSecondaryContainer: '#0F1F15',
  tertiaryContainer: '#FFE24D',  // Angebotsgelb: NUR Sparen/Rabatte/Vergleichen-FAB
  onTertiaryContainer: '#221B00',
  infoContainer: '#C9E1F7',      // Preise aus der eigenen Gruppe
  onInfoContainer: '#0B1D2B',
  toolbar: '#1B3B28',            // schwebende Werkzeugleiste
  onToolbar: '#D7F0DF',
  surface: '#F4FBF4',
  surfaceContainer: '#E9F1EA',   // Bildschirmhintergrund
  surfaceContainerLowest: '#FFFFFF', // Listeneinträge
  surfaceDone: '#DFE8E0',        // abgehakte Einträge
  onSurface: '#161D18',
  onSurfaceVariant: '#3F4941',
  outline: '#8F9A91',
  outlineVariant: '#BFD3C3',
  error: '#8C1D18',
};

// Google Sans Flex (npm: @expo-google-fonts/google-sans-flex).
// Preise: schmal (wdth ~88) und schwer; Titel: breit (wdth ~108).
export const type = {
  family: 'Google Sans Flex',
  priceHero: { fontSize: 66, lineHeight: 70, fontWeight: '800', letterSpacing: -1.5 },
  title: { fontSize: 46, lineHeight: 50, fontWeight: '700', letterSpacing: -0.5 },
  bar: { fontSize: 22, lineHeight: 28, fontWeight: '600' },
  item: { fontSize: 17, lineHeight: 22, fontWeight: '500' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  hint: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
};

// Ecken: Listen sind Gruppen, außen rund, innen knapp.
export const shape = {
  groupOuter: 24,
  groupInner: 6,
  groupGap: 3,
  card: 28,
  fab: 20,
  full: 999,
};

export function segmentRadius(index, count) {
  const top = index === 0 ? shape.groupOuter : shape.groupInner;
  const bottom = index === count - 1 ? shape.groupOuter : shape.groupInner;
  return {
    borderTopLeftRadius: top, borderTopRightRadius: top,
    borderBottomLeftRadius: bottom, borderBottomRightRadius: bottom,
  };
}

// M3-Expressive-Federn (für react-native-reanimated withSpring).
// Räumlich darf nachschwingen, Effekte (Farbe, Transparenz) nie.
export const springs = {
  spatialFast: { stiffness: 1400, dampingRatio: 0.9 },
  spatialDefault: { stiffness: 700, dampingRatio: 0.9 },
  spatialSlow: { stiffness: 300, dampingRatio: 0.9 },
  effectsFast: { stiffness: 3800, dampingRatio: 1 },
  effectsDefault: { stiffness: 1600, dampingRatio: 1 },
  effectsSlow: { stiffness: 800, dampingRatio: 1 },
};

// Formen als SVG-Pfade im 100x100-Feld (react-native-svg <Path d=...>).
export const shapes = {
  // Keks (12 Wellen): nur der günstigste Markt
  cookie: 'M100.0 50.0 L99.4 52.6 L97.7 55.0 L95.5 57.2 L93.6 59.3 L92.5 61.4 L92.4 63.8 L93.0 66.5 L93.8 69.5 L94.0 72.4 L93.3 75.0 L91.5 76.9 L88.8 78.2 L85.8 79.0 L83.1 79.8 L81.1 81.1 L79.8 83.1 L79.0 85.8 L78.2 88.8 L76.9 91.5 L75.0 93.3 L72.4 94.0 L69.5 93.8 L66.5 93.0 L63.8 92.4 L61.4 92.5 L59.3 93.6 L57.2 95.5 L55.0 97.7 L52.6 99.4 L50.0 100.0 L47.4 99.4 L45.0 97.7 L42.8 95.5 L40.7 93.6 L38.6 92.5 L36.2 92.4 L33.5 93.0 L30.5 93.8 L27.6 94.0 L25.0 93.3 L23.1 91.5 L21.8 88.8 L21.0 85.8 L20.2 83.1 L18.9 81.1 L16.9 79.8 L14.2 79.0 L11.2 78.2 L8.5 76.9 L6.7 75.0 L6.0 72.4 L6.2 69.5 L7.0 66.5 L7.6 63.8 L7.5 61.4 L6.4 59.3 L4.5 57.2 L2.3 55.0 L0.6 52.6 L0.0 50.0 L0.6 47.4 L2.3 45.0 L4.5 42.8 L6.4 40.7 L7.5 38.6 L7.6 36.2 L7.0 33.5 L6.2 30.5 L6.0 27.6 L6.7 25.0 L8.5 23.1 L11.2 21.8 L14.2 21.0 L16.9 20.2 L18.9 18.9 L20.2 16.9 L21.0 14.2 L21.8 11.2 L23.1 8.5 L25.0 6.7 L27.6 6.0 L30.5 6.2 L33.5 7.0 L36.2 7.6 L38.6 7.5 L40.7 6.4 L42.8 4.5 L45.0 2.3 L47.4 0.6 L50.0 0.0 L52.6 0.6 L55.0 2.3 L57.2 4.5 L59.3 6.4 L61.4 7.5 L63.8 7.6 L66.5 7.0 L69.5 6.2 L72.4 6.0 L75.0 6.7 L76.9 8.5 L78.2 11.2 L79.0 14.2 L79.8 16.9 L81.1 18.9 L83.1 20.2 L85.8 21.0 L88.8 21.8 L91.5 23.1 L93.3 25.0 L94.0 27.6 L93.8 30.5 L93.0 33.5 L92.4 36.2 L92.5 38.6 L93.6 40.7 L95.5 42.8 L97.7 45.0 L99.4 47.4Z',
  // Stern (10 Zacken): nur Rabatte
  burst: 'M100.0 50.0 L99.1 52.6 L96.5 54.9 L93.0 56.8 L89.4 58.4 L86.6 59.8 L85.2 61.4 L85.4 63.6 L86.8 66.4 L88.8 69.7 L90.5 73.4 L91.2 76.8 L90.5 79.4 L88.2 80.9 L84.7 81.3 L80.8 80.8 L76.9 79.9 L73.8 79.4 L71.7 79.9 L70.6 81.8 L70.1 84.9 L69.7 88.8 L69.0 92.7 L67.6 95.9 L65.5 97.6 L62.7 97.5 L59.7 95.7 L56.8 93.0 L54.2 90.0 L52.0 87.8 L50.0 87.0 L48.0 87.8 L45.8 90.0 L43.2 93.0 L40.3 95.7 L37.3 97.5 L34.5 97.6 L32.4 95.9 L31.0 92.7 L30.3 88.8 L29.9 84.9 L29.4 81.8 L28.3 79.9 L26.2 79.4 L23.1 79.9 L19.2 80.8 L15.3 81.3 L11.8 80.9 L9.5 79.4 L8.8 76.8 L9.5 73.4 L11.2 69.7 L13.2 66.4 L14.6 63.6 L14.8 61.4 L13.4 59.8 L10.6 58.4 L7.0 56.8 L3.5 54.9 L0.9 52.6 L0.0 50.0 L0.9 47.4 L3.5 45.1 L7.0 43.2 L10.6 41.6 L13.4 40.2 L14.8 38.6 L14.6 36.4 L13.2 33.6 L11.2 30.3 L9.5 26.6 L8.8 23.2 L9.5 20.6 L11.8 19.1 L15.3 18.7 L19.2 19.2 L23.1 20.1 L26.2 20.6 L28.3 20.1 L29.4 18.2 L29.9 15.1 L30.3 11.2 L31.0 7.3 L32.4 4.1 L34.5 2.4 L37.3 2.5 L40.3 4.3 L43.2 7.0 L45.8 10.0 L48.0 12.2 L50.0 13.0 L52.0 12.2 L54.2 10.0 L56.8 7.0 L59.7 4.3 L62.7 2.5 L65.5 2.4 L67.6 4.1 L69.0 7.3 L69.7 11.2 L70.1 15.1 L70.6 18.2 L71.7 20.1 L73.8 20.6 L76.9 20.1 L80.8 19.2 L84.7 18.7 L88.2 19.1 L90.5 20.6 L91.2 23.2 L90.5 26.6 L88.8 30.3 L86.8 33.6 L85.4 36.4 L85.2 38.6 L86.6 40.2 L89.4 41.6 L93.0 43.2 L96.5 45.1 L99.1 47.4Z',
  // Klee (4 Blätter): Avatare
  clover: 'M100.0 50.0 L99.8 52.6 L99.0 55.2 L97.9 57.6 L96.3 59.8 L94.4 61.9 L92.3 63.7 L90.0 65.4 L87.6 66.7 L85.2 67.9 L82.9 69.0 L80.7 70.0 L78.7 70.9 L77.0 71.8 L75.4 72.9 L74.0 74.0 L72.9 75.4 L71.8 77.0 L70.9 78.7 L70.0 80.7 L69.0 82.9 L67.9 85.2 L66.7 87.6 L65.4 90.0 L63.7 92.3 L61.9 94.4 L59.8 96.3 L57.6 97.9 L55.2 99.0 L52.6 99.8 L50.0 100.0 L47.4 99.8 L44.8 99.0 L42.4 97.9 L40.2 96.3 L38.1 94.4 L36.3 92.3 L34.6 90.0 L33.3 87.6 L32.1 85.2 L31.0 82.9 L30.0 80.7 L29.1 78.7 L28.2 77.0 L27.1 75.4 L26.0 74.0 L24.6 72.9 L23.0 71.8 L21.3 70.9 L19.3 70.0 L17.1 69.0 L14.8 67.9 L12.4 66.7 L10.0 65.4 L7.7 63.7 L5.6 61.9 L3.7 59.8 L2.1 57.6 L1.0 55.2 L0.2 52.6 L0.0 50.0 L0.2 47.4 L1.0 44.8 L2.1 42.4 L3.7 40.2 L5.6 38.1 L7.7 36.3 L10.0 34.6 L12.4 33.3 L14.8 32.1 L17.1 31.0 L19.3 30.0 L21.3 29.1 L23.0 28.2 L24.6 27.1 L26.0 26.0 L27.1 24.6 L28.2 23.0 L29.1 21.3 L30.0 19.3 L31.0 17.1 L32.1 14.8 L33.3 12.4 L34.6 10.0 L36.3 7.7 L38.1 5.6 L40.2 3.7 L42.4 2.1 L44.8 1.0 L47.4 0.2 L50.0 0.0 L52.6 0.2 L55.2 1.0 L57.6 2.1 L59.8 3.7 L61.9 5.6 L63.7 7.7 L65.4 10.0 L66.7 12.4 L67.9 14.8 L69.0 17.1 L70.0 19.3 L70.9 21.3 L71.8 23.0 L72.9 24.6 L74.0 26.0 L75.4 27.1 L77.0 28.2 L78.7 29.1 L80.7 30.0 L82.9 31.0 L85.2 32.1 L87.6 33.3 L90.0 34.6 L92.3 36.3 L94.4 38.1 L96.3 40.2 L97.9 42.4 L99.0 44.8 L99.8 47.4Z',
};
