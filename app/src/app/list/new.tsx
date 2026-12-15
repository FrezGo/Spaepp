import { useState } from 'react';
import { ScrollView } from 'react-native';
import { useRouter } from 'expo-router';
import { LocationPicker } from '@/components/LocationPicker';
import { useSession } from '@/lib/session';
import type { Location } from '@/lib/types';
import { Button, ErrorText, Field, styles } from '@/lib/ui';

export default function NewList() {
  const { api } = useSession();
  const router = useRouter();
  const [name, setName] = useState('');
  const [location, setLocation] = useState<Location | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const { list } = await api.createList(name, location);
      router.replace({ pathname: '/list/[id]', params: { id: list.id } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Field label="Name der Liste" placeholder="z. B. Wocheneinkauf" value={name} onChangeText={setName} />
      <LocationPicker value={location} onChange={setLocation} />
      <ErrorText>{error}</ErrorText>
      <Button title="Liste anlegen" onPress={create} loading={busy} disabled={!name.trim()} />
    </ScrollView>
  );
}
