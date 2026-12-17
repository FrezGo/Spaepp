import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSession } from '@/lib/session';
import type { TrackerResult } from '@/lib/types';
import { Icon, type, usePalette } from '@/lib/ui';
import { PriceChart, euro } from './PriceChart';

/** Karte auf der Startseite: bester Kastenpreis im Umkreis mit kleinem 30-Tage-Verlauf. */
export function TrackerCard({ productId, reloadKey }: { productId: string; reloadKey?: unknown }) {
  const palette = usePalette();
  const { api } = useSession();
  const router = useRouter();
  const [data, setData] = useState<TrackerResult | null>(null);
  const [hidden, setHidden] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      api.tracker(productId).then(
        (d) => {
          if (!alive) return;
          setData(d);
          setHidden(false);
        },
        // Noch keine Liste mit Standort o. Ä.: Karte einfach weglassen, die Startseite bleibt ruhig.
        () => alive && setHidden(true),
      );
      return () => {
        alive = false;
      };
      // reloadKey: neu laden, wenn sich die Listen ändern (z. B. erster Standort gesetzt)
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [api, productId, reloadKey]),
  );

  if (hidden || !data) return null;
  const best = data.best;
  const lowNow = best && data.stats && best.priceCents <= data.stats.lowestCents;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${data.product.name} ${data.product.size}: ${best ? `bester Preis ${euro(best.priceCents)} bei ${best.store.name}` : 'noch kein Preis bekannt'}. Details öffnen`}
      onPress={() => router.push({ pathname: '/tracker/[product]', params: { product: productId } })}
      style={({ pressed }) => [
        { backgroundColor: palette.primaryContainer, borderRadius: 28, padding: 20, paddingBottom: 12, gap: 6 },
        pressed && { opacity: 0.9 },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name="trend" size={20} color={palette.onPrimaryContainer} />
        <Text style={[type.label, { color: palette.onPrimaryContainer, flex: 1 }]} numberOfLines={1}>
          {data.product.name} · {data.product.size}
        </Text>
        <Icon name="chevron" size={20} color={palette.onPrimaryContainer} />
      </View>
      {best ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[type.title, { color: palette.onPrimaryContainer }]}>{euro(best.priceCents)}</Text>
            <Text style={[type.hint, { color: palette.onPrimaryContainer }]} numberOfLines={1}>
              {best.store.allBranches ? `${best.chainName}, alle Filialen` : best.store.name}
              {lowNow ? ' · Tiefstpreis' : ''}
            </Text>
          </View>
          {data.history.length > 1 ? (
            <View style={{ width: 120 }}>
              <PriceChart history={data.history} days={30} height={56} compact />
            </View>
          ) : null}
        </View>
      ) : (
        <Text style={[type.body, { color: palette.onPrimaryContainer }]}>Noch kein Kastenpreis im Umkreis bekannt. Tippen, um einen zu melden.</Text>
      )}
    </Pressable>
  );
}
