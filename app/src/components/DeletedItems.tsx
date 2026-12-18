import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { Api } from '@/lib/api';
import { useServerEvents } from '@/lib/session';
import type { DeletedItem, Item } from '@/lib/types';
import { IconButton, groupRow, type, usePalette, useStyles } from '@/lib/ui';

/**
 * „Zuletzt gelöscht“ ganz unten auf der Liste: die letzten 5 gelöschten Artikel,
 * mit einem Tipp wieder auf der Liste. Lädt sich selbst neu, wenn jemand etwas löscht
 * oder wiederherstellt. `reloadKey` ändern, um nach eigenem Löschen neu zu laden.
 */
export function DeletedItems({
  api,
  listId,
  reloadKey,
  onRestored,
  onError,
}: {
  api: Api;
  listId: string;
  reloadKey: number;
  onRestored: (item: Item) => void;
  onError: (message: string) => void;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const [deleted, setDeleted] = useState<DeletedItem[]>([]);

  const load = useCallback(
    () =>
      api.deletedItems(listId).then(
        (r) => setDeleted(r.deleted),
        () => {}, // optional, die Liste selbst zeigt Verbindungsfehler schon an
      ),
    [api, listId],
  );

  useEffect(() => {
    void load();
  }, [load, reloadKey]);

  useServerEvents((e) => {
    if ((e.type === 'trash.changed' && e.listId === listId) || e.type === 'resync') void load();
  });

  async function restore(d: DeletedItem) {
    setDeleted((prev) => prev.filter((x) => x.id !== d.id));
    try {
      const { item } = await api.restoreDeleted(listId, d.id);
      onRestored(item);
    } catch (e) {
      onError((e as Error).message);
      void load();
    }
  }

  if (!deleted.length) return null;
  return (
    <View>
      <Text style={[styles.section, { marginTop: 28 }]}>Zuletzt gelöscht</Text>
      {deleted.map((d, i) => (
        <View
          key={d.id}
          style={[
            groupRow(palette, i, deleted.length, true),
            { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 4 },
          ]}
        >
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={[type.item, { color: palette.onSurfaceVariant, fontFamily: type.body.fontFamily }]}>
              {d.name}
            </Text>
            {d.quantity ? <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>{d.quantity}</Text> : null}
          </View>
          <IconButton icon="undo" label={`${d.name} wiederherstellen`} onPress={() => restore(d)} color={palette.primary} />
        </View>
      ))}
    </View>
  );
}
