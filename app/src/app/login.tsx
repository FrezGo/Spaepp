import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text } from 'react-native';
import { createApi, normalizeServerUrl } from '@/lib/api';
import { getItem } from '@/lib/storage';
import { useSession } from '@/lib/session';
import { Button, ErrorText, Field, colors, styles } from '@/lib/ui';

export default function Login() {
  const { signIn } = useSession();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [server, setServer] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>{mode === 'login' ? 'Willkommen zurück' : 'Konto anlegen'}</Text>
        <Field
          label="Server-Adresse"
          placeholder="z. B. spaepp.meine-domain.de"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          value={server}
          onChangeText={setServer}
        />
        {mode === 'register' && <Field label="Name" placeholder="So sehen dich die anderen" value={name} onChangeText={setName} />}
        <Field label="E-Mail" autoCapitalize="none" keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail} />
        <Field label="Passwort" secureTextEntry value={password} onChangeText={setPassword} onSubmitEditing={submit} />
        {mode === 'register' && (
          <Field label="Registrierungscode" placeholder="Bekommst du vom Server-Betreiber" autoCapitalize="none" value={code} onChangeText={setCode} />
        )}
        <ErrorText>{error}</ErrorText>
        <Button title={mode === 'login' ? 'Anmelden' : 'Registrieren'} onPress={submit} loading={busy} />
        <Pressable onPress={() => setMode(mode === 'login' ? 'register' : 'login')} style={{ padding: 8, alignItems: 'center' }}>
          <Text style={{ color: colors.primary }}>
            {mode === 'login' ? 'Noch kein Konto? Registrieren' : 'Schon ein Konto? Anmelden'}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
