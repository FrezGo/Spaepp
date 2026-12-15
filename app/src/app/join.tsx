import { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { useSession } from '@/lib/session';
import { Button, ErrorText, Field, styles } from '@/lib/ui';

export default function Join() {
  const { api } = useSession();
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function join() {
    setBusy(true);
    setError(null);
    try {
      const { list } = await api.acceptInvite(code);
      router.replace({ pathname: '/list/[id]', params: { id: list.id } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.muted}>Gib den Einladungscode ein, den du bekommen hast.</Text>
      <Field label="Einladungscode" autoCapitalize="characters" autoCorrect={false} value={code} onChangeText={setCode} onSubmitEditing={join} />
      <ErrorText>{error}</ErrorText>
      <Button title="Beitreten" onPress={join} loading={busy} disabled={!code.trim()} />
    </ScrollView>
  );
}
