import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { checkAlertsAndNotify, notificationsSupported, setBackgroundCheck } from './alerts';
import { useServerEvents, useSession } from './session';

/**
 * Preisalarm im Vordergrund: beim Start und beim Zurückkehren in die App prüfen,
 * sofort prüfen, wenn der Server einen neuen Treffer meldet, und beim Tippen auf eine
 * Benachrichtigung die Preisalarm-Seite öffnen.
 */
export function useAlertNotifications() {
  const { api, user } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (!user) return;
    const check = () =>
      checkAlertsAndNotify(api).then(
        (alerts) => setBackgroundCheck(alerts.some((a) => a.active)),
        () => {},
      );
    void check();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    return () => sub.remove();
  }, [api, user]);

  useServerEvents((e) => {
    if (e.type === 'alerts.changed' && user) void checkAlertsAndNotify(api).catch(() => {});
  });

  // Tippen auf eine Preisalarm-Benachrichtigung öffnet die Preisalarm-Seite (auch wenn die App dadurch erst startet)
  useEffect(() => {
    if (!user || !notificationsSupported) return;
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
      if (response.notification.request.content.data?.url !== '/alerts') return;
      router.push('/alerts');
      Notifications.clearLastNotificationResponse();
    };
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [user, router]);
}
