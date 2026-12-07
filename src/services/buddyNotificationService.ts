import { LocalNotifications } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';
import type { Goal, BuddyNotificationSettings, BuddyNotificationType, DevicePushToken } from '../types/index.ts';
import { getCurrentUserId, getCurrentUserName, getActivePair } from './pairingService.ts';
import { broadcastBuddyUpdate } from './buddySyncService.ts';

const STORAGE_KEY_NOTIF_SETTINGS = 'klas_buddy_notification_settings';
const STORAGE_KEY_SENT_NOTIFS_LOG = 'klas_sent_buddy_notifs_log';
const STORAGE_KEY_DEVICE_PUSH_TOKEN = 'klas_device_push_token';
const GOAL_NOTIFICATION_CHANNEL = 'edutrack_goal_reminders';
const BUDDY_NOTIFICATION_CHANNEL = 'edutrack_buddy_nudges';

export const DEFAULT_NOTIFICATION_SETTINGS: BuddyNotificationSettings = {
  personalRemindersEnabled: true,
  buddyPushEnabled: true,
  notifyGoalFinished: true,
  notifyStreakWaiting: true,
  notifyStreakAtRisk: true,
  notifyManualNudge: true,
  quietHoursEnabled: true,
  quietHoursStart: '22:00', // 10 PM
  quietHoursEnd: '07:00',   // 7 AM
  maxDailyNotifications: 3,
  mutedUntilDate: null,
};

export interface SentNotificationRecord {
  id: string;
  recipientId: string;
  senderId: string;
  pairId: string;
  type: BuddyNotificationType;
  title: string;
  body: string;
  timestamp: number;
  dateStr: string; // YYYY-MM-DD
}

/**
 * Load or initialize notification settings
 */
export function getBuddyNotificationSettings(): BuddyNotificationSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_NOTIF_SETTINGS);
    if (raw) {
      return { ...DEFAULT_NOTIFICATION_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {}
  return { ...DEFAULT_NOTIFICATION_SETTINGS };
}

/**
 * Save notification settings
 */
export function saveBuddyNotificationSettings(settings: BuddyNotificationSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY_NOTIF_SETTINGS, JSON.stringify(settings));
  } catch {}
}

/**
 * Initialize native notification channels on device
 */
export async function initializeBuddyNotificationChannels(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    await LocalNotifications.createChannel({
      id: GOAL_NOTIFICATION_CHANNEL,
      name: 'Daily Goal Reminders',
      description: 'Scheduled reminders for personal and shared study goals',
      importance: 4,
      visibility: 1,
      vibration: true,
    });

    await LocalNotifications.createChannel({
      id: BUDDY_NOTIFICATION_CHANNEL,
      name: 'Study Buddy Nudges & Streaks',
      description: 'Accountability nudges and streak warnings from your study buddy',
      importance: 4,
      visibility: 1,
      vibration: true,
    });

    const status = await LocalNotifications.checkPermissions();
    if (status.display !== 'granted') {
      await LocalNotifications.requestPermissions();
    }
  } catch (err) {
    console.warn('[buddyNotificationService] Failed to init channels:', err);
  }
}

/**
 * Register and store device push token (for FCM/APNS)
 */
export async function registerDevicePushToken(tokenValue?: string): Promise<DevicePushToken> {
  const currentUid = getCurrentUserId();
  const platform = Capacitor.isNativePlatform()
    ? (Capacitor.getPlatform() === 'ios' ? 'ios' : 'android')
    : 'web';

  const token = tokenValue || `mock_fcm_token_${Math.random().toString(36).slice(2, 12)}`;
  const record: DevicePushToken = {
    user_id: currentUid,
    token,
    platform,
    updated_at: new Date().toISOString(),
  };

  localStorage.setItem(STORAGE_KEY_DEVICE_PUSH_TOKEN, JSON.stringify(record));
  return record;
}

/**
 * Helper to convert a string YYYY-MM-DD
 */
