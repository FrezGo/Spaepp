import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { useSession } from '@/lib/session';
import type { ComparePrice, CompareResult, CompareStore } from '@/lib/types';
import { Button, Chip, ErrorText, Icon, ScreenHeader, groupRow, usePalette, shapes, useStyles, type } from '@/lib/ui';

const euro = (cents: number) => (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

function age(iso: string) {
  const days = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000));
  if (days === 0) return 'heute';
  if (days === 1) return 'gestern';
  if (days < 14) return `vor ${days} Tagen`;
  return `vor ${Math.round(days / 7)} Wochen`;
}

/** Price source chip, as the design asks: offer (yellow), online shop (sage), own entry (blue), Open Prices (outline). */
function SourceChip({ price }: { price: ComparePrice }) {
  if (price.isOffer) return <Chip tone="offer" label={`Angebot${price.validTo ? ` bis ${new Date(price.validTo).toLocaleDateString('de-DE')}` : ''}`} />;
  const when = age(price.observedAt);
  if (price.source === 'user') return <Chip tone="info" label={`Eintrag aus der Gruppe, ${when}`} />;
  if (price.source.startsWith('openprices')) return <Chip tone="outline" label={`Open Prices, ${when}`} />;
  return <Chip tone="secondary" label={`Onlineshop, ${when}`} />;
}

