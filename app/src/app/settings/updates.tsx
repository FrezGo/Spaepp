import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  RELEASES_URL,
  findUpdate,
  getAutoCheck,
  getLastCheck,
  installedBuild,
  setAutoCheck,
  type AvailableUpdate,
} from '@/lib/update';
import { Button, ErrorText, Icon, ScreenHeader, SettingsRow, Switch, WavyProgress, type, usePalette, useStyles } from '@/lib/ui';

type Status =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'current' }
  | { kind: 'available'; update: AvailableUpdate }
  | { kind: 'error'; message: string };

function formatTime(d: Date) {
  const sameDay = d.toDateString() === new Date().toDateString();
  const time = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return sameDay ? `heute um ${time} Uhr` : `${d.toLocaleDateString('de-DE')} um ${time} Uhr`;
}

export default function Updates() {
  const palette = usePalette();
  const styles = useStyles();
  const router = useRouter();
  const build = installedBuild();
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [auto, setAuto] = useState(true);
  const [lastCheck, setLastCheck] = useState<Date | null>(null);
  // Drives the wavy progress while checking.
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    void getAutoCheck().then(setAuto);
    void getLastCheck().then(setLastCheck);
  }, []);

  useEffect(() => {
    if (status.kind !== 'checking') return;
    const t = setInterval(() => setProgress((p) => Math.min(0.9, p + 0.08)), 120);
    return () => clearInterval(t);
  }, [status.kind]);

  const check = useCallback(async () => {
    setProgress(0.1);
    setStatus({ kind: 'checking' });
    try {
      const update = await findUpdate();
      setStatus(update ? { kind: 'available', update } : { kind: 'current' });
      setLastCheck(await getLastCheck());
    } catch (e) {
      setStatus({ kind: 'error', message: `Keine Verbindung zu GitHub. ${(e as Error).message}` });
    }
  }, []);

  function toggleAuto(on: boolean) {
    setAuto(on);
    void setAutoCheck(on);
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={[styles.content, { paddingTop: 0, paddingBottom: 40, gap: 0 }]}>
      <View style={{ marginHorizontal: -16, marginBottom: 8 }}>
        <ScreenHeader nav="back" onNav={() => router.back()} title="App-Updates" />
      </View>

      {build === null ? (
        <View style={styles.card}>
          <Icon name="info" color={palette.onSurfaceVariant} />
          <Text style={styles.h2}>Updates gibt es in der Android-App</Text>
          <Text style={styles.muted}>
            Im Browser hast du immer automatisch die neueste Version. Die Android-App kann hier nach einer neuen Version suchen und sie
            herunterladen.
          </Text>
        </View>
      ) : (
        <View style={[styles.card, { gap: 16 }]}>
          <View style={{ gap: 2 }}>
            <Text style={[type.hint, { color: palette.onSurfaceVariant }]}>Installierte Version</Text>
            <Text style={styles.title}>Version {build}</Text>
            <Text style={styles.muted}>{lastCheck ? `Zuletzt gesucht ${formatTime(lastCheck)}` : 'Noch nicht gesucht'}</Text>
          </View>

          {status.kind === 'checking' ? (
            <View style={{ gap: 8 }}>
              <WavyProgress value={progress} width={260} />
              <Text style={styles.muted}>Suche nach neuer Version …</Text>
            </View>
          ) : null}
          {status.kind === 'current' ? (
            <View style={[styles.row, { gap: 10 }]}>
              <Icon name="check" color={palette.primary} strokeWidth={2.6} />
              <Text style={[styles.h2, { flex: 1 }]}>Du hast die neueste Version.</Text>
            </View>
          ) : null}
          {status.kind === 'available' ? (
            <View style={{ gap: 12 }}>
              <Text style={styles.h2}>Version {status.update.build} ist da</Text>
              <Text style={styles.muted}>
                Tippe auf „Herunterladen“. Wenn der Download fertig ist, öffne die Datei und tippe auf „Installieren“. Deine Listen bleiben
                erhalten.
              </Text>
              <Button title="Herunterladen" icon="download" size="l" onPress={() => void Linking.openURL(status.update.apkUrl)} />
            </View>
          ) : null}
          {status.kind === 'error' ? <ErrorText>{status.message}</ErrorText> : null}

          {status.kind !== 'available' ? (
            <Button
              title="Nach Updates suchen"
              icon="refresh"
              variant={status.kind === 'idle' || status.kind === 'error' ? 'primary' : 'tonal'}
              size="l"
              loading={status.kind === 'checking'}
              onPress={check}
            />
          ) : null}
        </View>
      )}

      {build !== null ? (
        <>
          <Text style={styles.section}>Automatisch</Text>
          <SettingsRow
            icon="refresh"
            title="Selbst nach Updates suchen"
            hint="Beim Öffnen der App, höchstens alle 6 Stunden"
            index={0}
            count={2}
            onPress={() => toggleAuto(!auto)}
            trailing={<Switch label="Selbst nach Updates suchen" value={auto} onChange={toggleAuto} />}
          />
          <SettingsRow icon="list" title="Alle Versionen" hint="Auf GitHub ansehen" index={1} count={2} onPress={() => void Linking.openURL(RELEASES_URL)} />
        </>
      ) : null}
    </ScrollView>
  );
}
