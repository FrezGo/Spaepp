import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useServerEvents, useSession } from '@/lib/session';
import type { PriceAlert } from '@/lib/types';
import { Icon, type, usePalette } from '@/lib/ui';
import { euro } from './PriceChart';

/** Kleine Karte auf der Startseite: Preisalarme, mit erreichten Wunschpreisen hervorgehoben. */
export function AlertsCard() {
  const palette = usePalette();
  const { api } = useSession();
  const router = useRouter();
  const [alerts, setAlerts] = useState<PriceAlert[] | null>(null);

  const load = useCallback(() => {
    api.alerts().then(
      (d) => setAlerts(d.alerts),
      () => setAlerts(null),
    );
  }, [api]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  useServerEvents((e) => {
    if (e.type === 'alerts.changed' || e.type === 'resync') load();
  });

  const hits = (alerts ?? []).filter((a) => a.active && a.hit);
  const active = (alerts ?? []).filter((a) => a.active).length;
  const first = hits[0]?.hit;
  const title = hits.length ? (hits.length === 1 ? `${hits[0].query} für ${euro(first!.priceCents)}` : `${hits.length} Wunschpreise erreicht`) : 'Preisalarm';
  const subtitle = hits.length
    ? hits.length === 1
      ? `bei ${first!.store.allBranches ? (first!.chainName ?? first!.store.name) : first!.store.name} · Wunschpreis ${euro(hits[0].targetCents)}`
      : hits.map((a) => a.query).join(', ')
    : active
      ? `${active} ${active === 1 ? 'Alarm' : 'Alarme'} aktiv, noch nichts unter Wunschpreis`
      : 'Bescheid bekommen, wenn z. B. Kaffee unter deinen Wunschpreis fällt';
  const bg = hits.length ? palette.tertiaryContainer : palette.surfaceContainerLowest;
  const fg = hits.length ? palette.onTertiaryContainer : palette.onSurface;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}. Preisalarme öffnen`}
      onPress={() => router.push('/alerts')}
      style={({ pressed }) => [{ backgroundColor: bg, borderRadius: 28, paddingVertical: 14, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', gap: 12 }, pressed && { opacity: 0.9 }]}
    >
      <Icon name={hits.length ? 'tag' : 'bell'} size={22} color={fg} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.label, { color: fg }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[type.hint, { color: hits.length ? fg : palette.onSurfaceVariant }]} numberOfLines={1}>
          {subtitle}
        </Text>
      </View>
      <Icon name="chevron" size={20} color={fg} />
    </Pressable>
  );
}
