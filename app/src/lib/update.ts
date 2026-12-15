import { useEffect, useRef } from 'react';
import { Alert, AppState, Linking, Platform } from 'react-native';
import Constants from 'expo-constants';

// The Android APK is built by GitHub Actions and published as a GitHub Release
// with tag "android-<N>" and asset "spaepp-<N>.apk". N is also the app's versionCode,
// so a release with a higher N is a newer app.
const LATEST_RELEASE_URL = 'https://api.github.com/repos/FrezGo/Spaepp/releases/latest';
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

export type AvailableUpdate = { build: number; apkUrl: string; releaseUrl: string };

/** Build number of the installed app, or null in development / on web. */
export function installedBuild(): number | null {
  if (Platform.OS !== 'android') return null;
  const code = Constants.expoConfig?.android?.versionCode;
  return typeof code === 'number' && code > 1 ? code : null;
}

/** Returns the newest release if it is newer than the installed app, otherwise null. */
export async function findUpdate(): Promise<AvailableUpdate | null> {
  const current = installedBuild();
  if (current === null) return null;
  const res = await fetch(LATEST_RELEASE_URL, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`Update-Prüfung fehlgeschlagen (${res.status})`);
  const release = (await res.json()) as {
    tag_name?: string;
    html_url?: string;
    assets?: { name: string; browser_download_url: string }[];
  };
  const build = Number(/^android-(\d+)$/.exec(release.tag_name ?? '')?.[1]);
  if (!Number.isFinite(build) || build <= current) return null;
  const apk = release.assets?.find((a) => a.name.endsWith('.apk'));
  if (!apk) return null;
  return { build, apkUrl: apk.browser_download_url, releaseUrl: release.html_url ?? apk.browser_download_url };
}

export function offerUpdate(update: AvailableUpdate) {
  Alert.alert(
    'Update verfügbar',
    `Eine neue Version von Späpp ist da (Version ${update.build}, du hast ${installedBuild()}).\n\n` +
      'Tippe auf „Herunterladen“. Wenn der Download fertig ist, öffne die Datei und tippe auf „Installieren“. ' +
      'Deine Listen bleiben erhalten.',
    [
      { text: 'Später', style: 'cancel' },
      { text: 'Herunterladen', onPress: () => void Linking.openURL(update.apkUrl) },
    ],
  );
}

/** Manual check, e.g. from a "Nach Updates suchen" button. Always tells the user the result. */
export async function checkForUpdateManually() {
  try {
    const update = await findUpdate();
    if (update) offerUpdate(update);
    else Alert.alert('Alles aktuell', `Du hast die neueste Version (${installedBuild() ?? '–'}).`);
  } catch (e) {
    Alert.alert('Keine Verbindung', (e as Error).message);
  }
}

/** Checks for a newer APK when the app starts and when it comes back to the foreground. */
export function useUpdateCheck() {
  const lastCheck = useRef(0);
  useEffect(() => {
    if (installedBuild() === null) return;
    const check = () => {
      if (Date.now() - lastCheck.current < CHECK_INTERVAL_MS) return;
      lastCheck.current = Date.now();
      findUpdate()
        .then((u) => u && offerUpdate(u))
        .catch(() => {
          // Offline or GitHub unreachable: try again next time.
          lastCheck.current = 0;
        });
    };
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, []);
}
