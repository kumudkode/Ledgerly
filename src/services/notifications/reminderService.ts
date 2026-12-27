import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export async function scheduleDailyReminder(
  enabled: boolean,
  hour = 20,
  minute = 30,
): Promise<{ ok: boolean; message?: string }> {
  if (Platform.OS === 'web') {
    return { ok: false, message: 'Daily notifications are available on Android and iOS.' };
  }

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!enabled) return { ok: true };

    const { status: existing } = await Notifications.getPermissionsAsync();
    let finalStatus = existing;
    if (existing !== 'granted') {
      const req = await Notifications.requestPermissionsAsync();
      finalStatus = req.status;
    }

    if (finalStatus !== 'granted') {
      return {
        ok: false,
        message: 'Notification permission was not granted. Enable it in device settings.',
      };
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Daily Ledgerly check-in',
        body: 'Take 20 seconds to review today’s spending — or mark a no-spend day.',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
      },
    });

    return { ok: true };
  } catch {
    return { ok: false, message: 'Could not schedule reminder on this device.' };
  }
}
