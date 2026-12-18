import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AddItemBar } from '@/components/AddItemBar';
import { CategoryPicker } from '@/components/CategoryPicker';
import { DeletedItems } from '@/components/DeletedItems';
import { ItemAutocomplete } from '@/components/ItemAutocomplete';
import { LocationPicker } from '@/components/LocationPicker';
import { RecurringSuggestions } from '@/components/RecurringSuggestions';
import { groupByCategory, OTHER } from '@/lib/categories';
import { useServerEvents, useSession } from '@/lib/session';
import type { Item, Member, ShoppingList } from '@/lib/types';
import { Avatar, Button, ButtonGroup, Checkbox, Chip, ErrorText, Fab, IconButton, ScreenHeader, WavyProgress, groupRow, usePalette, useStyles, type,  } from '@/lib/ui';

type InviteValidity = '1' | '7' | '30' | 'never';
const VALIDITY_OPTIONS: { value: InviteValidity; label: string }[] = [
  { value: '1', label: '1 Tag' },
  { value: '7', label: '7 Tage' },
  { value: '30', label: '30 Tage' },
  { value: 'never', label: 'Immer' },
];

function validityText(expiresAt: string | null) {
  if (!expiresAt) return 'Der Code ist unbegrenzt gültig.';
  const d = new Date(expiresAt);
  const date = d.toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric', year: 'numeric' });
  const time = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return `Der Code ist gültig bis ${date}, ${time} Uhr.`;
}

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

function ItemRow({
  item,
  index,
  count,
  addedBy,
  checkedBy,
  live,
  onToggle,
  onRemove,
  onLongPress,
}: {
  item: Item;
  index: number;
  count: number;
  addedBy: string | null;
  /** Name der Person, die abgehakt hat, wenn es nicht man selbst war */
  checkedBy: string | null;
  /** Gerade von jemand anderem geändert: kurz hervorheben */
  live: boolean;
  onToggle: () => void;
  onRemove: () => void;
  /** Gedrückt halten: Kategorie ändern */
  onLongPress?: () => void;
}) {
  const palette = usePalette();
  const meta = [
    item.quantity,
    item.checked && checkedBy ? `abgehakt von ${checkedBy}` : addedBy ? `von ${addedBy}` : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <View
      style={[
        groupRow(palette, index, count, item.checked),
        { minHeight: 68, flexDirection: 'row', alignItems: 'center', paddingLeft: 6, paddingRight: 4 },
        live && { backgroundColor: palette.primaryContainer },
      ]}
    >
      <Pressable
        onPress={onToggle}
        onLongPress={onLongPress}
        delayLongPress={400}
        accessibilityActions={onLongPress ? [{ name: 'longpress', label: 'Kategorie ändern' }] : undefined}
        onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && onLongPress?.()}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.checked }}
        accessibilityLabel={item.name}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, minHeight: 56 }}
      >
        <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Checkbox checked={item.checked} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            style={[
              type.item,
              { color: item.checked ? palette.onSurfaceVariant : palette.onSurface },
              item.checked && { textDecorationLine: 'line-through', fontFamily: type.body.fontFamily },
            ]}
          >
            {item.name}
          </Text>
          {meta ? <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>{meta}</Text> : null}
        </View>
      </Pressable>
      <IconButton icon="trash" label={`${item.name} löschen`} onPress={onRemove} color={palette.onSurfaceVariant} />
    </View>
  );
}

