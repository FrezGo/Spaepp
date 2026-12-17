import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { useSession } from '@/lib/session';
import type { TrackerPrice, TrackerResult } from '@/lib/types';
import { PriceChart, euro } from '@/components/PriceChart';
import { Button, ButtonGroup, Chip, ErrorText, Field, Icon, ScreenHeader, Switch, groupRow, shapes, type, usePalette, useStyles } from '@/lib/ui';

type Range = '30' | '90' | '180';

const km = (v: number) => `${v.toLocaleString('de-DE')} km`;

function age(iso: string) {
  const days = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000));
  if (days === 0) return 'heute';
  if (days === 1) return 'gestern';
  if (days < 14) return `vor ${days} Tagen`;
  return `vor ${Math.round(days / 7)} Wochen`;
}

function sourceLabel(p: TrackerPrice) {
  const when = age(p.observedAt);
  const offer = p.isOffer ? (p.validTo ? `Angebot bis ${new Date(p.validTo).toLocaleDateString('de-DE')} · ` : 'Angebot · ') : '';
  if (p.source === 'user') return `${offer}aus der Gruppe gemeldet, ${when}`;
  if (p.source.startsWith('openprices')) return `${offer}Open Prices, ${when}`;
  return `${offer}Onlineshop, ${when}`;
}

function where(p: TrackerPrice) {
  const name = p.store.allBranches ? `${p.chainName}, alle Filialen` : (p.store.name ?? p.chainName);
  // Freitext-Märkte liegen auf dem Listen-Standort (0 km): Entfernung dann weglassen.
  return [name, p.store.distanceKm ? km(p.store.distanceKm) : null].filter(Boolean).join(' · ');
}

