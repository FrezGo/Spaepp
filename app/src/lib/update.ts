import { useEffect, useRef } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Directory, File, Paths } from 'expo-file-system';
import { getContentUriAsync } from 'expo-file-system/legacy';
import { startActivityAsync } from 'expo-intent-launcher';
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

const FLAG_GRANT_READ_URI_PERMISSION = 0x00000001;
const APK_MIME = 'application/vnd.android.package-archive';

function updatesDir() {
  return new Directory(Paths.cache, 'updates');
}

/**
 * Downloads the APK into the app's cache (no Files app needed) and reports progress 0..1
 * (or null while the size is unknown). Older downloads are removed first.
 */
export async function downloadUpdate(
  update: AvailableUpdate,
  onProgress: (fraction: number | null) => void,
  signal?: AbortSignal,
): Promise<File> {
  const dir = updatesDir();
  if (dir.exists) dir.delete();
  dir.create({ intermediates: true, idempotent: true });
  const target = new File(dir, `spaepp-${update.build}.apk`);
  return File.downloadFileAsync(update.apkUrl, target, {
    idempotent: true,
    signal,
    onProgress: ({ bytesWritten, totalBytes }) => onProgress(totalBytes > 0 ? bytesWritten / totalBytes : null),
  });
}

/**
 * Opens Android's own "Install update?" dialog for a downloaded APK. The first time,
 * Android asks once to allow installing apps from Späpp; after that it is one tap.
 */
export async function installUpdate(apk: File) {
  const contentUri = await getContentUriAsync(apk.uri);
  await startActivityAsync('android.intent.action.VIEW', {
    data: contentUri,
    type: APK_MIME,
    flags: FLAG_GRANT_READ_URI_PERMISSION,
  });
}

/** Removes downloaded APKs (e.g. after the update is installed). */
export function clearDownloadedUpdates() {
  try {
    const dir = updatesDir();
    if (dir.exists) dir.delete();
  } catch {
    // Not important: the cache is cleaned up by Android anyway.
  }
}

export function offerUpdate(update: AvailableUpdate) {
  Alert.alert(
    'Update verfügbar',
    `Eine neue Version von Späpp ist da (Version ${update.build}, du hast ${installedBuild()}).\n\n` +
      'Tippe auf „Aktualisieren“. Späpp lädt die neue Version herunter und öffnet direkt die Installation. ' +
      'Deine Listen bleiben erhalten.',
    [
      { text: 'Später', style: 'cancel' },
      { text: 'Aktualisieren', onPress: () => router.push({ pathname: '/settings/updates', params: { install: '1' } }) },
    ],
  );
}

/** Checks for a newer APK when the app starts and when it comes back to the foreground. */
export function useUpdateCheck() {
  const lastCheck = useRef(0);
  useEffect(() => {
    if (installedBuild() === null) return;
    clearDownloadedUpdates(); // an APK from an earlier update is no longer needed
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
