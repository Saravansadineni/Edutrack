/**
 * reminderService.ts
 *
 * Bridges assignment & exam deadline data to the Android native layer so
 * that exact-alarm notifications are fired at 8:00 AM the day before each
 * deadline — even when the app is fully killed.
 *
 * On the web / browser it falls back to the Notification API (best-effort).
 */

import { Capacitor, registerPlugin } from '@capacitor/core';
import { Assignment, ExamItem } from '../types';

// ── Capacitor plugin interface ───────────────────────────────────────────────

interface DeadlineItem {
  id: string;
  title: string;
  courseCode: string;
  dueDate: string; // YYYY-MM-DD
}

interface ReminderBridgePlugin {
  scheduleDeadlineReminders(options: {
    assignments: DeadlineItem[];
    exams: DeadlineItem[];
  }): Promise<{ scheduled: number }>;
  cancelAllReminders(): Promise<void>;
}

const ReminderBridge = registerPlugin<ReminderBridgePlugin>('ReminderBridge');

// ── Helpers ──────────────────────────────────────────────────────────────────

/** Convert a dueDate (ISO string or YYYY-MM-DD) to a YYYY-MM-DD string */
function toDateString(dateStr: string | undefined): string {
  if (!dateStr) return '';
  // Already YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  // ISO-8601: take the date part
  return dateStr.slice(0, 10);
}

function assignmentToItem(a: Assignment): DeadlineItem | null {
  const dueDate = toDateString(a.dueDate);
  if (!dueDate || a.completed) return null;
  return {
    id: a.id,
    title: a.title,
    courseCode: a.courseCode || '',
    dueDate,
  };
}

function examToItem(e: ExamItem): DeadlineItem | null {
  const dueDate = toDateString(e.examDate);
  if (!dueDate) return null;
  // Skip past exams
  if (new Date(dueDate) < new Date()) return null;
  return {
    id: e.id,
    title: e.title,
    courseCode: e.courseCode || '',
    dueDate,
  };
}

// ── Native (Android) scheduling ──────────────────────────────────────────────

/**
 * Call this whenever assignments or exams change.
 * On Android it schedules exact-alarm system notifications.
 * On the web it is a no-op (Capacitor Local Notifications handle the web side).
 */
export async function syncDeadlineReminders(
  assignments: Assignment[],
  exams: ExamItem[]
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    const assignmentItems: DeadlineItem[] = assignments
      .map(assignmentToItem)
      .filter((x): x is DeadlineItem => x !== null);

    const examItems: DeadlineItem[] = exams
      .map(examToItem)
      .filter((x): x is DeadlineItem => x !== null);

    const result = await ReminderBridge.scheduleDeadlineReminders({
      assignments: assignmentItems,
      exams: examItems,
    });

    console.log(
      `[EduTrack Reminders] Scheduled ${result.scheduled} deadline reminder(s) via native AlarmManager.`
    );
  } catch (err) {
    console.warn('[EduTrack Reminders] Could not schedule native reminders:', err);
  }
}

export async function cancelAllDeadlineReminders(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await ReminderBridge.cancelAllReminders();
  } catch (err) {
    console.warn('[EduTrack Reminders] Could not cancel reminders:', err);
  }
}

// ── Web / browser fallback ───────────────────────────────────────────────────

/**
 * Requests notification permission in the browser (used during onboarding).
 * Safe to call; silently fails if permission is denied or unavailable.
 */
export async function requestBrowserNotificationPermission(): Promise<void> {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission === 'default') {
    await Notification.requestPermission().catch(() => {});
  }
}

/**
 * Show an immediate browser notification (for testing / foreground alerts).
 * Not used for scheduled notifications — those go through alarmService.ts.
 */
export function showBrowserNotification(title: string, body: string): void {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, { body, icon: '/icons/icon-192.png' });
  } catch {
    /* Safari / old browsers may not support the constructor */
  }
}
