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
import { palette } from '@/lib/theme';
import { useUpdateCheck } from '@/lib/update';

function RootStack() {
  const { ready, user } = useSession();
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
        <Stack.Screen name="join" options={{ title: 'Liste beitreten', presentation: 'modal' }} />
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
    <SessionProvider>
      <StatusBar style="dark" />
      <RootStack />
    </SessionProvider>
  );
}
