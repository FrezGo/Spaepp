import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, AppState, Platform, useColorScheme } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { buildPalette, type ColorScheme, type Palette } from './theme';
import { getItem, setItem } from './storage';

// Appearance settings: light/dark mode and whether colours follow the phone (Material You).

export type ThemeMode = 'system' | 'light' | 'dark';
export type AppearanceSettings = { mode: ThemeMode; systemColors: boolean };

const STORAGE_KEY = 'spaepp.appearance';
const DEFAULTS: AppearanceSettings = { mode: 'system', systemColors: true };

// Expo Router's native module reads Android's Material You colours (wallpaper based) as hex.
type RouterColorModule = { Material3DynamicColor(name: string, scheme: string): string | null };
const routerColors =
  Platform.OS === 'android' && typeof Platform.Version === 'number' && Platform.Version >= 31
    ? requireOptionalNativeModule<RouterColorModule>('ExpoRouter')
    : null;

/** True if this phone has system colours (Android 12 and newer). */
export const systemColorsAvailable = !!routerColors?.Material3DynamicColor;

function readSystemColor(role: string, scheme: ColorScheme): string | null {
  try {
    return routerColors?.Material3DynamicColor(role, scheme) ?? null;
  } catch {
    return null;
  }
}

type ThemeContextValue = {
  palette: Palette;
  scheme: ColorScheme;
  settings: AppearanceSettings;
  setMode: (mode: ThemeMode) => void;
  setSystemColors: (on: boolean) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppearanceSettings | null>(null);
  // Bumped when the app returns to the foreground, so a new wallpaper's colours are picked up.
  const [colorEpoch, setColorEpoch] = useState(0);

  useEffect(() => {
    getItem(STORAGE_KEY)
      .then((raw) => setSettings({ ...DEFAULTS, ...(raw ? (JSON.parse(raw) as Partial<AppearanceSettings>) : {}) }))
      .catch(() => setSettings(DEFAULTS));
  }, []);

  // Tell the OS about the choice so system dialogs and the keyboard match, too.
  const mode = settings?.mode;
  useEffect(() => {
    if (!mode || Platform.OS === 'web') return;
    Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode);
  }, [mode]);

  useEffect(() => {
    if (!systemColorsAvailable) return;
    const sub = AppState.addEventListener('change', (s) => s === 'active' && setColorEpoch((n) => n + 1));
    return () => sub.remove();
  }, []);

  const systemScheme = useColorScheme();
  const scheme: ColorScheme = mode && mode !== 'system' ? mode : systemScheme === 'dark' ? 'dark' : 'light';
  const useSystemColors = !!settings?.systemColors && systemColorsAvailable;
  const palette = useMemo(
    () => buildPalette(scheme, useSystemColors ? readSystemColor : null),
    // colorEpoch re-reads the system colours after a wallpaper change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scheme, useSystemColors, colorEpoch],
  );

  const update = useCallback((patch: Partial<AppearanceSettings>) => {
    setSettings((prev) => {
      const next = { ...(prev ?? DEFAULTS), ...patch };
      void setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const value = useMemo<ThemeContextValue | null>(
    () =>
      settings && {
        palette,
        scheme,
        settings,
        setMode: (m) => update({ mode: m }),
        setSystemColors: (on) => update({ systemColors: on }),
      },
    [palette, scheme, settings, update],
  );

  // Wait for the saved choice, otherwise the app would flash light before turning dark.
  if (!value) return null;
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}

/** Current colours. Call in every component that draws colour so it follows theme changes. */
export function usePalette(): Palette {
  return useTheme().palette;
}
