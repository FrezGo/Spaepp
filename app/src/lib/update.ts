import { useEffect, useRef } from 'react';
import { Alert, AppState, Linking, Platform } from 'react-native';
import Constants from 'expo-constants';
import { getItem, setItem } from './storage';

// The Android APK is built by GitHub Actions and published as a GitHub Release
// with tag "android-<N>" and asset "spaepp-<N>.apk". N is also the app's versionCode,
// so a release with a higher N is a newer app.
const LATEST_RELEASE_URL = 'https://api.github.com/repos/FrezGo/Spaepp/releases/latest';
export const RELEASES_URL = 'https://github.com/FrezGo/Spaepp/releases';
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
const AUTO_CHECK_KEY = 'spaepp.autoUpdateCheck';
const LAST_CHECK_KEY = 'spaepp.lastUpdateCheck';

/** Whether the app looks for updates by itself (on start and when it comes back). Default on. */
export async function getAutoCheck(): Promise<boolean> {
  return (await getItem(AUTO_CHECK_KEY).catch(() => null)) !== 'off';
}

export async function setAutoCheck(on: boolean) {
  await setItem(AUTO_CHECK_KEY, on ? null : 'off');
}

/** When the app last reached GitHub successfully, or null. */
export async function getLastCheck(): Promise<Date | null> {
  const raw = await getItem(LAST_CHECK_KEY).catch(() => null);
  return raw ? new Date(Number(raw)) : null;
}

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
  void setItem(LAST_CHECK_KEY, String(Date.now())).catch(() => undefined);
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

/** Checks for a newer APK when the app starts and when it comes back to the foreground. */
export function useUpdateCheck() {
  const lastCheck = useRef(0);
  useEffect(() => {
    if (installedBuild() === null) return;
    const check = async () => {
      if (Date.now() - lastCheck.current < CHECK_INTERVAL_MS) return;
      if (!(await getAutoCheck())) return; // switched off in Einstellungen › App-Updates
      lastCheck.current = Date.now();
      findUpdate()
        .then((u) => u && offerUpdate(u))
        .catch(() => {
          // Offline or GitHub unreachable: try again next time.
          lastCheck.current = 0;
        });
    };
    void check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    return () => sub.remove();
  }, []);
}
