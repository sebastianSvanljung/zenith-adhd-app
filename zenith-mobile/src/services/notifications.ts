import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import type { Id } from '../types';

const SOUND   = 'notification-sound.wav';
const API_BASE = process.env.EXPO_PUBLIC_API_BASE || 'http://localhost:5000';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function requestNotificationPermissions(): Promise<boolean> {
  const { status } = await Notifications.requestPermissionsAsync();
  return status === 'granted';
}

// Sends the Expo push token to the backend so the server can send
// personalised notifications (streak alerts, weekly summary, etc.)
export async function registerPushToken(clerkJwt: string): Promise<void> {
  try {
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) return;

    const tokenData = await Notifications.getExpoPushTokenAsync({ projectId });
    const timezone  = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

    await fetch(`${API_BASE}/api/push/register-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${clerkJwt}`,
      },
      body: JSON.stringify({ token: tokenData.data, timezone }),
    });
  } catch {
    // Silently ignore — simulators and permission-denied cases both land here
  }
}

// Named after the task, so it can still be found after the app has been restarted.
const SESSION_PREFIX = 'session-complete-';

export async function scheduleSessionCompleteNotification(taskId: Id, deadline: string | number | Date): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: `${SESSION_PREFIX}${taskId}`,
      content: {
        title: 'Session complete',
        body: 'Your reward is waiting. Collect it within 30 minutes.',
        sound: SOUND,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(deadline),
      },
    });
  } catch {
    // Best-effort -- a scheduling failure shouldn't block starting the session
  }
}

export async function cancelSessionCompleteNotification(taskId: Id): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(`${SESSION_PREFIX}${taskId}`);
  } catch {
    // Already fired or already cancelled -- fine either way
  }
}

export async function scheduleNotifications(): Promise<void> {
  // Clear old reminders so they don't stack up, but never a running session's notification.
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled
    .filter(({ identifier }) => !identifier.startsWith(SESSION_PREFIX))
    .map(({ identifier }) => Notifications.cancelScheduledNotificationAsync(identifier)));

  // 9 AM — daily challenge prompt
  await Notifications.scheduleNotificationAsync({
    content: {
      title: "Today's challenge",
      body: 'A new challenge is up. Finish it before midnight for bonus credits.',
      sound: SOUND,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour: 9,
      minute: 0,
    },
  });

}
