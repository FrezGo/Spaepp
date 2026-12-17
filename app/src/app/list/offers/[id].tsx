import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';
import { useSession } from '@/lib/session';
import type { Offer, OfferSort, OffersResult } from '@/lib/types';
import { Button, ErrorText, Field, Icon, IconButton, ScreenHeader, groupRow, usePalette, shapes, useStyles, type } from '@/lib/ui';

const PAGE = 40;

const euro = (cents: number) => (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
const km = (v: number) => `${v.toLocaleString('de-DE')} km`;

function age(iso: string) {
  const days = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000));
  if (days === 0) return 'heute';
  if (days === 1) return 'gestern';
  if (days < 14) return `vor ${days} Tagen`;
  return `vor ${Math.round(days / 7)} Wochen`;
}

function sourceLabel(o: Offer) {
  if (o.isOffer) return o.validTo ? `Angebot bis ${new Date(o.validTo).toLocaleDateString('de-DE')}` : 'Angebot';
  const when = age(o.observedAt);
  if (o.source === 'user') return `Eintrag aus der Gruppe, ${when}`;
  if (o.source.startsWith('openprices')) return `Open Prices, ${when}`;
  return `Onlineshop, ${when}`;
}

/** Selectable filter chip (M3): tonal with a check when selected, outlined otherwise. */
function FilterChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const palette = usePalette();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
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
        {label}
      </Text>
    </Pressable>
  );
}

/** Two-part connected button group: Angebote | Alle Preise. */
function ModeToggle({ all, onChange }: { all: boolean; onChange: (all: boolean) => void }) {
  const palette = usePalette();
  const part = (label: string, value: boolean, first: boolean) => {
    const selected = all === value;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        onPress={() => onChange(value)}
        style={({ pressed }) => [
          {
            flex: 1,
            height: 44,
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            gap: 6,
            backgroundColor: selected ? palette.primary : palette.surfaceContainerLowest,
            borderTopLeftRadius: first ? 22 : 8,
            borderBottomLeftRadius: first ? 22 : 8,
            borderTopRightRadius: first ? 8 : 22,
            borderBottomRightRadius: first ? 8 : 22,
          },
          pressed && { opacity: 0.88 },
        ]}
      >
        {selected ? <Icon name="check" size={18} color={palette.onPrimary} /> : null}
        <Text style={[type.label, { color: selected ? palette.onPrimary : palette.onSurface }]}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: 'row', gap: 3 }}>
      {part('Angebote', false, true)}
      {part('Alle Preise', true, false)}
    </View>
  );
}

