import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useServerEvents, useSession } from '@/lib/session';
import type { AlertPrice, AlertsResult, PriceAlert } from '@/lib/types';
import { ensureNotificationPermission, markAlertsSeen, notificationsAllowed, notificationsSupported, setBackgroundCheck } from '@/lib/alerts';
import { ItemAutocomplete } from '@/components/ItemAutocomplete';
import { euro } from '@/components/PriceChart';
import { Button, Chip, ErrorText, Field, Icon, IconButton, NO_DEVICE_SUGGESTIONS, ScreenHeader, Switch, groupRow, type, usePalette, useStyles } from '@/lib/ui';

const km = (v: number) => `${v.toLocaleString('de-DE')} km`;

/** "4,99" / "4.99 €" -> 499, sonst NaN */
function parseCents(text: string) {
  const t = text.replace(/[€\s]/g, '').replace(',', '.');
  if (!t) return NaN;
  return Math.round(Number(t) * 100);
}

const centsText = (c: number) => (c / 100).toFixed(2).replace('.', ',');

function where(p: AlertPrice) {
  const name = p.store.allBranches ? `${p.chainName ?? p.store.name}, alle Filialen` : p.store.name;
  return [name, p.store.distanceKm ? km(p.store.distanceKm) : null].filter(Boolean).join(' · ');
}

function age(iso: string) {
  const days = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 86_400_000));
  if (days === 0) return 'heute';
  if (days === 1) return 'gestern';
  return `vor ${days} Tagen`;
}

function sourceLabel(p: AlertPrice) {
  const offer = p.isOffer ? (p.validTo ? `Angebot bis ${new Date(p.validTo).toLocaleDateString('de-DE')} · ` : 'Angebot · ') : '';
  const src = p.source === 'user' ? 'aus der Gruppe' : p.source.startsWith('openprices') ? 'Open Prices' : 'Onlineshop';
  return `${offer}${src}, ${age(p.observedAt)}`;
}

/** Ein Preis aus der Vorschau oder vom Alarm: Produkt, Markt, Preis. */
function PriceRow({ p, index, count, onPress, selected }: { p: AlertPrice; index: number; count: number; onPress?: () => void; selected?: boolean }) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        groupRow(palette, index, count),
        { padding: 14, paddingLeft: 18, flexDirection: 'row', alignItems: 'center', gap: 12 },
        selected && { backgroundColor: palette.secondaryContainer },
        pressed && { backgroundColor: palette.surfaceContainerHigh },
      ]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[type.item, { color: palette.onSurface, fontSize: 16 }]} numberOfLines={1}>
          {p.productName}
          {p.quantity ? ` · ${p.quantity}` : ''}
        </Text>
        <Text style={[type.hint, { color: palette.onSurfaceVariant }]} numberOfLines={1}>
          {where(p)}
        </Text>
        <Text style={[type.hint, { color: palette.onSurfaceVariant }]} numberOfLines={1}>
          {sourceLabel(p)}
        </Text>
      </View>
      <Text style={[type.label, { fontSize: 17, color: palette.onSurface }]}>{euro(p.priceCents)}</Text>
    </Pressable>
  );
}