export default function ListScreen() {
  const palette = usePalette();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api, user, connected } = useSession();
  const router = useRouter();
  const [list, setList] = useState<ShoppingList | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [invite, setInvite] = useState<{ code: string; expiresAt: string | null } | null>(null);
  const [validity, setValidity] = useState<InviteValidity>('7');
  const [error, setError] = useState<string | null>(null);
  const [categoryFor, setCategoryFor] = useState<Item | null>(null);
  const [trashKey, setTrashKey] = useState(0);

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

  // Own taps that the server has not confirmed yet: itemId -> checked state we asked for.
  // Live updates for these items keep our state, so quick double taps don't flicker.
  const pending = useRef(new Map<string, boolean>());
  // Items someone else just changed, highlighted for a moment.
  const [live, setLive] = useState<Set<string>>(new Set());
  const liveTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => () => liveTimers.current.forEach(clearTimeout), []);
  const flash = (itemId: string) => {
    setLive((prev) => new Set(prev).add(itemId));
    clearTimeout(liveTimers.current.get(itemId));
    liveTimers.current.set(
      itemId,
      setTimeout(() => {
        liveTimers.current.delete(itemId);
        setLive((prev) => {
          const next = new Set(prev);
          next.delete(itemId);
          return next;
        });
      }, 1500),
    );
  };

  useServerEvents((e) => {
    if (e.type === 'resync') {
      void load();
      return;
    }
    if (!('listId' in e) || e.listId !== id) return;
    if (e.type === 'item.upserted') {
      const wanted = pending.current.get(e.item.id);
      const incoming = wanted === undefined || wanted === e.item.checked ? e.item : { ...e.item, checked: wanted };
      setItems((prev) => {
        const before = prev.find((i) => i.id === e.item.id);
        if (wanted === undefined && before && before.checked !== incoming.checked) flash(e.item.id);
        return sortItems([...prev.filter((i) => i.id !== e.item.id), incoming]);
      });
    } else if (e.type === 'item.deleted') setItems((prev) => prev.filter((i) => i.id !== e.itemId));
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

  const addItem = (name: string, quantity: string | null) =>
    run(async () => {
      const { item } = await api.addItem(id, name, quantity);
      setItems((prev) => sortItems([...prev.filter((i) => i.id !== item.id), item]));
    });

  // Always flip the state on screen right now (not the one from the last render), so quick taps add up.
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  const toggle = (item: Item) =>
    run(async () => {
      const current = itemsRef.current.find((i) => i.id === item.id) ?? item;
      const checked = !(pending.current.get(item.id) ?? current.checked);
      pending.current.set(item.id, checked);
      setItems((prev) =>
        sortItems(prev.map((i) => (i.id === item.id ? { ...i, checked, checkedBy: checked ? (user?.id ?? null) : null } : i))),
      );
      try {
        const { item: saved } = await api.updateItem(item.id, { checked });
        if (pending.current.get(item.id) === checked) {
          pending.current.delete(item.id);
          setItems((prev) => sortItems(prev.map((i) => (i.id === saved.id ? saved : i))));
        }
      } catch (e) {
        pending.current.delete(item.id);
        throw e;
      }
    });

  const remove = (item: Item) =>
    run(async () => {
      setItems((prev) => prev.filter((i) => i.id !== item.id));
      await api.deleteItem(item.id);
      setTrashKey((k) => k + 1);
    });

  const setCategory = (item: Item, category: string | null) =>
    run(async () => {
      setCategoryFor(null);
      setItems((prev) => sortItems(prev.map((i) => (i.id === item.id ? { ...i, category } : i))));
      await api.updateItem(item.id, { category });
    });

  const upsertLocal = (item: Item) => setItems((prev) => sortItems([...prev.filter((i) => i.id !== item.id), item]));

  const createInvite = () =>
    run(async () => {
      const created = await api.createInvite(id, validity === 'never' ? null : Number(validity));
      const { code } = created;
      setInvite(created);
      setShowSettings(true);
      if (Platform.OS !== 'web') {
        await Share.share({ message: `Tritt meiner Späpp-Liste „${list?.name}“ bei. Code: ${code}. ${validityText(created.expiresAt)}` });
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

  const openItems = items.filter((i) => !i.checked);
  const openGroups = groupByCategory(openItems);
  const doneItems = items.filter((i) => i.checked);
  const nameOf = (userId: string | null) =>
    userId && userId !== user?.id ? (members.find((m) => m.id === userId)?.name ?? null) : null;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: 0, paddingBottom: 120, gap: 0 }]} keyboardShouldPersistTaps="handled">
        <View style={{ marginHorizontal: -16 }}>
          <ScreenHeader
            nav="back"
            onNav={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            title={list?.name ?? ' '}
            actions={
              <>
                <View
                  style={[styles.row, { gap: 0, marginRight: 4 }]}
                  accessible
                  accessibilityLabel={`Geteilt mit ${members.map((m) => m.name).join(', ')}`}
                >
                  {members.slice(0, 4).map((m, i) => (
                    <View key={m.id} style={{ marginLeft: i === 0 ? 0 : -8 }}>
                      <Avatar name={m.name} index={i} />
                    </View>
                  ))}
                </View>
                <IconButton icon="personAdd" label="Jemanden einladen" onPress={() => setShowSettings(true)} />
                <IconButton
                  icon={showSettings ? 'close' : 'settings'}
                  label={showSettings ? 'Einstellungen schließen' : 'Einstellungen'}
                  variant={showSettings ? 'tonal' : 'standard'}
                  onPress={() => setShowSettings((s) => !s)}
                />
              </>
            }
          >
            <View style={{ paddingHorizontal: 24, paddingTop: 12, gap: 16 }}>
              <View style={[styles.row, { flexWrap: 'wrap' }]}>
                <Chip
                  icon="pin"
                  label={list?.location ? `${list.location.label ?? 'Standort gesetzt'}, Umkreis 10 km` : 'Standort festlegen'}
                  onPress={() => setShowSettings(true)}
                />
                {list?.location && !showSettings ? (
                  <Chip
                    icon="tag"
                    tone="offer"
                    label="Angebote stöbern"
                    onPress={() => router.push({ pathname: '/list/offers/[id]', params: { id } })}
                  />
                ) : null}
              </View>
              {!showSettings && items.length > 0 ? (
                <View style={[styles.row, { gap: 12 }]}>
                  <WavyProgress value={doneItems.length / items.length} width={180} />
                  <Text style={[type.label, { fontSize: 14, color: palette.onSurfaceVariant }]}>
                    {doneItems.length} von {items.length} im Wagen
                  </Text>
                </View>
              ) : null}
            </View>
          </ScreenHeader>
        </View>

        <View style={{ height: 20 }} />
        <ErrorText>{error}</ErrorText>
        {!connected && members.length > 1 ? (
          <Text style={[type.hint, { color: palette.onSurfaceVariant, marginBottom: 12 }]}>
            Keine Live-Verbindung. Was die anderen abhaken, erscheint, sobald sie wieder steht.
          </Text>
        ) : null}

        {showSettings && list ? (
          <View style={{ gap: 12, marginTop: error ? 12 : 0 }}>
            <View style={styles.card}>
              <LocationPicker
                value={list.location}
                onChange={(loc) => run(async () => setList((await api.updateList(id, { location: loc })).list))}
              />
            </View>
            <View style={styles.card}>
              <Text style={styles.h2}>Mitglieder</Text>
              {members.map((m, i) => (
                <View key={m.id} style={[styles.row, { justifyContent: 'space-between', minHeight: 48 }]}>
                  <View style={[styles.row, { gap: 12, flex: 1 }]}>
                    <Avatar name={m.name} index={i} size={40} ring={palette.surfaceContainerLowest} />
                    <Text style={[type.item, { color: palette.onSurface, flexShrink: 1 }]}>
                      {m.name}
                      {m.id === list.ownerId ? <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>  Ersteller</Text> : null}
                    </Text>
                  </View>
                  {isOwner && m.id !== list.ownerId && (
                    <Button
                      title="Entfernen"
                      variant="text"
                      size="s"
                      onPress={() =>
                        run(async () => {
                          await api.removeMember(id, m.id);
                          await load();
                        })
                      }
                    />
                  )}
                </View>
              ))}
              <Text style={[type.label, { color: palette.onSurfaceVariant, marginTop: 8 }]}>Einladung gültig für</Text>
              <ButtonGroup
                value={validity}
                options={VALIDITY_OPTIONS}
                onChange={(v) => {
                  setValidity(v);
                  setInvite(null);
                }}
              />
              <Button title="Jemanden einladen" icon="personAdd" variant="tonal" onPress={createInvite} />
              {invite && (
                <View style={{ backgroundColor: palette.primaryContainer, borderRadius: 20, padding: 16, alignItems: 'center', gap: 4 }}>
                  <Text selectable style={[type.title, { color: palette.onPrimaryContainer, letterSpacing: 4 }]}>
                    {invite.code}
                  </Text>
                  <Text style={[type.hint, { color: palette.onPrimaryContainer }]}>{validityText(invite.expiresAt)}</Text>
                </View>
              )}
            </View>
            <Button title={isOwner ? 'Liste löschen' : 'Liste verlassen'} icon="trash" variant="danger" onPress={deleteOrLeave} />
          </View>
        ) : (
          <View style={{ marginTop: error ? 12 : 0 }}>
            <AddItemBar
              onAdd={addItem}
              onScan={() => router.push({ pathname: '/list/scan/[id]', params: { id } })}
              renderBelow={(query, pick) => <ItemAutocomplete api={api} listId={id} query={query} onPick={pick} />}
            />
            <View style={{ height: 16 }} />
            <RecurringSuggestions
              api={api}
              listId={id}
              reloadKey={`${openItems.map((i) => i.name).join('|')}#${doneItems.length}`}
              onAdd={addItem}
            />
            {openGroups.map((group, g) => (
              <View key={group.category}>
                <Text style={[styles.section, g === 0 && { marginTop: 4 }]}>
                  {group.category}
                  {group.category === OTHER ? (
                    <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>  Gedrückt halten für Kategorie</Text>
                  ) : null}
                </Text>
                {group.items.map((item, i) => (
                  <ItemRow
                    key={item.id}
                    item={item}
                    index={i}
                    count={group.items.length}
                    addedBy={nameOf(item.createdBy)}
                    checkedBy={nameOf(item.checkedBy ?? null)}
                    live={live.has(item.id)}
                    onToggle={() => toggle(item)}
                    onRemove={() => remove(item)}
                    onLongPress={() => setCategoryFor(item)}
                  />
                ))}
              </View>
            ))}
            {items.length === 0 && list ? (
              <View style={[styles.card, { alignItems: 'center' }]}>
                <Text style={[styles.muted, { textAlign: 'center' }]}>Die Liste ist leer. Füg oben deinen ersten Artikel hinzu.</Text>
              </View>
            ) : null}
            {items.length > 0 && openItems.length === 0 ? (
              <View style={[styles.card, { alignItems: 'center', backgroundColor: palette.primaryContainer }]}>
                <Text style={[type.label, { color: palette.onPrimaryContainer, textAlign: 'center' }]}>Alles im Wagen.</Text>
              </View>
            ) : null}
            {doneItems.length > 0 ? <Text style={styles.section}>Im Wagen</Text> : null}
            {doneItems.map((item, i) => (
              <ItemRow
                key={item.id}
                item={item}
                index={i}
                count={doneItems.length}
                addedBy={nameOf(item.createdBy)}
                checkedBy={nameOf(item.checkedBy ?? null)}
                live={live.has(item.id)}
                onToggle={() => toggle(item)}
                onRemove={() => remove(item)}
              />
            ))}
            <DeletedItems api={api} listId={id} reloadKey={trashKey} onRestored={upsertLocal} onError={setError} />
          </View>
        )}
      </ScrollView>
      <CategoryPicker item={categoryFor} onPick={(c) => categoryFor && setCategory(categoryFor, c)} onClose={() => setCategoryFor(null)} />
      {!showSettings && openItems.length > 0 ? (
        <View style={[styles.floatingOuter, { bottom: 24, alignItems: 'flex-end' }]} pointerEvents="box-none">
          <Fab
            title="Vergleichen"
            icon="cart"
            onPress={() =>
              list?.location ? router.push({ pathname: '/list/compare/[id]', params: { id } }) : setShowSettings(true)
            }
          />
        </View>
      ) : null}
    </View>
  );
}
