import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Platform, Pressable, Share, Text, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ItemAutocomplete } from '@/components/ItemAutocomplete';
import { LocationPicker } from '@/components/LocationPicker';
import { useServerEvents, useSession } from '@/lib/session';
import type { Item, Member, ShoppingList } from '@/lib/types';
import { Button, ErrorText, Field, colors, styles } from '@/lib/ui';

function sortItems(items: Item[]) {
  return [...items].sort((a, b) => Number(a.checked) - Number(b.checked) || a.position - b.position);
}

function confirm(message: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(globalThis.confirm?.(message) ?? true);
  return new Promise((resolve) =>
    Alert.alert('Sicher?', message, [
      { text: 'Abbrechen', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Ja', style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}

export default function ListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, user } = useSession();
  const router = useRouter();
  const [list, setList] = useState<ShoppingList | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [invite, setInvite] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api.getList(id).then(
        (data) => {
          setList(data.list);
          setItems(sortItems(data.items));
          setMembers(data.members);
          setError(null);
        },
        (e: Error) => setError(e.message),
      ),
    [api, id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useServerEvents((e) => {
    if (!('listId' in e) || e.listId !== id) return;
    if (e.type === 'item.upserted') setItems((prev) => sortItems([...prev.filter((i) => i.id !== e.item.id), e.item]));
    else if (e.type === 'item.deleted') setItems((prev) => prev.filter((i) => i.id !== e.itemId));
    else if (e.type === 'list.updated') setList(e.list);
    else if (e.type === 'members.changed') void load();
    else if (e.type === 'list.deleted') router.back();
  });

  async function run(action: () => Promise<unknown>) {
    try {
      setError(null);
      await action();
    } catch (e) {
      setError((e as Error).message);
      void load();
    }
  }

  const addItem = (name = newName, quantity = newQty) =>
    run(async () => {
      if (!name.trim()) return;
      const { item } = await api.addItem(id, name, quantity.trim() || null);
      setItems((prev) => sortItems([...prev.filter((i) => i.id !== item.id), item]));
      setNewName('');
      setNewQty('');
    });

  const toggle = (item: Item) =>
    run(async () => {
      setItems((prev) => sortItems(prev.map((i) => (i.id === item.id ? { ...i, checked: !i.checked } : i))));
      await api.updateItem(item.id, { checked: !item.checked });
    });

  const remove = (item: Item) =>
    run(async () => {
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      await api.deleteItem(item.id);
    });

  const createInvite = () =>
    run(async () => {
      const { code } = await api.createInvite(id);
      setInvite(code);
      if (Platform.OS !== 'web') {
        await Share.share({ message: `Tritt meiner Späpp-Liste „${list?.name}“ bei. Code: ${code}` });
      }
    });

  const isOwner = list?.ownerId === user?.id;
  const deleteOrLeave = () =>
    run(async () => {
      if (!(await confirm(isOwner ? 'Liste für alle löschen?' : 'Liste verlassen?'))) return;
      if (isOwner) await api.deleteList(id);
      else if (user) await api.removeMember(id, user.id);
      router.back();
    });

  const open = items.filter((i) => !i.checked).length;

  return (
    <View style={styles.screen}>
      <Stack.Screen
        options={{
          title: list?.name ?? 'Liste',
          headerRight: () => (
            <Pressable onPress={() => setShowSettings((s) => !s)} hitSlop={10} style={{ paddingHorizontal: 8 }}>
              <Text style={{ color: colors.primary }}>{showSettings ? 'Fertig' : 'Einstellungen'}</Text>
            </Pressable>
          ),
        }}
      />
      <FlatList
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        data={showSettings ? [] : items}
        keyExtractor={(i) => i.id}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <ErrorText>{error}</ErrorText>
            {showSettings && list ? (
              <View style={{ gap: 16 }}>
                <View style={styles.card}>
                  <LocationPicker value={list.location} onChange={(loc) => run(async () => setList((await api.updateList(id, { location: loc })).list))} />
                </View>
                <View style={styles.card}>
                  <Text style={styles.h2}>Mitglieder</Text>
                  {members.map((m) => (
                    <View key={m.id} style={[styles.row, { justifyContent: 'space-between' }]}>
                      <Text>
                        {m.name}
                        {m.id === list.ownerId ? ' (Ersteller)' : ''}
                      </Text>
                      {isOwner && m.id !== list.ownerId && (
                        <Pressable onPress={() => run(async () => { await api.removeMember(id, m.id); await load(); })}>
                          <Text style={{ color: colors.danger }}>Entfernen</Text>
                        </Pressable>
                      )}
                    </View>
                  ))}
                  <Button title="Jemanden einladen" variant="secondary" onPress={createInvite} />
                  {invite && (
                    <Text selectable style={{ fontSize: 22, fontWeight: '700', letterSpacing: 2, textAlign: 'center' }}>
                      {invite}
                    </Text>
                  )}
                  {invite && <Text style={styles.muted}>Der Code ist 7 Tage gültig.</Text>}
                </View>
                <Button title={isOwner ? 'Liste löschen' : 'Liste verlassen'} variant="danger" onPress={deleteOrLeave} />
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                <Text style={styles.muted}>
                  {list?.location ? `📍 ${list.location.label ?? 'Standort gesetzt'}` : 'Kein Standort gesetzt (unter Einstellungen)'} · {open} offen
                </Text>
                <View style={styles.row}>
                  <View style={{ flex: 3 }}>
                    <Field placeholder="Produkt, z. B. Milch" value={newName} onChangeText={setNewName} onSubmitEditing={() => addItem()} returnKeyType="done" />
                  </View>
                  <View style={{ flex: 1.3 }}>
                    <Field placeholder="Menge" value={newQty} onChangeText={setNewQty} onSubmitEditing={() => addItem()} />
                  </View>
                  <Button title="+" onPress={() => addItem()} disabled={!newName.trim()} />
                </View>
                <ItemAutocomplete api={api} listId={id} query={newName} onPick={(name, qty) => addItem(name, newQty || qty || '')} />
              </View>
            )}
          </View>
        }
        ListEmptyComponent={showSettings ? undefined : <Text style={styles.muted}>Die Liste ist leer.</Text>}
        renderItem={({ item }) => (
          <View style={[styles.card, styles.row, { paddingVertical: 10 }]}>
            <Pressable onPress={() => toggle(item)} style={[styles.row, { flex: 1 }]} accessibilityRole="checkbox" accessibilityState={{ checked: item.checked }}>
              <Text style={{ fontSize: 20 }}>{item.checked ? '☑' : '☐'}</Text>
              <Text style={[{ fontSize: 16, color: colors.text, flexShrink: 1 }, item.checked && { textDecorationLine: 'line-through', color: colors.muted }]}>
                {item.name}
                {item.quantity ? <Text style={styles.muted}>  {item.quantity}</Text> : null}
              </Text>
            </Pressable>
            <Pressable onPress={() => remove(item)} hitSlop={10} accessibilityLabel={`${item.name} löschen`}>
              <Text style={{ color: colors.muted, fontSize: 18 }}>✕</Text>
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}