/** Formular „Neuer Preisalarm“: Produkt suchen, aktuelle Preise sehen, Wunschpreis setzen. */
function NewAlertForm({ data, onCreated, onCancel }: { data: AlertsResult; onCreated: (a: PriceAlert) => void; onCancel: () => void }) {
  const palette = usePalette();
  const styles = useStyles();
  const { api } = useSession();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(false);
  const [target, setTarget] = useState('');
  const [listId, setListId] = useState<string | null>(data.lists[0]?.id ?? null);
  const [preview, setPreview] = useState<{ q: string; prices: AlertPrice[] } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ticket = useRef(0);

  // Preise im Umkreis zur Eingabe, kurz entprellt; alte Antworten werden verworfen
  const q = query.trim();
  useEffect(() => {
    const mine = ++ticket.current;
    if (q.length < 2) return;
    const timer = setTimeout(() => {
      api.alertPreview(q, listId).then(
        (r) => {
          if (mine === ticket.current) setPreview({ q: `${listId}|${q}`, prices: r.prices });
        },
        (e: Error) => {
          if (mine !== ticket.current) return;
          setError(e.message);
          setPreview({ q: `${listId}|${q}`, prices: [] });
        },
      );
    }, 350);
    return () => clearTimeout(timer);
  }, [api, q, listId]);
  const shown = q.length >= 2 && preview?.q === `${listId}|${q}` ? preview : null;
  const searching = q.length >= 2 && !shown;

  const cents = parseCents(target);
  const valid = query.trim().length >= 2 && Number.isFinite(cents) && cents > 0;
  const cheapest = shown?.prices[0] ?? null;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const { alert } = await api.createAlert({ query: query.trim(), targetCents: cents, listId });
      await ensureNotificationPermission();
      await setBackgroundCheck(true);
      onCreated(alert);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={[styles.card, { gap: 14 }]}>
      <Text style={styles.h2}>Neuer Preisalarm</Text>
      <Field
        label="Produkt"
        icon="search"
        placeholder="z. B. Kaffee, Butter, Jacobs Krönung"
        value={query}
        onChangeText={(t) => {
          setQuery(t);
          setPicked(false);
          setError(null);
        }}
        autoFocus
        onCard
        {...NO_DEVICE_SUGGESTIONS}
      />
      {!picked ? (
        <ItemAutocomplete
          api={api}
          query={query}
          max={3}
          onPick={(name) => {
            setQuery(name);
            setPicked(true);
          }}
        />
      ) : null}

      {data.lists.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {data.lists.map((l) => (
            <Chip
              key={l.id}
              icon={l.id === listId ? 'check' : 'pin'}
              tone={l.id === listId ? 'secondary' : 'outline'}
              label={l.locationLabel ? `${l.name} · ${l.locationLabel}` : l.name}
              onPress={() => setListId(l.id)}
            />
          ))}
        </ScrollView>
      ) : null}

      {searching ? <ActivityIndicator color={palette.primary} /> : null}
      {shown ? (
        shown.prices.length ? (
          <View style={{ gap: 8 }}>
            <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>
              Jetzt im Umkreis von {data.radiusKm} km. Tipp auf ein Produkt, um nur genau dieses zu beobachten.
            </Text>
            <View style={{ gap: 3 }}>
              {shown.prices.slice(0, 6).map((p, i, arr) => (
                <PriceRow
                  key={p.priceId}
                  p={p}
                  index={i}
                  count={arr.length}
                  selected={query.trim() === p.productName}
                  onPress={() => {
                    setQuery(p.productName);
                    setPicked(true);
                  }}
                />
              ))}
            </View>
          </View>
        ) : (
          <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>
            Gerade kein Preis dafür im Umkreis bekannt. Der Alarm klappt trotzdem: Späpp sucht das Produkt ab jetzt jede Nacht mit.
          </Text>
        )
      ) : null}

      <Field
        label="Wunschpreis"
        icon="tag"
        placeholder={cheapest ? `z. B. ${centsText(Math.max(1, Math.round(cheapest.priceCents * 0.85)))}` : 'z. B. 4,99'}
        keyboardType="decimal-pad"
        value={target}
        onChangeText={setTarget}
        onCard
      />
      {cheapest && Number.isFinite(cents) && cents >= cheapest.priceCents ? (
        <Chip tone="offer" icon="check" label={`Schon jetzt erreicht: ${euro(cheapest.priceCents)} bei ${cheapest.store.name}`} />
      ) : null}
      <ErrorText>{error}</ErrorText>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button title="Abbrechen" variant="text" onPress={onCancel} />
        <Button title="Alarm setzen" icon="bell" onPress={save} loading={saving} disabled={!valid} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

