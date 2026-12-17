import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSession } from '@/lib/session';
import { Button, ErrorText, Field, ScreenHeader, useStyles } from '@/lib/ui';

export default function Join() {
  const styles = useStyles();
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
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: 0, paddingBottom: 40 }]} keyboardShouldPersistTaps="handled">
      <View style={{ marginHorizontal: -16, marginBottom: 8 }}>
        <ScreenHeader nav="close" onNav={() => router.back()} title="Liste beitreten" subtitle="Gib den Einladungscode ein, den du bekommen hast." />
      </View>
      <Field
        label="Einladungscode"
        autoCapitalize="characters"
        autoCorrect={false}
        value={code}
        onChangeText={setCode}
        onSubmitEditing={join}
        style={{ fontSize: 22, letterSpacing: 4 }}
      />
      <ErrorText>{error}</ErrorText>
      <Button title="Beitreten" icon="join" size="l" onPress={join} loading={busy} disabled={!code.trim()} />
    </ScrollView>
  );
}
