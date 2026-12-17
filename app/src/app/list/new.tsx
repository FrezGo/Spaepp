import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { LocationPicker } from '@/components/LocationPicker';
import { useSession } from '@/lib/session';
import type { Location } from '@/lib/types';
import { Button, ErrorText, Field, ScreenHeader, useStyles } from '@/lib/ui';

export default function NewList() {
  const styles = useStyles();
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
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: 0, paddingBottom: 40 }]} keyboardShouldPersistTaps="handled">
      <View style={{ marginHorizontal: -16, marginBottom: 8 }}>
        <ScreenHeader nav="close" onNav={() => router.back()} title="Neue Liste" subtitle="Für jede Liste vergleicht Späpp die Supermärkte rund um einen Standort." />
      </View>
      <Field label="Name der Liste" placeholder="z. B. Wocheneinkauf" value={name} onChangeText={setName} />
      <View style={styles.card}>
        <LocationPicker value={location} onChange={setLocation} />
      </View>
      <ErrorText>{error}</ErrorText>
      <Button title="Liste anlegen" icon="check" size="l" onPress={create} loading={busy} disabled={!name.trim()} />
    </ScrollView>
  );
}
