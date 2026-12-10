import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { money, parseDate } from './format';
import type { Bill } from './types';

const KEY = 'bill-reminders'; // { [billId]: notificationId }

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

async function ensurePermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('bills', {
      name: 'Bill reminders',
      importance: AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

async function loadMap(): Promise<Record<string, string>> {
  try {
    return JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}');
  } catch {
    return {};
  }
}

/**
 * Schedules a local reminder at 9 AM one day before each active bill is due
 * (or today at 9 AM / soon after if that has passed). Replaces old reminders.
 */
export async function syncBillReminders(bills: Bill[], currency: string): Promise<void> {
  try {
    if (!(await ensurePermission())) return;
    const map = await loadMap();
    for (const id of Object.values(map)) {
      await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
    }
    const next: Record<string, string> = {};
    const now = Date.now();
    for (const bill of bills) {
      if (!bill.active) continue;
      const due = parseDate(bill.next_due_date);
      const remind = new Date(due.getFullYear(), due.getMonth(), due.getDate() - 1, 9, 0, 0);
      if (remind.getTime() < now) {
        // Already inside the reminder window: nudge on the due date morning, if still ahead.
        const dueMorning = new Date(due.getFullYear(), due.getMonth(), due.getDate(), 9, 0, 0);
        if (dueMorning.getTime() < now) continue;
        remind.setTime(dueMorning.getTime());
      }
      next[bill.id] = await Notifications.scheduleNotificationAsync({
        content: {
          title: `${bill.name} is due soon`,
          body: `${money(bill.amount, currency)} due on ${bill.next_due_date}. Open FamilyMan to mark it paid.`,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: remind,
          channelId: Platform.OS === 'android' ? 'bills' : undefined,
        },
      });
    }
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  } catch (e) {
    console.warn('Could not schedule bill reminders', e);
  }
}
