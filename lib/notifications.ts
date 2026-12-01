import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { DAY_MS } from './foodInfo';
import type { FridgeItem } from './FridgeContext';
import type { Prefs } from './prefs';

const CHANNEL = 'expiry';
const MAX_SCHEDULED = 50;

export type Reminder = {
  at: number;
  when: string;
  names: string[];
  title: string;
  body: string;
};

export type StreakInfo = { days: number; cookedToday: boolean };

export function setupNotifications() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Pengingat Saji AI',
      importance: Notifications.AndroidImportance.DEFAULT,
    }).catch(() => {});
  }
}

export async function ensureNotificationPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

export async function sendTestNotification() {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Olah sebelum basi',
      body: 'Telur akan kedaluwarsa besok. Yuk segera dimasak!',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 5,
      channelId: CHANNEL,
    },
  });
}

const startOfDay = (ts: number) => {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const whenText = (days: number) =>
  days <= 0 ? 'hari ini' : days === 1 ? 'besok' : `dalam ${days} hari`;

// The expiry reminders that should exist for this fridge and these settings
export function planReminders(fridge: FridgeItem[], prefs: Prefs): Reminder[] {
  if (!prefs.notify) return [];

  const now = Date.now();
  const groups = new Map<string, { at: number; when: string; names: string[] }>();

  for (const item of fridge) {
    if (item.expiresAt <= now) continue;

    // Ideal reminder time: chosen hour, N days before the expiry date
    const ideal = new Date(item.expiresAt);
    ideal.setHours(prefs.notifyHour, 0, 0, 0);
    ideal.setDate(ideal.getDate() - prefs.notifyDaysBefore);
    let at = ideal.getTime();

    // Already passed: remind at the next occurrence of the chosen hour, if still before expiry
    if (at <= now) {
      const next = new Date(now);
      next.setHours(prefs.notifyHour, 0, 0, 0);
      if (next.getTime() <= now) next.setDate(next.getDate() + 1);
      at = next.getTime();
      if (at >= item.expiresAt) continue;
    }

    const days = Math.round((startOfDay(item.expiresAt) - startOfDay(at)) / DAY_MS);
    const when = whenText(days);
    const key = `${at}-${when}`;
    const name = capitalize(item.name);

    const group = groups.get(key);
    if (group) group.names.push(name);
    else groups.set(key, { at, when, names: [name] });
  }

  return Array.from(groups.values())
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_SCHEDULED)
    .map((g) => {
      const list =
        g.names.length <= 3
          ? g.names.join(', ')
          : `${g.names.slice(0, 3).join(', ')} dan ${g.names.length - 3} lainnya`;
      return {
        at: g.at,
        when: g.when,
        names: g.names,
        title: 'Olah sebelum basi',
        body: `${list} akan kedaluwarsa ${g.when}. Yuk segera dimasak!`,
      };
    });
}

// One reminder to keep the cooking streak alive
export function planStreakReminder(streak: StreakInfo, prefs: Prefs): Reminder | null {
  if (!prefs.notifyStreak || streak.days <= 0) return null;

  const now = Date.now();
  const at = new Date();
  at.setHours(prefs.streakHour, 0, 0, 0);

  if (streak.cookedToday) {
    // Already cooked today: remind tomorrow to extend the streak
    at.setDate(at.getDate() + 1);
  } else if (at.getTime() <= now) {
    // Too late for today's reminder
    return null;
  }

  return {
    at: at.getTime(),
    when: 'streak',
    names: [],
    title: 'Jaga streak masakmu',
    body: streak.cookedToday
      ? `Streak ${streak.days} hari! Masak lagi hari ini supaya jadi ${streak.days + 1}.`
      : `Streak ${streak.days} hari hampir putus. Masak hari ini untuk menjaganya!`,
  };
}

async function run(fridge: FridgeItem[], prefs: Prefs, streak: StreakInfo) {
  await Notifications.cancelAllScheduledNotificationsAsync();

  const reminders = planReminders(fridge, prefs);
  const streakReminder = planStreakReminder(streak, prefs);
  if (streakReminder) reminders.push(streakReminder);
  if (reminders.length === 0) return;

  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return;

  for (const r of reminders) {
    await Notifications.scheduleNotificationAsync({
      content: { title: r.title, body: r.body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(r.at),
        channelId: CHANNEL,
      },
    });
  }
}

// Runs one reschedule at a time so quick changes don't create duplicates
let queue: Promise<void> = Promise.resolve();

export function scheduleExpiryReminders(fridge: FridgeItem[], prefs: Prefs, streak: StreakInfo) {
  queue = queue.then(() => run(fridge, prefs, streak)).catch(() => {});
  return queue;
}