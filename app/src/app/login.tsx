import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createApi, normalizeServerUrl } from '@/lib/api';
import { getItem } from '@/lib/storage';
import { useSession } from '@/lib/session';
import { BrandMark, Button, ErrorText, Field, usePalette, useStyles, type } from '@/lib/ui';

export default function Login() {
  const palette = usePalette();
  const styles = useStyles();
  const { signIn } = useSession();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [server, setServer] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    getItem('serverUrl').then((url) => {
      if (url) setServer(url);
      // In the desktop browser the app is served by the server itself.
      else if (Platform.OS === 'web' && globalThis.location) setServer(globalThis.location.origin);
    });
  }, []);

  async function submit() {
    setError(null);
    if (!server.trim()) return setError('Bitte die Server-Adresse eingeben.');
    setBusy(true);
    try {
      const url = normalizeServerUrl(server);
      const api = createApi(url, null);
      const res =
        mode === 'login'
          ? await api.login({ email, password })
          : await api.register({ name, email, password, registrationCode: code || undefined });
      await signIn(url, res.token, res.user);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 40, paddingBottom: 40 }]} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 16, marginBottom: 16 }}>
          <BrandMark size={96} />
          <Text style={[type.display, { color: palette.onSurface }]} accessibilityRole="header">
            {mode === 'login' ? 'Willkommen zurück' : 'Konto anlegen'}
          </Text>
          <Text style={styles.muted}>Gemeinsame Einkaufslisten, die den günstigsten Supermarkt in deiner Nähe finden.</Text>
        </View>
        {/* Every field says what it is: without a hint, password managers guess and put the e-mail into the server address. */}
        <Field
          label="Server-Adresse"
          autoComplete="off"
          placeholder="z. B. spaepp.meine-domain.de"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          value={server}
          onChangeText={setServer}
        />
        {mode === 'register' && <Field label="Name" placeholder="So sehen dich die anderen" autoComplete="name" value={name} onChangeText={setName} />}
        <Field
          label="E-Mail"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete={mode === 'login' ? 'username' : 'email'}
          value={email}
          onChangeText={setEmail}
        />
        <Field
          label="Passwort"
          secureTextEntry
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          value={password}
          onChangeText={setPassword}
          onSubmitEditing={submit}
        />
        {mode === 'register' && (
          <Field label="Registrierungscode" placeholder="Bekommst du vom Server-Betreiber" autoCapitalize="none" autoComplete="off" value={code} onChangeText={setCode} />
        )}
        <ErrorText>{error}</ErrorText>
        <Button title={mode === 'login' ? 'Anmelden' : 'Registrieren'} size="l" onPress={submit} loading={busy} style={{ marginTop: 8 }} />
        <Button
          title={mode === 'login' ? 'Noch kein Konto? Registrieren' : 'Schon ein Konto? Anmelden'}
          variant="text"
          onPress={() => setMode(mode === 'login' ? 'register' : 'login')}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
