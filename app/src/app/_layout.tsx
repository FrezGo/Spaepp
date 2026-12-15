import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SessionProvider, useSession } from '@/lib/session';
import { colors } from '@/lib/ui';
import { useUpdateCheck } from '@/lib/update';

function RootStack() {
  const { ready, user } = useSession();
  if (!ready) return null;
  const loggedIn = !!user;
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        headerTransparent: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Protected guard={loggedIn}>
        <Stack.Screen name="index" options={{ title: 'Späpp' }} />
        <Stack.Screen name="list/new" options={{ title: 'Neue Liste', presentation: 'modal' }} />
        <Stack.Screen name="list/[id]" options={{ title: 'Liste' }} />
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
  return (
    <SessionProvider>
      <StatusBar style="dark" />
      <RootStack />
    </SessionProvider>
  );
}
