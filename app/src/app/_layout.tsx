import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  GoogleSansFlex_400Regular,
  GoogleSansFlex_500Medium,
  GoogleSansFlex_600SemiBold,
  GoogleSansFlex_700Bold,
  GoogleSansFlex_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/google-sans-flex';
import { SessionProvider, useSession } from '@/lib/session';
import { ThemeProvider, usePalette, useTheme } from '@/lib/appearance';
import { useUpdateCheck } from '@/lib/update';
// Definiert die Hintergrund-Prüfung für Preisalarme (muss beim Start geladen sein)
import '@/lib/alerts';
import { useAlertNotifications } from '@/lib/useAlertNotifications';

function ThemedStatusBar() {
  const { scheme } = useTheme();
  return <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />;
}

function RootStack() {
  const { ready, user } = useSession();
  const palette = usePalette();
  useAlertNotifications();
  if (!ready) return null;
  const loggedIn = !!user;
  return (
    <Stack
      screenOptions={{
        // Every screen draws its own expressive header (ScreenHeader in lib/ui).
        headerShown: false,
        contentStyle: { backgroundColor: palette.surfaceContainer },
        animation: 'fade_from_bottom',
      }}
    >
      <Stack.Protected guard={loggedIn}>
        <Stack.Screen name="index" options={{ title: 'Späpp' }} />
        <Stack.Screen name="list/new" options={{ title: 'Neue Liste', presentation: 'modal' }} />
        <Stack.Screen name="list/[id]" options={{ title: 'Liste' }} />
        <Stack.Screen name="list/compare/[id]" options={{ title: 'Günstigster Markt' }} />
        <Stack.Screen name="list/offers/[id]" options={{ title: 'Angebote' }} />
        <Stack.Screen name="list/scan/[id]" options={{ title: 'Scannen', presentation: 'fullScreenModal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="tracker/[product]" options={{ title: 'Preis-Tracker' }} />
        <Stack.Screen name="alerts/index" options={{ title: 'Preisalarm' }} />
        <Stack.Screen name="join" options={{ title: 'Liste beitreten', presentation: 'modal' }} />
        <Stack.Screen name="settings/index" options={{ title: 'Einstellungen' }} />
        <Stack.Screen name="settings/updates" options={{ title: 'App-Updates' }} />
      </Stack.Protected>
      <Stack.Protected guard={!loggedIn}>
        <Stack.Screen name="login" options={{ title: 'Anmelden' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  useUpdateCheck();
  const [fontsLoaded, fontError] = useFonts({
    GoogleSansFlex_400Regular,
    GoogleSansFlex_500Medium,
    GoogleSansFlex_600SemiBold,
    GoogleSansFlex_700Bold,
    GoogleSansFlex_800ExtraBold,
  });
  // Without the font the layout would jump once it arrives; fall back to the system font on error.
  if (!fontsLoaded && !fontError) return null;
  return (
    <ThemeProvider>
      <SessionProvider>
        <ThemedStatusBar />
        <RootStack />
      </SessionProvider>
    </ThemeProvider>
  );
}
