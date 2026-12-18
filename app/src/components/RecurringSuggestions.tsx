import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { Api } from '@/lib/api';
import type { RecurringSuggestion } from '@/lib/types';
import { Button, IconButton, groupRow, type, usePalette, useStyles } from '@/lib/ui';
import { euro } from './PriceChart';

const COLLAPSED = 3;

function rhythmText(s: RecurringSuggestion) {
  const last = s.daysSince === 0 ? 'heute' : s.daysSince === 1 ? 'gestern' : `vor ${s.daysSince} Tagen`;
  if (!s.intervalDays) return `${s.timesBought}× gekauft, zuletzt ${last}`;
  const every = s.intervalDays === 1 ? 'täglich' : s.intervalDays === 7 ? 'jede Woche' : `etwa alle ${s.intervalDays} Tage`;
  return `${every}, zuletzt ${last}`;
}

function offerText(s: RecurringSuggestion) {
  const o = s.offer;
  if (!o) return null;
  const where = o.allBranches ? (o.chainName ?? o.chain) : (o.storeName ?? o.chainName ?? o.chain);
  const was = o.regularPriceCents ? ` statt ${euro(o.regularPriceCents)}` : '';
  const product = o.productName && o.productName.toLowerCase() !== s.name.toLowerCase() ? `${o.productName} ` : '';
  return `${product}${euro(o.priceCents)}${was} bei ${where}`;
}

/**
 * Vorschläge oberhalb der Liste: was ihr regelmäßig kauft und jetzt wieder fällig ist
 * oder gerade im Angebot. Plus = auf die Liste, X = bis zur nächsten Runde ausblenden.
 */
export function RecurringSuggestions({
  api,
  listId,
  reloadKey,
  onAdd,
}: {
  api: Api;
  listId: string;
  /** Neu laden, wenn sich die Liste ändert (z. B. etwas abgehakt wurde). */
  reloadKey: string;
  onAdd: (name: string, quantity: string | null) => void;
}) {
  const palette = usePalette();
  const styles = useStyles();
  const [items, setItems] = useState<RecurringSuggestion[]>([]);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let alive = true;
    // Kurz warten, damit schnelles Abhaken nicht viele Anfragen auslöst.
    const t = setTimeout(() => {
      api.recurring(listId).then(
        (d) => alive && setItems(d.suggestions),
        // Vorschläge sind ein Zusatz: bei Fehlern einfach nichts zeigen.
        () => alive && setItems([]),
      );
    }, 600);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [api, listId, reloadKey]);

  if (!items.length) return null;
  const shown = expanded ? items : items.slice(0, COLLAPSED);
  const dueCount = items.filter((s) => s.due).length;
  const title = dueCount === items.length ? 'Wieder fällig' : dueCount ? 'Wieder fällig & im Angebot' : 'Kaufst du oft, gerade im Angebot';

  const add = (s: RecurringSuggestion) => {
    setItems((prev) => prev.filter((x) => x.key !== s.key));
    onAdd(s.name, s.quantity);
  };
  const dismiss = (s: RecurringSuggestion) => {
    setItems((prev) => prev.filter((x) => x.key !== s.key));
    api.dismissRecurring(listId, s.key).catch(() => undefined);
  };

  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={[styles.section, { marginTop: 0 }]}>{title}</Text>
      {shown.map((s, i) => {
        const offer = offerText(s);
        return (
          <View
            key={s.key}
            style={[groupRow(palette, i, shown.length), { minHeight: 68, flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 4, gap: 4 }]}
          >
            <View style={{ flex: 1, minWidth: 0, paddingVertical: 10, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[type.item, { color: palette.onSurface, flexShrink: 1 }]} numberOfLines={1}>
                  {s.name}
                  {s.quantity ? <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>  {s.quantity}</Text> : null}
                </Text>
                {s.offer?.discountPercent ? (
                  <View style={{ backgroundColor: palette.tertiaryContainer, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1 }}>
                    <Text style={[type.hint, { color: palette.onTertiaryContainer, fontWeight: '700' }]}>−{s.offer.discountPercent} %</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[type.hint, { color: palette.onSurfaceVariant }]} numberOfLines={1}>
                {rhythmText(s)}
              </Text>
              {offer ? (
                <Text style={[type.hint, { color: palette.onSurface }]} numberOfLines={2}>
                  Im Angebot: {offer}
                </Text>
              ) : null}
            </View>
            <IconButton icon="close" label={`${s.name} jetzt nicht vorschlagen`} onPress={() => dismiss(s)} color={palette.onSurfaceVariant} />
            <IconButton icon="plus" label={`${s.name} auf die Liste`} variant="tonal" onPress={() => add(s)} />
          </View>
        );
      })}
      {items.length > COLLAPSED ? (
        <View style={{ alignItems: 'flex-start', marginTop: 4 }}>
          <Button
            title={expanded ? 'Weniger zeigen' : `Alle ${items.length} zeigen`}
            variant="text"
            size="s"
            onPress={() => setExpanded((e) => !e)}
          />
        </View>
      ) : null}
    </View>
  );
}
