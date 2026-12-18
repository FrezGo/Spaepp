import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { File } from 'expo-file-system';
import {
  RELEASES_URL,
  downloadUpdate,
  findUpdate,
  installUpdate,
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
  | { kind: 'downloading'; update: AvailableUpdate; progress: number | null }
  | { kind: 'ready'; update: AvailableUpdate; apk: File }
  | { kind: 'error'; message: string };

function formatDownload(fraction: number | null) {
  return fraction === null ? 'Lade herunter …' : `Lade herunter … ${Math.round(fraction * 100)} %`;
}

function formatTime(d: Date) {
  const sameDay = d.toDateString() === new Date().toDateString();
  const time = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return sameDay ? `heute um ${time} Uhr` : `${d.toLocaleDateString('de-DE')} um ${time} Uhr`;
}

export default function Updates() {
  const palette = usePalette();
  const styles = useStyles();
  const router = useRouter();
  const params = useLocalSearchParams<{ install?: string }>();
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

  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const openInstaller = useCallback(async (update: AvailableUpdate, apk: File) => {
    setStatus({ kind: 'ready', update, apk });
    try {
      await installUpdate(apk);
    } catch (e) {
      setStatus({ kind: 'error', message: `Die Installation konnte nicht geöffnet werden. ${(e as Error).message}` });
    }
  }, []);

  const install = useCallback(
    async (update: AvailableUpdate) => {
      abort.current?.abort();
      const controller = new AbortController();
      abort.current = controller;
      setStatus({ kind: 'downloading', update, progress: null });
      let apk: File;
      try {
        apk = await downloadUpdate(
          update,
          (p) => setStatus((s) => (s.kind === 'downloading' ? { ...s, progress: p } : s)),
          controller.signal,
        );
      } catch (e) {
        if (controller.signal.aborted) return;
        setStatus({ kind: 'error', message: `Download fehlgeschlagen. ${(e as Error).message}` });
        return;
      }
      await openInstaller(update, apk);
    },
    [openInstaller],
  );

  const check = useCallback(async () => {
    setProgress(0.1);
    setStatus({ kind: 'checking' });
    try {
      const update = await findUpdate();
      setStatus(update ? { kind: 'available', update } : { kind: 'current' });
      setLastCheck(await getLastCheck());
      return update;
    } catch (e) {
      setStatus({ kind: 'error', message: `Keine Verbindung zu GitHub. ${(e as Error).message}` });
      return null;
    }
  }, []);

  // Coming from the "Update verfügbar" popup: download and install straight away.
  const started = useRef(false);
  useEffect(() => {
    if (params.install !== '1' || started.current || build === null) return;
    started.current = true;
    void check().then((u) => u && install(u));
  }, [params.install, build, check, install]);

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
                Tippe auf „Jetzt aktualisieren“. Späpp lädt die neue Version herunter und öffnet danach direkt die Installation. Deine
                Listen bleiben erhalten.
              </Text>
              <Button title="Jetzt aktualisieren" icon="download" size="l" onPress={() => void install(status.update)} />
            </View>
          ) : null}
          {status.kind === 'downloading' ? (
            <View style={{ gap: 12 }}>
              <Text style={styles.h2}>Version {status.update.build} wird geladen</Text>
              <WavyProgress value={status.progress ?? 0.05} width={260} />
              <Text style={styles.muted}>{formatDownload(status.progress)}</Text>
              <Button
                title="Abbrechen"
                variant="tonal"
                size="l"
                onPress={() => {
                  abort.current?.abort();
                  setStatus({ kind: 'available', update: status.update });
                }}
              />
            </View>
          ) : null}
          {status.kind === 'ready' ? (
            <View style={{ gap: 12 }}>
              <Text style={styles.h2}>Bereit zum Installieren</Text>
              <Text style={styles.muted}>
                Tippe im Android-Fenster auf „Installieren“ bzw. „Aktualisieren“. Beim allerersten Mal fragt Android, ob Späpp Apps installieren
                darf: dort „Zulassen“ einschalten und zurückgehen.
              </Text>
              <Button title="Installation öffnen" icon="download" size="l" onPress={() => void openInstaller(status.update, status.apk)} />
            </View>
          ) : null}
          {status.kind === 'error' ? <ErrorText>{status.message}</ErrorText> : null}

          {status.kind !== 'available' && status.kind !== 'downloading' && status.kind !== 'ready' ? (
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