/** Ein Alarm in der Liste; aufgeklappt mit Preisen, Wunschpreis ändern, pausieren, löschen. */
function AlertRow({
  alert,
  index,
  count,
  open,
  onToggle,
  onChanged,
  onDeleted,
}: {
  alert: PriceAlert;
  index: number;
  count: number;
  open: boolean;
  onToggle: () => void;
  onChanged: (a: PriceAlert) => void;
  onDeleted: () => void;
}) {
  const palette = usePalette();
  const { api } = useSession();
  const [target, setTarget] = useState(centsText(alert.targetCents));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cents = parseCents(target);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const best = alert.best;
  const status = !alert.active
    ? 'Pausiert'
    : alert.hit
      ? `Erreicht: ${euro(alert.hit.priceCents)} bei ${alert.hit.store.allBranches ? (alert.hit.chainName ?? alert.hit.store.name) : alert.hit.store.name}`
      : best
        ? `Jetzt ab ${euro(best.priceCents)} bei ${best.store.allBranches ? (best.chainName ?? best.store.name) : best.store.name}`
        : 'Noch kein Preis im Umkreis bekannt';

  return (
    <View style={[groupRow(palette, index, count), { overflow: 'hidden' }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={({ pressed }) => [{ padding: 16, paddingLeft: 20, flexDirection: 'row', alignItems: 'center', gap: 12 }, pressed && { backgroundColor: palette.surfaceContainerHigh }]}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: alert.hit ? palette.tertiaryContainer : alert.active ? palette.primaryContainer : palette.surfaceContainerHigh,
          }}
        >
          <Icon name={alert.hit ? 'tag' : 'bell'} size={20} color={alert.hit ? palette.onTertiaryContainer : alert.active ? palette.onPrimaryContainer : palette.onSurfaceVariant} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[type.item, { color: palette.onSurface }]} numberOfLines={1}>
            {alert.query}
          </Text>
          <Text style={[type.hint, { color: alert.hit ? palette.onSurface : palette.onSurfaceVariant }]} numberOfLines={2}>
            Wunschpreis {euro(alert.targetCents)} · {status}
          </Text>
        </View>
        <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          <Icon name="chevron" size={22} color={palette.onSurfaceVariant} />
        </View>
      </Pressable>

      {open ? (
        <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 12 }}>
          {alert.hit ? <PriceRow p={alert.hit} index={0} count={1} /> : best ? <PriceRow p={best} index={0} count={1} /> : null}
          {alert.location ? (
            <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>
              Sucht im Umkreis von {alert.location.label ?? alert.location.listName}
              {alert.matches ? ` · ${alert.matches} passende Preise` : ''}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Field label="Wunschpreis" icon="tag" keyboardType="decimal-pad" value={target} onChangeText={setTarget} onCard />
            </View>
            <Button
              title="Speichern"
              variant="tonal"
              size="s"
              disabled={!Number.isFinite(cents) || cents <= 0 || cents === alert.targetCents}
              loading={busy}
              onPress={() => run(async () => onChanged((await api.updateAlert(alert.id, { targetCents: cents })).alert))}
              style={{ marginBottom: 6 }}
            />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8 }}>
            <Text style={[type.body, { color: palette.onSurface, flex: 1 }]}>{alert.active ? 'Alarm aktiv' : 'Alarm pausiert'}</Text>
            <Switch
              value={alert.active}
              label="Alarm aktiv"
              disabled={busy}
              onChange={(v) => run(async () => onChanged((await api.updateAlert(alert.id, { active: v })).alert))}
            />
          </View>
          <ErrorText>{error}</ErrorText>
          <Button
            title="Alarm löschen"
            icon="trash"
            variant="text"
            onPress={() =>
              run(async () => {
                await api.deleteAlert(alert.id);
                onDeleted();
              })
            }
          />
        </View>
      ) : null}
    </View>
  );
}

