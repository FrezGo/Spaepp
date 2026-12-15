import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import * as ExpoLocation from 'expo-location';
import { useSession } from '@/lib/session';
import type { Location } from '@/lib/types';
import { Button, ErrorText, Field, colors, styles } from '@/lib/ui';

/** Pick one location for a list: current GPS position or an address search. */
export function LocationPicker({ value, onChange }: { value: Location | null; onChange: (loc: Location) => void }) {
  const { api } = useSession();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Location[]>([]);
  const [busy, setBusy] = useState<'gps' | 'search' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function useGps() {
    setBusy('gps');
    setError(null);
    try {
      const perm = await ExpoLocation.requestForegroundPermissionsAsync();
      if (!perm.granted) throw new Error('Standortfreigabe wurde abgelehnt. Du kannst stattdessen eine Adresse suchen.');
      const pos = await ExpoLocation.getCurrentPositionAsync({});
      onChange({ label: 'Mein Standort', lat: pos.coords.latitude, lng: pos.coords.longitude });
      setResults([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function search() {
    if (!query.trim()) return;
    setBusy('search');
    setError(null);
    try {
      const { results } = await api.geocode(query);
      setResults(results);
      if (!results.length) setError('Keine Adresse gefunden.');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>Standort (Supermärkte im Umkreis von 10 km werden verglichen)</Text>
      <Text style={{ color: colors.text }}>{value ? `📍 ${value.label ?? `${value.lat.toFixed(4)}, ${value.lng.toFixed(4)}`}` : 'Noch kein Standort gewählt'}</Text>
      <Button title="Aktuellen Standort verwenden" variant="secondary" onPress={useGps} loading={busy === 'gps'} />
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Field placeholder="Adresse oder Ort suchen" value={query} onChangeText={setQuery} onSubmitEditing={search} returnKeyType="search" />
        </View>
        <Button title="Suchen" variant="secondary" onPress={search} loading={busy === 'search'} />
      </View>
      {results.map((r) => (
        <Pressable
          key={`${r.lat},${r.lng}`}
          onPress={() => {
            onChange(r);
            setResults([]);
            setQuery('');
          }}
          style={({ pressed }) => [styles.card, { padding: 10 }, pressed && { opacity: 0.7 }]}
        >
          <Text numberOfLines={2}>{r.label}</Text>
        </Pressable>
      ))}
      <ErrorText>{error}</ErrorText>
    </View>
  );
}