/** Bester Preis im Cookie-Shape (in Späpp nur für den günstigsten Markt). */
function BestCookie({ price }: { price: TrackerPrice }) {
  const palette = usePalette();
  return (
    <View style={{ width: 220, height: 220, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
      <Svg width={220} height={220} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        <Path d={shapes.cookie} fill={palette.primary} />
      </Svg>
      <Text style={[type.label, { color: palette.onPrimary, opacity: 0.9 }]}>bester Preis</Text>
      <Text style={[type.display, { color: palette.onPrimary }]} accessibilityLabel={`Bester Preis ${euro(price.priceCents)}`}>
        {euro(price.priceCents)}
      </Text>
      <Text style={[type.hint, { color: palette.onPrimary, opacity: 0.9 }]}>zzgl. Pfand</Text>
    </View>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  const palette = usePalette();
  return (
    <View style={{ flex: 1, backgroundColor: palette.surfaceContainerLowest, borderRadius: 20, padding: 14, gap: 2 }}>
      <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>{label}</Text>
      <Text style={[type.label, { fontSize: 18, lineHeight: 24, color: palette.onSurface }]}>{value}</Text>
      {hint ? (
        <Text style={[type.hint, { color: palette.onSurfaceVariant }]} numberOfLines={2}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

/** Formular „Preis melden“: Markt wählen (oder eintippen), Kastenpreis, Angebot ja/nein. */
function ReportForm({ data, onDone }: { data: TrackerResult; onDone: () => void }) {
  const palette = usePalette();
  const styles = useStyles();
  const { api } = useSession();
  const [storeOsmId, setStoreOsmId] = useState<string | null>(null);
  const [storeName, setStoreName] = useState('');
  const [price, setPrice] = useState('');
  const [isOffer, setIsOffer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cents = Math.round(Number(price.replace(/[€\s]/g, '').replace(',', '.')) * 100);
  const valid = Number.isFinite(cents) && cents > 0 && (storeOsmId || storeName.trim());

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.reportTrackerPrice(data.product.id, {
        listId: data.list.id,
        storeOsmId,
        storeName: storeOsmId ? null : storeName.trim(),
        priceCents: cents,
        isOffer,
      });
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.card, { gap: 14 }]}>
      <Text style={styles.h2}>Preis aus dem Laden melden</Text>
      <Text style={[type.hint, { color: palette.onSurfaceVariant, marginTop: -8 }]}>
        Für einen ganzen Kasten {data.product.size.replace(/^Kasten /, '')}, ohne Pfand. Alle in deiner Gruppe sehen ihn sofort.
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {data.stores.slice(0, 12).map((s) => {
          const selected = storeOsmId === s.osmId;
          return (
            <Pressable
              key={s.osmId}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => {
                setStoreOsmId(selected ? null : s.osmId);
                setStoreName('');
              }}
              style={({ pressed }) => [
                styles.chip,
                {
                  backgroundColor: selected ? palette.secondaryContainer : 'transparent',
                  borderColor: selected ? 'transparent' : palette.outline,
                  paddingLeft: selected ? 8 : 14,
                },
                pressed && { opacity: 0.8 },
              ]}
            >
              {selected ? <Icon name="check" size={18} color={palette.onSecondaryContainer} /> : null}
              <Text style={[styles.chipText, { color: selected ? palette.onSecondaryContainer : palette.onSurfaceVariant }]} numberOfLines={1}>
                {s.name}
                {s.distanceKm != null ? ` · ${km(s.distanceKm)}` : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Field
        label={data.stores.length ? 'Anderer Markt, z. B. Getränkemarkt' : 'Markt'}
        icon="pin"
        placeholder="z. B. Getränke Hoffmann"
        value={storeName}
        onChangeText={(t) => {
          setStoreName(t);
          if (t) setStoreOsmId(null);
        }}
        onCard
      />
      <Field label="Kastenpreis" icon="tag" placeholder="z. B. 15,99" keyboardType="decimal-pad" value={price} onChangeText={setPrice} onCard />
      <Switch value={isOffer} onChange={setIsOffer} label="Ist gerade im Angebot" />
      <ErrorText>{error}</ErrorText>
      <Button title="Preis speichern" icon="check" onPress={save} loading={saving} disabled={!valid} />
    </View>
  );
}

export default function TrackerScreen() {
  const palette = usePalette();
  const styles = useStyles();
  const router = useRouter();
  const { api } = useSession();
  const { product } = useLocalSearchParams<{ product: string }>();
  const [listId, setListId] = useState<string | null>(null);
  const [data, setData] = useState<TrackerResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [range, setRange] = useState<Range>('90');
  const [reporting, setReporting] = useState(false);
  const [thanks, setThanks] = useState(false);

  const load = useCallback(
    () =>
      api.tracker(product, listId).then(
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
    [api, product, listId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const best = data?.best ?? null;
  const stats = data?.stats ?? null;
  const others = data?.current.slice(1) ?? [];
  const lowNow = best && stats && best.priceCents <= stats.lowestCents && data!.history.length > 1;
  const aboveAvg = best && stats && best.priceCents > stats.averageCents;

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: 0, paddingBottom: 48 }]} keyboardShouldPersistTaps="handled">
        <View style={{ marginHorizontal: -16 }}>
          <ScreenHeader
            nav="back"
            onNav={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            title={data ? data.product.name : 'Preis-Tracker'}
            subtitle={
              data
                ? `${data.product.size} · Märkte im Umkreis von ${data.radiusKm} km um ${data.list.locationLabel ?? data.list.name}`
                : undefined
            }
          />
        </View>

        {data && data.lists.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
            {data.lists.map((l) => (
              <Chip
                key={l.id}
                icon={l.id === data.list.id ? 'check' : 'pin'}
                tone={l.id === data.list.id ? 'secondary' : 'outline'}
                label={l.locationLabel ? `${l.name} · ${l.locationLabel}` : l.name}
                onPress={() => {
                  setLoading(true);
                  setListId(l.id);
                }}
              />
            ))}
          </ScrollView>
        ) : null}

        {loading ? (
          <View style={{ paddingVertical: 48, alignItems: 'center', gap: 12 }}>
            <ActivityIndicator color={palette.primary} size="large" />
            <Text style={styles.muted}>Preise werden gesucht…</Text>
          </View>
        ) : null}

        <ErrorText>{error}</ErrorText>
        {error ? <Button title="Nochmal versuchen" variant="tonal" onPress={() => { setLoading(true); void load(); }} /> : null}

        {data && !loading && !best ? (
          <View style={[styles.card, { gap: 8 }]}>
            <Text style={styles.h2}>Noch kein Kastenpreis im Umkreis</Text>
            <Text style={styles.muted}>
              Späpp sucht jede Nacht nach Paulaner Spezi. Für Kästen gibt es online aber wenig Preise, am schnellsten geht es, wenn ihr den Preis im Laden meldet.
            </Text>
          </View>
        ) : null}

        {best && !loading ? (
          <View style={{ gap: 12 }}>
            <BestCookie price={best} />
            <View style={{ alignItems: 'center', gap: 4 }}>
              <Text style={[type.title, { color: palette.onSurface, textAlign: 'center' }]}>
                {best.store.allBranches ? best.chainName : best.store.name}
              </Text>
              <Text style={[styles.muted, { textAlign: 'center' }]}>{[best.store.allBranches ? 'alle Filialen' : best.store.address, best.store.distanceKm ? km(best.store.distanceKm) : null].filter(Boolean).join(' · ')}</Text>
              <Text style={[type.hint, { color: palette.onSurfaceVariant, textAlign: 'center' }]}>{sourceLabel(best)}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 6 }}>
                {lowNow ? <Chip tone="offer" label={`Tiefstpreis der letzten ${data!.historyDays} Tage`} /> : null}
                {best.isOffer && !lowNow ? <Chip tone="offer" label="Im Angebot" /> : null}
                {others[0] && others[0].priceCents > best.priceCents ? (
                  <Chip tone="offer" label={`${euro(others[0].priceCents - best.priceCents)} günstiger als ${others[0].store.allBranches ? others[0].chainName : others[0].store.name}`} />
                ) : null}
              </View>
            </View>
          </View>
        ) : null}

        {data && !loading && data.history.length ? (
          <>
            <Text style={styles.section}>Preisverlauf</Text>
            <View style={[styles.card, { gap: 16, paddingHorizontal: 16 }]}>
              <ButtonGroup<Range>
                value={range}
                onChange={setRange}
                options={[
                  { value: '30', label: '30 Tage' },
                  { value: '90', label: '90 Tage' },
                  { value: '180', label: '6 Monate' },
                ]}
              />
              <PriceChart history={data.history} days={Number(range)} />
              <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>Günstigster beobachteter Kastenpreis im Umkreis. Der Kreis markiert den Tiefstpreis.</Text>
            </View>
            {stats ? (
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Stat label="Tiefstpreis" value={euro(stats.lowestCents)} hint={`${stats.lowestChainName}\n${new Date(stats.lowestDate).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}`} />
                <Stat label="Durchschnitt" value={euro(stats.averageCents)} hint={aboveAvg ? 'jetzt teurer' : 'jetzt günstiger'} />
                <Stat label="Höchstpreis" value={euro(stats.highestCents)} />
              </View>
            ) : null}
          </>
        ) : null}

        {others.length && !loading ? <Text style={styles.section}>Weitere Märkte</Text> : null}
        {!loading
          ? others.map((p, i) => (
              <View key={p.id} style={[groupRow(palette, i, others.length), { padding: 16, minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[type.item, { color: palette.onSurface }]} numberOfLines={1}>
                    {where(p)}
                  </Text>
                  <Text style={[type.hint, { color: palette.onSurfaceVariant }]} numberOfLines={1}>
                    {sourceLabel(p)}
                  </Text>
                </View>
                <Text style={[type.label, { fontSize: 17, color: palette.onSurface }]}>{euro(p.priceCents)}</Text>
              </View>
            ))
          : null}

        {data && !loading ? (
          <View style={{ marginTop: 16, gap: 12 }}>
            {thanks ? <Chip tone="info" icon="check" label="Danke! Dein Preis ist gespeichert." /> : null}
            {reporting ? (
              <ReportForm
                data={data}
                onDone={() => {
                  setReporting(false);
                  setThanks(true);
                  void load();
                }}
              />
            ) : (
              <Button title="Preis aus dem Laden melden" icon="plus" variant="tonal" onPress={() => { setReporting(true); setThanks(false); }} />
            )}
            <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>
              Preise ohne Pfand (beim Glas-Kasten meist 3,10 €). Sie sind Richtwerte und können im Laden abweichen. {data.storesStale ? 'Marktliste evtl. veraltet. ' : ''}
              {data.attribution}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