export default function AlertsScreen() {
  const palette = usePalette();
  const styles = useStyles();
  const router = useRouter();
  const { api } = useSession();
  const [data, setData] = useState<AlertsResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [allowed, setAllowed] = useState(true);

  const load = useCallback(
    () =>
      api.alerts().then(
        (d) => {
          setData(d);
          setError(null);
          // Was man hier sieht, muss nicht nochmal als Benachrichtigung kommen
          void markAlertsSeen(d.alerts);
          void setBackgroundCheck(d.alerts.some((a) => a.active));
        },
        (e: Error) => setError(e.message),
      ),
    [api],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
      if (notificationsSupported) void notificationsAllowed().then(setAllowed);
    }, [load]),
  );

  useServerEvents((e) => {
    if (e.type === 'alerts.changed' || e.type === 'resync') void load();
  });

  const alerts = data?.alerts ?? [];
  const replace = (a: PriceAlert) => setData((d) => (d ? { ...d, alerts: d.alerts.map((x) => (x.id === a.id ? a : x)) } : d));
  const hasAlerts = alerts.some((a) => a.active);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: 0, paddingBottom: 48 }]} keyboardShouldPersistTaps="handled">
        <View style={{ marginHorizontal: -16 }}>
          <ScreenHeader
            nav="back"
            onNav={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            title="Preisalarm"
            subtitle="Späpp sagt dir Bescheid, sobald ein Produkt in deiner Nähe unter deinen Wunschpreis fällt."
            actions={!adding && data?.lists.length ? <IconButton icon="plus" label="Neuer Preisalarm" onPress={() => setAdding(true)} /> : undefined}
          />
        </View>

        {!data && !error ? (
          <View style={{ paddingVertical: 48, alignItems: 'center' }}>
            <ActivityIndicator color={palette.primary} size="large" />
          </View>
        ) : null}
        <ErrorText>{error}</ErrorText>
        {error ? <Button title="Nochmal versuchen" variant="tonal" onPress={() => void load()} /> : null}

        {notificationsSupported && !allowed && hasAlerts ? (
          <View style={[styles.card, { gap: 10, backgroundColor: palette.secondaryContainer }]}>
            <Text style={[type.label, { color: palette.onSecondaryContainer }]}>Benachrichtigungen sind aus</Text>
            <Text style={[type.body, { color: palette.onSecondaryContainer }]}>
              Ohne sie siehst du Treffer nur hier in der App. Falls nichts passiert, erlaube sie in den Android-Einstellungen für Späpp.
            </Text>
            <Button title="Erlauben" icon="bell" variant="tonal" onPress={() => void ensureNotificationPermission().then(setAllowed)} />
          </View>
        ) : null}

        {data && !data.lists.length ? (
          <View style={[styles.card, { gap: 8 }]}>
            <Text style={styles.h2}>Erst einen Standort setzen</Text>
            <Text style={styles.muted}>Preisalarme suchen im Umkreis einer Einkaufsliste. Leg eine Liste an und gib ihr einen Standort.</Text>
          </View>
        ) : null}

        {data && adding ? (
          <NewAlertForm
            data={data}
            onCancel={() => setAdding(false)}
            onCreated={(a) => {
              setAdding(false);
              setOpenId(a.id);
              setData((d) => (d ? { ...d, alerts: [a, ...d.alerts] } : d));
              void markAlertsSeen([a]);
              if (notificationsSupported) void notificationsAllowed().then(setAllowed);
            }}
          />
        ) : null}

        {data && data.lists.length && !alerts.length && !adding ? (
          <View style={[styles.card, { gap: 12, alignItems: 'flex-start' }]}>
            <Icon name="bell" size={32} color={palette.primary} />
            <Text style={styles.h2}>Noch kein Preisalarm</Text>
            <Text style={styles.muted}>
              Zum Beispiel: Kaffee unter 4,99 €. Späpp prüft regelmäßig alle Märkte im Umkreis von {data.radiusKm} km und meldet sich, wenn es so weit ist.
            </Text>
            <Button title="Preisalarm anlegen" icon="plus" onPress={() => setAdding(true)} />
          </View>
        ) : null}

        {alerts.length ? <Text style={styles.section}>Deine Alarme</Text> : null}
        <View style={{ gap: 3 }}>
          {alerts.map((a, i) => (
            <AlertRow
              key={a.id}
              alert={a}
              index={i}
              count={alerts.length}
              open={openId === a.id}
              onToggle={() => setOpenId(openId === a.id ? null : a.id)}
              onChanged={replace}
              onDeleted={() => setData((d) => (d ? { ...d, alerts: d.alerts.filter((x) => x.id !== a.id) } : d))}
            />
          ))}
        </View>

        {data ? (
          <Text style={[type.hint, { color: palette.onSurfaceVariant, marginTop: 8 }]}>
            Preise sind Richtwerte aus Open Prices, Onlineshops und euren Meldungen und können im Laden abweichen.
            {notificationsSupported ? ' Android prüft im Hintergrund etwa alle 30 Minuten, bei Energiesparmodus seltener.' : ' Benachrichtigungen gibt es in der Handy-App.'}
          </Text>
        ) : null}
      </ScrollView>
    </View>
  );
}
