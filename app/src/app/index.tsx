import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useServerEvents, useSession } from '@/lib/session';
import type { ShoppingList } from '@/lib/types';
import { BrandMark, ErrorText, Fab, FloatingBar, Icon, IconButton, ScreenHeader, groupRow, palette, styles, type } from '@/lib/ui';
import { checkForUpdateManually, installedBuild } from '@/lib/update';

export default function Lists() {
  const { api, user, connected, signOut } = useSession();
  const router = useRouter();
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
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
      setLoaded(true);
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
      <FlatList
        contentContainerStyle={[styles.content, { paddingBottom: 120 }]}
        data={lists}
        keyExtractor={(l) => l.id}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} colors={[palette.primary]} />}
        ListHeaderComponent={
          <View style={{ marginHorizontal: -16, gap: 12 }}>
            <ScreenHeader
              title="Deine Listen"
              subtitle={`Hallo ${user?.name ?? ''}. ${connected ? 'Änderungen erscheinen sofort bei allen.' : 'Verbinde mit dem Server …'}`}
              actions={<IconButton icon="logout" label="Abmelden" onPress={signOut} />}
            />
            <View style={{ paddingHorizontal: 16 }}>
              <ErrorText>{error}</ErrorText>
            </View>
          </View>
        }
        ListEmptyComponent={
          loaded && !loading ? (
            <View style={[styles.card, { alignItems: 'center', paddingVertical: 32 }]}>
              <BrandMark size={88} />
              <Text style={[styles.h2, { textAlign: 'center' }]}>Noch keine Einkaufsliste</Text>
              <Text style={[styles.muted, { textAlign: 'center', maxWidth: 300 }]}>
                Leg eine neue Liste an oder tritt mit einem Einladungscode einer bestehenden bei.
              </Text>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          installedBuild() !== null ? (
            <Pressable onPress={checkForUpdateManually} hitSlop={10} style={{ alignItems: 'center', paddingVertical: 16 }}>
              <Text style={styles.muted}>
                Version {installedBuild()} · <Text style={{ color: palette.primary, fontFamily: type.label.fontFamily }}>Nach Updates suchen</Text>
              </Text>
            </Pressable>
          ) : undefined
        }
        renderItem={({ item, index }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/list/[id]', params: { id: item.id } })}
            style={({ pressed }) => [
              groupRow(index, lists.length),
              { minHeight: 76, paddingVertical: 14, paddingLeft: 20, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
              pressed && { backgroundColor: palette.surfaceContainerHigh },
            ]}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[type.item, { fontSize: 19, lineHeight: 24, fontFamily: type.label.fontFamily, color: palette.onSurface }]} numberOfLines={1}>
                {item.name}
              </Text>
              <View style={[styles.row, { gap: 4 }]}>
                <Icon name="pin" size={16} color={palette.onSurfaceVariant} />
                <Text style={[type.hint, { color: palette.onSurfaceVariant, flex: 1 }]} numberOfLines={1}>
                  {item.location ? (item.location.label ?? 'Standort gesetzt') : 'Noch kein Standort'}
                </Text>
              </View>
            </View>
            <Icon name="chevron" size={22} color={palette.onSurfaceVariant} />
          </Pressable>
        )}
      />
      <FloatingBar>
        <View style={styles.toolbar}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/join')}
            style={({ pressed }) => [
              { height: 48, borderRadius: 24, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 },
              pressed && { backgroundColor: 'rgba(215,240,223,0.14)' },
            ]}
          >
            <Icon name="join" color={palette.onToolbar} />
            <Text style={[type.label, { color: palette.onToolbar }]}>Beitreten</Text>
          </Pressable>
        </View>
        <Fab title="Neue Liste" icon="plus" variant="primary" onPress={() => router.push('/list/new')} />
      </FloatingBar>
    </View>
  );
}