/** Burst shape: in Späpp only used for discounts. */
function DiscountBurst({ percent }: { percent: number | null }) {
  const palette = usePalette();
  return (
    <View style={{ width: 56, height: 56, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={percent ? `${percent} Prozent günstiger` : 'Angebot'}>
      <Svg width={56} height={56} viewBox="0 0 100 100" style={{ position: 'absolute' }}>
        <Path d={shapes.burst} fill={palette.tertiaryContainer} />
      </Svg>
      <Text style={[type.label, { color: palette.onTertiaryContainer, fontSize: percent ? 14 : 18 }]}>{percent ? `−${percent}%` : '%'}</Text>
    </View>
  );
}

function OfferRow({ offer, index, count, added, onAdd }: { offer: Offer; index: number; count: number; added: boolean; onAdd: () => void }) {
  const palette = usePalette();
  const showBurst = offer.isOffer || offer.discountPercent != null;
  const where = offer.store.allBranches
    ? [`${offer.chainName}, alle Filialen`, offer.store.distanceKm != null ? km(offer.store.distanceKm) : null]
    : [offer.store.name ?? offer.chainName, offer.store.distanceKm != null ? km(offer.store.distanceKm) : null];
  return (
    <View style={[groupRow(palette, index, count), { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: showBurst ? 10 : 16, paddingRight: 4, minHeight: 76 }]}>
      {showBurst ? <DiscountBurst percent={offer.discountPercent} /> : null}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={[type.item, { color: palette.onSurface }]} numberOfLines={2}>
          {offer.name}
        </Text>
        {offer.brand || offer.quantity ? (
          <Text style={[type.hint, { color: palette.onSurfaceVariant }]} numberOfLines={1}>
            {[offer.brand, offer.quantity].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
        <Text style={[type.hint, { color: palette.onSurfaceVariant }]} numberOfLines={1}>
          {where.filter(Boolean).join(' · ')}
        </Text>
        <Text style={[type.hint, { color: offer.isOffer ? palette.onSurface : palette.onSurfaceVariant, fontFamily: offer.isOffer ? type.label.fontFamily : type.hint.fontFamily }]} numberOfLines={1}>
          {sourceLabel(offer)}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <Text style={[type.label, { fontSize: 18, lineHeight: 24, color: palette.onSurface }]}>{euro(offer.priceCents)}</Text>
        {offer.regularPriceCents ? (
          <Text style={[type.hint, { color: palette.onSurfaceVariant, textDecorationLine: 'line-through' }]} accessibilityLabel={`statt ${euro(offer.regularPriceCents)}`}>
            {euro(offer.regularPriceCents)}
          </Text>
        ) : null}
      </View>
      <IconButton
        icon={added ? 'check' : 'plus'}
        label={added ? `${offer.name} steht auf der Liste` : `${offer.name} auf die Liste setzen`}
        variant={added ? 'filled' : 'tonal'}
        onPress={added ? () => {} : onAdd}
      />
    </View>
  );
}

type Filters = { q: string; chain: string | null; sort: OfferSort; all: boolean };

export default function OffersScreen() {
  const palette = usePalette();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { api } = useSession();
  const router = useRouter();

  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Filters>({ q: '', chain: null, sort: 'discount', all: false });
  const [data, setData] = useState<OffersResult | null>(null);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(() => new Set());
  const [addError, setAddError] = useState<string | null>(null);
  // Only the newest request may update the screen (search typing, filter taps).
  const requestNo = useRef(0);

  // Search as you type, with a short pause so not every letter hits the server.
  useEffect(() => {
    const q = search.trim();
    if (q === filters.q) return;
    const t = setTimeout(() => {
      setLoading(true);
      setFilters((f) => ({ ...f, q }));
    }, 350);
    return () => clearTimeout(t);
  }, [search, filters.q]);

  const fetchFirstPage = useCallback(() => {
    const no = ++requestNo.current;
    return api.offers(id, { ...filters, limit: PAGE }).then(
      (d) => {
        if (no !== requestNo.current) return;
        setData(d);
        setOffers(d.offers);
        setError(null);
        setLoading(false);
      },
      (e: Error) => {
        if (no !== requestNo.current) return;
        setError(e.message);
        setLoading(false);
      },
    );
  }, [api, id, filters]);

  useEffect(() => {
    void fetchFirstPage();
  }, [fetchFirstPage]);

  const retry = () => {
    setLoading(true);
    setError(null);
    void fetchFirstPage();
  };

  const loadMore = () => {
    if (!data?.hasMore || loading || loadingMore) return;
    const no = requestNo.current;
    setLoadingMore(true);
    api.offers(id, { ...filters, offset: offers.length, limit: PAGE }).then(
      (d) => {
        setLoadingMore(false);
        if (no !== requestNo.current) return;
        setData(d);
        setOffers((prev) => {
          const seen = new Set(prev.map((o) => o.id));
          return [...prev, ...d.offers.filter((o) => !seen.has(o.id))];
        });
      },
      (e: Error) => {
        setLoadingMore(false);
        if (no === requestNo.current) setError(e.message);
      },
    );
  };

  const addToList = async (offer: Offer) => {
    setAddError(null);
    setAdded((prev) => new Set(prev).add(offer.id));
    try {
      await api.addItem(id, offer.name, offer.quantity);
    } catch (e) {
      setAdded((prev) => {
        const next = new Set(prev);
        next.delete(offer.id);
        return next;
      });
      setAddError((e as Error).message);
    }
  };

  const set = (patch: Partial<Filters>) => {
    setLoading(true);
    setError(null);
    setFilters((f) => ({ ...f, ...patch }));
  };
  const noun = filters.all ? (data?.total === 1 ? 'Preis' : 'Preise') : data?.total === 1 ? 'Angebot' : 'Angebote';
  const chainOptions = data?.chains ?? [];
  const selectedChainMissing = filters.chain && !chainOptions.some((c) => c.key === filters.chain);

  const header = (
    <View>
      <View style={{ marginHorizontal: -16 }}>
        <ScreenHeader
          nav="back"
          onNav={() => (router.canGoBack() ? router.back() : router.replace({ pathname: '/list/[id]', params: { id } }))}
          title="Angebote"
          subtitle={
            data
              ? `${data.total.toLocaleString('de-DE')} ${noun} im Umkreis von ${data.radiusKm} km${filters.chain ? `, ${chainOptions.find((c) => c.key === filters.chain)?.name ?? ''}` : ''}`
              : 'Alles, was die Märkte in deiner Nähe gerade günstiger anbieten'
          }
        />
      </View>
      <View style={{ gap: 12, marginTop: 16 }}>
        <Field
          icon="search"
          placeholder="Angebote durchsuchen, z. B. Kaffee"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
          autoCorrect={false}
          accessibilityLabel="Angebote durchsuchen"
        />
        <ModeToggle all={filters.all} onChange={(all) => set({ all })} />
      </View>
      {chainOptions.length || selectedChainMissing ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: 12 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          <FilterChip label="Alle Märkte" selected={!filters.chain} onPress={() => set({ chain: null })} />
          {chainOptions.map((c) => (
            <FilterChip key={c.key} label={`${c.name} ${c.count}`} selected={filters.chain === c.key} onPress={() => set({ chain: filters.chain === c.key ? null : c.key })} />
          ))}
        </ScrollView>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, marginTop: 8 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        <FilterChip label="Größter Rabatt" selected={filters.sort === 'discount'} onPress={() => set({ sort: 'discount' })} />
        <FilterChip label="Günstigste zuerst" selected={filters.sort === 'price'} onPress={() => set({ sort: 'price' })} />
        <FilterChip label="A–Z" selected={filters.sort === 'name'} onPress={() => set({ sort: 'name' })} />
      </ScrollView>
      <View style={{ height: 16 }} />
      <ErrorText>{error}</ErrorText>
      {error ? <Button title="Nochmal versuchen" variant="tonal" onPress={retry} style={{ marginTop: 12 }} /> : null}
      <ErrorText>{addError}</ErrorText>
      {loading && !error ? (
        <View style={{ paddingVertical: 48, alignItems: 'center', gap: 12 }}>
          <ActivityIndicator color={palette.primary} size="large" />
          <Text style={styles.muted}>Angebote werden geladen…</Text>
        </View>
      ) : null}
      {!loading && !error && data && offers.length === 0 ? (
        <View style={[styles.card, { gap: 8 }]}>
          <Text style={styles.h2}>{filters.q || filters.chain ? 'Nichts gefunden' : filters.all ? 'Noch keine Preise in der Nähe' : 'Gerade keine Angebote bekannt'}</Text>
          <Text style={styles.muted}>
            {filters.q || filters.chain
              ? filters.chain
                ? 'Probier einen anderen Suchbegriff oder wähl „Alle Märkte“.'
                : 'Probier einen anderen Suchbegriff.'
              : filters.all
                ? 'Für die Märkte in deiner Nähe liegen noch keine Preise vor. Späpp sammelt jede Nacht neue Preise.'
                : 'Für die Märkte in deiner Nähe kennt Späpp gerade keine Angebote. Unter „Alle Preise“ siehst du die normalen Preise.'}
          </Text>
          {!filters.all && !filters.q && !filters.chain ? <Button title="Alle Preise ansehen" variant="tonal" onPress={() => set({ all: true })} /> : null}
        </View>
      ) : null}
    </View>
  );

  const footer = data && !loading ? (
    <View style={{ gap: 6, marginTop: 16 }}>
      {loadingMore ? <ActivityIndicator color={palette.primary} style={{ marginBottom: 8 }} /> : null}
      {data.hasMore && !loadingMore ? <Button title="Mehr laden" variant="text" onPress={loadMore} /> : null}
      {data.storesTotal == null || data.storesStale ? (
        <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>Marktliste gerade nicht aktuell, evtl. sind auch Ketten ohne Markt in deiner Nähe dabei.</Text>
      ) : null}
      {offers.length ? (
        <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>
          Mit + setzt du einen Artikel auf die Liste. Preise sind Richtwerte und können im Laden abweichen. {data.attribution}
        </Text>
      ) : null}
    </View>
  ) : undefined;

  return (
    <View style={styles.screen}>
      <FlatList
        data={loading ? [] : offers}
        keyExtractor={(o) => o.id}
        renderItem={({ item, index }) => (
          <OfferRow offer={item} index={index} count={offers.length} added={added.has(item.id)} onAdd={() => void addToList(item)} />
        )}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.content, { paddingTop: 0, paddingBottom: 48, gap: 0 }]}
      />
    </View>
  );
}