function getTodayString(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * 1. PERSONAL REMINDERS: SCHEDULE OFFLINE LOCAL NOTIFICATION
 * ─────────────────────────────────────────────────────────────────────────────
 * Schedules a daily recurring local notification at the goal's reminder time.
 * Persists offline and survives device reboot via Capacitor AlarmManager.
 */
export async function scheduleGoalReminder(goal: Goal): Promise<void> {
  if (!goal.reminder_time) return;

  const settings = getBuddyNotificationSettings();
  if (!settings.personalRemindersEnabled) return;

  const [hours, minutes] = goal.reminder_time.split(':').map(Number);
  if (isNaN(hours) || isNaN(minutes)) return;

  const notificationId = Math.abs(hashCode(goal.id)) % 2147483647;

  if (Capacitor.isNativePlatform()) {
    try {
      // Cancel previous notification for this goal
      await LocalNotifications.cancel({ notifications: [{ id: notificationId }] });

      // Calculate next trigger time
      const triggerDate = new Date();
      triggerDate.setHours(hours, minutes, 0, 0);
      if (triggerDate.getTime() <= Date.now()) {
        triggerDate.setDate(triggerDate.getDate() + 1);
      }

      await LocalNotifications.schedule({
        notifications: [
          {
            id: notificationId,
            title: `Goal Reminder: ${goal.title}`,
            body: goal.target_minutes
              ? `Time for your ${goal.target_minutes} min study target!`
              : 'Keep your streak going by checking off your daily target.',
            channelId: GOAL_NOTIFICATION_CHANNEL,
            schedule: {
              at: triggerDate,
              repeats: goal.frequency === 'daily',
              every: goal.frequency === 'daily' ? 'day' : 'week',
              allowWhileIdle: true, // Wake from doze mode / offline
            },
            extra: {
              type: 'goal_reminder',
              goalId: goal.id,
              targetTab: 'study-buddy',
            },
          },
        ],
      });
    } catch (err) {
      console.warn('[buddyNotificationService] Failed to schedule native reminder:', err);
    }
  }
}

export async function cancelGoalReminder(goalId: string): Promise<void> {
  const notificationId = Math.abs(hashCode(goalId)) % 2147483647;
  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.cancel({ notifications: [{ id: notificationId }] });
    } catch {}
  }
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * ANTI-SPAM & QUIET HOURS VALIDATION (PURE FUNCTIONS)
 * ─────────────────────────────────────────────────────────────────────────────
 */

export function isQuietHoursActive(
  now: Date,
  startStr: string = '22:00',
  endStr: string = '07:00'
): boolean {
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const [sH, sM] = startStr.split(':').map(Number);
  const [eH, eM] = endStr.split(':').map(Number);
  const startMinutes = sH * 60 + sM;
  const endMinutes = eH * 60 + eM;

  if (startMinutes > endMinutes) {
    // Crosses midnight: e.g. 22:00 (1320) to 07:00 (420)
    return currentMinutes >= startMinutes || currentMinutes < endMinutes;
  }
  return currentMinutes >= startMinutes && currentMinutes < endMinutes;
}

export function isRecipientMutedToday(settings: BuddyNotificationSettings, todayStr: string = getTodayString()): boolean {
  return settings.mutedUntilDate === todayStr;
}

export function isNotificationTypeEnabled(type: BuddyNotificationType, settings: BuddyNotificationSettings): boolean {
  if (!settings.buddyPushEnabled) return false;
  switch (type) {
    case 'goal_finished':
      return settings.notifyGoalFinished;
    case 'streak_waiting':
      return settings.notifyStreakWaiting;
    case 'streak_at_risk':
      return settings.notifyStreakAtRisk;
    case 'manual_nudge':
      return settings.notifyManualNudge;
    default:
      return true;
  }
}

/**
 * Get notification history for today
 */
export function getSentNotificationsLog(): SentNotificationRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SENT_NOTIFS_LOG);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveSentNotificationsLog(logs: SentNotificationRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_SENT_NOTIFS_LOG, JSON.stringify(logs));
  } catch {}
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * BUDDY PUSH / IN-APP DISPATCH ENGINE
 * ─────────────────────────────────────────────────────────────────────────────
 */

export interface SendBuddyPushResult {
  sent: boolean;
  reason?: string;
  record?: SentNotificationRecord;
}

