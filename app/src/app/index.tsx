import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useServerEvents, useSession } from '@/lib/session';
import type { ShoppingList } from '@/lib/types';
import { Button, ErrorText, colors, styles } from '@/lib/ui';
import { checkForUpdateManually, installedBuild } from '@/lib/update';

export default function Lists() {
  const { api, user, connected, signOut } = useSession();
  const router = useRouter();
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setLists((await api.lists()).lists);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [api]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useServerEvents((e) => {
    if (e.type === 'list.updated') {
      setLists((prev) => [e.list, ...prev.filter((l) => l.id !== e.list.id)]);
    } else if (e.type === 'list.deleted') {
      setLists((prev) => prev.filter((l) => l.id !== e.listId));
    } else if (e.type === 'item.upserted' || e.type === 'item.deleted' || e.type === 'members.changed') {
      void load();
    }
  });

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable onPress={signOut} hitSlop={10} style={{ paddingHorizontal: 8 }}>
              <Text style={{ color: colors.primary }}>Abmelden</Text>
            </Pressable>
          ),
        }}
      />
      <FlatList
        contentContainerStyle={styles.content}
        data={lists}
        keyExtractor={(l) => l.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <Text style={styles.muted}>
              Hallo {user?.name}! {connected ? 'Live-Sync aktiv.' : 'Verbinde…'}
            </Text>
            <ErrorText>{error}</ErrorText>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Button title="Neue Liste" onPress={() => router.push('/list/new')} />
              </View>
              <View style={{ flex: 1 }}>
                <Button title="Beitreten" variant="secondary" onPress={() => router.push('/join')} />
              </View>
            </View>
          </View>
        }
        ListEmptyComponent={
          loading ? undefined : <Text style={styles.muted}>Noch keine Listen. Leg eine an oder tritt mit einem Code bei.</Text>
        }
        ListFooterComponent={
          installedBuild() !== null ? (
            <Pressable onPress={checkForUpdateManually} hitSlop={10} style={{ alignItems: 'center', paddingVertical: 16 }}>
              <Text style={styles.muted}>
                Version {installedBuild()} · <Text style={{ color: colors.primary }}>Nach Updates suchen</Text>
              </Text>
            </Pressable>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/list/[id]', params: { id: item.id } })}
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
          >
            <Text style={styles.h2}>{item.name}</Text>
            <Text style={styles.muted} numberOfLines={1}>
              {item.location ? `📍 ${item.location.label ?? 'Standort gesetzt'}` : 'Kein Standort'}
            </Text>
          </Pressable>
        )}
      />
    </View>
  );
}
