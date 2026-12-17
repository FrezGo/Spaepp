import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import * as ExpoLocation from 'expo-location';
import { useSession } from '@/lib/session';
import type { Location } from '@/lib/types';
import { Button, ErrorText, Field, Icon, groupRow, usePalette, useStyles, type } from '@/lib/ui';

/** Pick one location for a list: current GPS position or an address search. */
export function LocationPicker({ value, onChange }: { value: Location | null; onChange: (loc: Location) => void }) {
  const palette = usePalette();
  const styles = useStyles();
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
    <View style={{ gap: 12 }}>
      <Text style={styles.h2}>Standort</Text>
      <Text style={[type.hint, { color: palette.onSurfaceVariant, marginTop: -8 }]}>Supermärkte im Umkreis von 10 km werden verglichen.</Text>
      <View style={[styles.row, { gap: 10, backgroundColor: value ? palette.primaryContainer : palette.surfaceContainer, borderRadius: 20, padding: 14 }]}>
        <Icon name="pin" size={22} color={value ? palette.onPrimaryContainer : palette.onSurfaceVariant} />
        <Text style={[type.item, { flex: 1, color: value ? palette.onPrimaryContainer : palette.onSurfaceVariant }]}>
          {value ? (value.label ?? `${value.lat.toFixed(4)}, ${value.lng.toFixed(4)}`) : 'Noch kein Standort gewählt'}
        </Text>
      </View>
      <Button title="Aktuellen Standort verwenden" icon="gps" variant="tonal" onPress={useGps} loading={busy === 'gps'} />
      <View style={[styles.row, { alignItems: 'flex-end' }]}>
        <View style={{ flex: 1 }}>
          <Field onCard icon="search" placeholder="Adresse oder Ort suchen" value={query} onChangeText={setQuery} onSubmitEditing={search} returnKeyType="search" style={{ minWidth: 0 }} />
        </View>
        <Button title="Suchen" variant="tonal" onPress={search} loading={busy === 'search'} style={{ marginBottom: 2 }} />
      </View>
      {results.length > 0 ? (
        <View>
          {results.map((r, i) => (
            <Pressable
              key={`${r.lat},${r.lng}`}
              accessibilityRole="button"
              onPress={() => {
                onChange(r);
                setResults([]);
                setQuery('');
              }}
              style={({ pressed }) => [
                groupRow(palette, i, results.length),
                { backgroundColor: pressed ? palette.surfaceContainerHigh : palette.surfaceContainer, padding: 14, flexDirection: 'row', gap: 10, alignItems: 'center' },
              ]}
            >
              <Icon name="pin" size={18} color={palette.onSurfaceVariant} />
              <Text numberOfLines={2} style={[type.body, { flex: 1, color: palette.onSurface }]}>
                {r.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <ErrorText>{error}</ErrorText>
    </View>
  );
}