export async function sendBuddyPushNotification(
  type: BuddyNotificationType,
  recipientId: string,
  pairId: string,
  customTitle?: string,
  customBody?: string,
  options?: {
    forcedDate?: Date;
    recipientSettings?: BuddyNotificationSettings;
  }
): Promise<SendBuddyPushResult> {
  const now = options?.forcedDate || new Date();
  const todayStr = getTodayString(now);
  const senderId = getCurrentUserId();
  const senderName = getCurrentUserName();
  const settings = options?.recipientSettings || getBuddyNotificationSettings();

  // 1. Check if recipient has muted for today
  if (isRecipientMutedToday(settings, todayStr)) {
    return { sent: false, reason: 'Recipient has muted notifications for today' };
  }

  // 2. Check if specific notification type is enabled
  if (!isNotificationTypeEnabled(type, settings)) {
    return { sent: false, reason: `Notification type "${type}" is disabled by recipient` };
  }

  // 3. Check quiet hours (default: 10 PM to 7 AM)
  if (settings.quietHoursEnabled && isQuietHoursActive(now, settings.quietHoursStart, settings.quietHoursEnd)) {
    return { sent: false, reason: 'Quiet hours active' };
  }

  const allLogs = getSentNotificationsLog();
  const todayRecipientLogs = allLogs.filter(
    (l) => l.recipientId === recipientId && l.dateStr === todayStr
  );

  // 4. Anti-spam: Manual Nudge limited to 1 per buddy per day
  if (type === 'manual_nudge') {
    const todayNudges = todayRecipientLogs.filter(
      (l) => l.senderId === senderId && l.pairId === pairId && l.type === 'manual_nudge'
    );
    if (todayNudges.length >= 1) {
      return { sent: false, reason: 'Already nudged buddy today (limit 1/day)' };
    }
  }

  // 5. Anti-spam: Max 3 buddy notifications per day per user
  if (todayRecipientLogs.length >= settings.maxDailyNotifications) {
    return { sent: false, reason: `Daily cap reached (max ${settings.maxDailyNotifications}/day)` };
  }

  // Generate standardized title & body
  let title = customTitle || '';
  let body = customBody || '';

  switch (type) {
    case 'goal_finished':
      title = customTitle || `${senderName} finished a goal!`;
      body = customBody || `${senderName} just completed a shared study target. Keep up the pace!`;
      break;
    case 'streak_waiting':
      title = customTitle || `${senderName} is waiting for you!`;
      body = customBody || `${senderName} is waiting for you to keep the shared streak alive today.`;
      break;
    case 'streak_at_risk':
      title = customTitle || `Shared Streak At Risk!`;
      body = customBody || `Your shared streak with ${senderName} will reset tonight unless both goals are done!`;
      break;
    case 'manual_nudge':
      title = customTitle || `Study Nudge from ${senderName}`;
      body = customBody || `${senderName} sent you a gentle reminder to hop into your shared study goals!`;
      break;
  }

  const notifRecord: SentNotificationRecord = {
    id: 'notif_' + Math.random().toString(36).slice(2, 10),
    recipientId,
    senderId,
    pairId,
    type,
    title,
    body,
    timestamp: now.getTime(),
    dateStr: todayStr,
  };

  allLogs.push(notifRecord);
  saveSentNotificationsLog(allLogs);

  // Trigger local notification if running on device / browser
  if (Capacitor.isNativePlatform()) {
    try {
      const notifId = Math.abs(hashCode(notifRecord.id)) % 2147483647;
      await LocalNotifications.schedule({
        notifications: [
          {
            id: notifId,
            title,
            body,
            channelId: BUDDY_NOTIFICATION_CHANNEL,
            group: 'edutrack_buddy_group',
            extra: {
              targetTab: 'study-buddy',
              pairId,
              type,
            },
          },
        ],
      });
    } catch (err) {
      console.warn('[buddyNotificationService] Push notification schedule error:', err);
    }
  }

  // Broadcast realtime sync event
  broadcastBuddyUpdate('goal_log_updated', {
    notification: notifRecord,
  });

  return { sent: true, record: notifRecord };
}

/**
 * Check if the user has already nudged their buddy today
 */
export function hasNudgedToday(pairId: string, recipientId: string): boolean {
  const todayStr = getTodayString();
  const currentUid = getCurrentUserId();
  const logs = getSentNotificationsLog();

  return logs.some(
    (l) =>
      l.pairId === pairId &&
      l.senderId === currentUid &&
      l.recipientId === recipientId &&
      l.type === 'manual_nudge' &&
      l.dateStr === todayStr
  );
}

/**
 * Hash code helper for deterministic notification IDs
 */
function hashCode(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return hash;
}