function Cookie({ children }: { children: React.ReactNode }) {
  const palette = usePalette();
  return (
    <View style={{ width: 230, height: 230, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
      <Svg width={230} height={230} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        <Path d={shapes.cookie} fill={palette.primary} />
      </Svg>
      {children}
    </View>
  );
}

function StoreDetails({ entry }: { entry: CompareStore }) {
  const palette = usePalette();
  const styles = useStyles();
  return (
    <View style={{ marginTop: 8 }}>
      {entry.priced.map((p, i) => (
        <View key={p.itemId} style={[groupRow(palette, i, entry.priced.length + entry.missing.length), { padding: 14, gap: 6 }]}>
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <Text style={[type.item, { color: palette.onSurface, flex: 1 }]} numberOfLines={1}>
              {p.name}
              {p.quantity ? <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>  {p.quantity}</Text> : null}
            </Text>
            <Text style={[type.label, { color: palette.onSurface }]}>{euro(p.price.priceCents)}</Text>
          </View>
          {p.price.productName ? (
            <Text style={[type.hint, { color: palette.onSurfaceVariant }]} numberOfLines={1}>
              {[p.price.brand, p.price.productName].filter(Boolean).join(' ')}
              {p.price.match === 'branch' ? ' · Preis aus einer anderen Filiale' : ''}
            </Text>
          ) : null}
          <SourceChip price={p.price} />
        </View>
      ))}
      {entry.missing.map((m, i) => (
        <View key={m.itemId} style={[groupRow(palette, entry.priced.length + i, entry.priced.length + entry.missing.length, true), { padding: 14 }]}>
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <Text style={[type.item, { color: palette.onSurfaceVariant, flex: 1 }]}>{m.name}</Text>
            <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>kein Preis bekannt</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export default function CompareScreen() {
  const palette = usePalette();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api } = useSession();
  const router = useRouter();
  const [data, setData] = useState<CompareResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api.compare(id).then(
        (d) => {
          setData(d);
          setError(null);
          setLoading(false);
        },
        (e: Error) => {
          setError(e.message);
          setLoading(false);
        },
      ),
    [api, id],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const best = data?.stores[0] ?? null;
  const fullMatches = data ? data.stores.filter((s) => s.pricedCount === best?.pricedCount) : [];
  const runnerUp = fullMatches[1] ?? null;
  const others = data?.stores.slice(1) ?? [];

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: 0, paddingBottom: 48 }]}>
        <View style={{ marginHorizontal: -16 }}>
          <ScreenHeader
            nav="back"
            onNav={() => (router.canGoBack() ? router.back() : router.replace({ pathname: '/list/[id]', params: { id } }))}
            title="Günstigster Markt"
            subtitle={data ? `${data.itemCount} offene Artikel, ${data.storesTotal} Märkte im Umkreis von ${data.radiusKm} km` : undefined}
          />
        </View>

        {loading ? (
          <View style={{ paddingVertical: 48, alignItems: 'center', gap: 12 }}>
            <ActivityIndicator color={palette.primary} size="large" />
            <Text style={styles.muted}>Märkte und Preise werden verglichen…</Text>
          </View>
        ) : null}

        <ErrorText>{error}</ErrorText>
        {error ? <Button title="Nochmal versuchen" variant="tonal" onPress={() => { setLoading(true); void load(); }} /> : null}

        {data && !loading && data.itemCount === 0 ? (
          <View style={styles.card}>
            <Text style={styles.muted}>Auf der Liste ist nichts mehr offen. Füg Artikel hinzu, dann vergleiche ich die Märkte.</Text>
          </View>
        ) : null}

        {data && !loading && data.itemCount > 0 && !best ? (
          <View style={styles.card}>
            <Text style={styles.h2}>Noch keine Preise gefunden</Text>
            <Text style={styles.muted}>
              Für die Märkte in deiner Nähe liegen zu diesen Artikeln noch keine Preise vor. Späpp sammelt jede Nacht neue Preise, schau morgen nochmal rein.
            </Text>
          </View>
        ) : null}

        {best ? (
          <View style={{ gap: 12 }}>
            <Cookie>
              <Text style={[type.label, { color: palette.onPrimary, opacity: 0.9 }]}>{best.store.chainName ?? best.store.name}</Text>
              <Text style={[type.display, { color: palette.onPrimary }]} accessibilityLabel={`Summe ${euro(best.totalCents)}`}>
                {euro(best.totalCents)}
              </Text>
              <Text style={[type.hint, { color: palette.onPrimary, opacity: 0.9 }]}>
                {best.pricedCount} von {data!.itemCount} Artikeln
              </Text>
            </Cookie>
            <View style={{ alignItems: 'center', gap: 4 }}>
              <Text style={[type.title, { color: palette.onSurface, textAlign: 'center' }]}>{best.store.name}</Text>
              <Text style={[styles.muted, { textAlign: 'center' }]}>
                {[best.store.address, best.store.distanceKm != null ? `${best.store.distanceKm.toLocaleString('de-DE')} km` : null].filter(Boolean).join(' · ')}
              </Text>
              {runnerUp && runnerUp.totalCents > best.totalCents ? (
                <View style={{ marginTop: 4 }}>
                  <Chip tone="offer" label={`${euro(runnerUp.totalCents - best.totalCents)} günstiger als ${runnerUp.store.name}`} />
                </View>
              ) : null}
              {best.missingCount > 0 ? (
                <Text style={[type.hint, { color: palette.onSurfaceVariant, textAlign: 'center' }]}>
                  Für {best.missingCount} Artikel kennt Späpp hier noch keinen Preis.
                </Text>
              ) : null}
            </View>
            <Button
              title={open === best.store.id ? 'Preise ausblenden' : 'Preise im Markt ansehen'}
              variant="tonal"
              onPress={() => setOpen(open === best.store.id ? null : best.store.id)}
            />
            {open === best.store.id ? <StoreDetails entry={best} /> : null}
          </View>
        ) : null}

        {others.length ? <Text style={styles.section}>Weitere Märkte</Text> : null}
        {others.map((s, i) => (
          <View key={s.store.id}>
            <Pressable
              onPress={() => setOpen(open === s.store.id ? null : s.store.id)}
              accessibilityRole="button"
              accessibilityState={{ expanded: open === s.store.id }}
              style={[groupRow(palette, i, others.length), { padding: 16, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12 }]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.item, { color: palette.onSurface }]} numberOfLines={1}>
                  {s.store.name}
                </Text>
                <Text style={[type.hint, { color: palette.onSurfaceVariant }]} numberOfLines={1}>
                  {[s.store.distanceKm != null ? `${s.store.distanceKm.toLocaleString('de-DE')} km` : null, s.missingCount ? `${s.missingCount} ohne Preis` : 'alle Artikel'].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Text style={[type.label, { color: palette.onSurface }]}>{euro(s.totalCents)}</Text>
              <Icon name="chevron" size={20} color={palette.onSurfaceVariant} />
            </Pressable>
            {open === s.store.id ? <StoreDetails entry={s} /> : null}
          </View>
        ))}

        {data && !loading ? (
          <View style={{ gap: 6, marginTop: 16 }}>
            {data.storesWithoutPrices > 0 ? (
              <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>
                {data.storesWithoutPrices} weitere {data.storesWithoutPrices === 1 ? 'Markt hat' : 'Märkte haben'} noch keine Preise.
              </Text>
            ) : null}
            {data.storesStale ? <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>Marktliste evtl. veraltet.</Text> : null}
            <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>
              Preise sind Richtwerte und können im Laden abweichen. {data.attribution}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
