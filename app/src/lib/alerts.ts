// Preisalarm: Benachrichtigungen auf dem Handy, ohne Push-Dienst.
//
// Der Server weiß, welcher Alarm gerade einen Treffer hat (GET /api/alerts, Feld hit.key).
// Die App fragt das ab und zeigt für jeden neuen Treffer genau einmal eine lokale Benachrichtigung:
//  - im Hintergrund etwa alle 30 Minuten (Android entscheidet selbst, wann genau; expo-background-task)
//  - sofort, wenn die App offen ist und der Server über den WebSocket „alerts.changed“ meldet
//  - beim Öffnen der App
// Welche Treffer schon gemeldet wurden, merkt sich jedes Gerät selbst (kurze Hashes im SecureStore).
//
// Dieses Modul muss beim Start geladen werden (import in app/_layout.tsx), weil die
// Hintergrund-Aufgabe im globalen Bereich definiert sein muss.

import { Platform } from 'react-native';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { createApi } from './api';
import { getItem, setItem } from './storage';
import type { PriceAlert } from './types';

export const ALERT_TASK = 'spaepp-preisalarm';
const CHANNEL = 'preisalarm';
const SEEN_KEY = 'alertsSeen';
const MAX_SEEN = 120;

export const notificationsSupported = Platform.OS === 'android' || Platform.OS === 'ios';

const euro = (cents: number) => (cents / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });

/** Kurzer Hash, damit die Liste gesehener Treffer klein bleibt (SecureStore mag keine großen Werte). */
function shortHash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

async function loadSeen(): Promise<string[]> {
  try {
    const raw = await getItem(SEEN_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

if (notificationsSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });

  TaskManager.defineTask(ALERT_TASK, async () => {
    try {
      const [url, token] = await Promise.all([getItem('serverUrl'), getItem('token')]);
      if (!url || !token) return BackgroundTask.BackgroundTaskResult.Success;
      await checkAlertsAndNotify(createApi(url, token));
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Preisalarm',
    description: 'Wenn ein Produkt unter deinen Wunschpreis fällt',
    importance: AndroidImportance.HIGH,
  });
}

/** Fragt nach der Erlaubnis für Benachrichtigungen (Android 13+, iOS). true = erlaubt. */
export async function ensureNotificationPermission(): Promise<boolean> {
  if (!notificationsSupported) return false;
  await ensureChannel();
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

export async function notificationsAllowed(): Promise<boolean> {
  if (!notificationsSupported) return false;
  return (await Notifications.getPermissionsAsync()).granted;
}

function message(alert: PriceAlert) {
  const hit = alert.hit!;
  const where = hit.store.allBranches ? `${hit.chainName ?? hit.store.name}` : hit.store.name;
  return {
    title: `${alert.query} für ${euro(hit.priceCents)}`,
    body: `${hit.productName}${hit.quantity ? ` (${hit.quantity})` : ''} bei ${where}${hit.isOffer ? ', im Angebot' : ''}. Dein Wunschpreis: ${euro(alert.targetCents)}`,
  };
}

/**
 * Holt die Alarme und meldet jeden neuen Treffer einmal.
 * Gibt die Alarme zurück, damit ein offener Bildschirm sie gleich anzeigen kann.
 */
export async function checkAlertsAndNotify(api: ReturnType<typeof createApi>): Promise<PriceAlert[]> {
  const { alerts } = await api.alerts();
  if (!notificationsSupported) return alerts;
  const seen = await loadSeen();
  const fresh = alerts.filter((a) => a.active && a.hit && !seen.includes(shortHash(a.hit.key)));
  if (!fresh.length) return alerts;
  if (await notificationsAllowed()) {
    await ensureChannel();
    for (const a of fresh) {
      await Notifications.scheduleNotificationAsync({
        content: { ...message(a), data: { url: '/alerts', alertId: a.id } },
        trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
      });
    }
  }
  const next = [...fresh.map((a) => shortHash(a.hit!.key)), ...seen].slice(0, MAX_SEEN);
  await setItem(SEEN_KEY, JSON.stringify(next));
  return alerts;
}

/**
 * Treffer, die gerade auf dem Bildschirm zu sehen sind, als gesehen merken,
 * damit nicht kurz danach noch eine Benachrichtigung dafür kommt.
 */
export async function markAlertsSeen(alerts: PriceAlert[]) {
  if (!notificationsSupported) return;
  const seen = await loadSeen();
  const add = alerts.filter((a) => a.hit && !seen.includes(shortHash(a.hit.key))).map((a) => shortHash(a.hit!.key));
  if (add.length) await setItem(SEEN_KEY, JSON.stringify([...add, ...seen].slice(0, MAX_SEEN)));
}

/** Hintergrund-Prüfung ein- oder ausschalten (an, sobald es mindestens einen aktiven Alarm gibt). */
export async function setBackgroundCheck(on: boolean) {
  if (!notificationsSupported) return;
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(ALERT_TASK);
    if (on && !registered) {
      if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available) return;
      await BackgroundTask.registerTaskAsync(ALERT_TASK, { minimumInterval: 30 });
    } else if (!on && registered) {
      await BackgroundTask.unregisterTaskAsync(ALERT_TASK);
    }
  } catch {
    // z. B. im Browser oder in Expo Go: dann eben nur bei offener App
  }
}
