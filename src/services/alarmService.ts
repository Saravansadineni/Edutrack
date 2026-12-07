import { LocalNotifications, ScheduleOptions } from '@capacitor/local-notifications';
import { Capacitor } from '@capacitor/core';
import { ClassItem, AlarmSettings, Assignment, ExamItem } from '../types';
import { playAlarmSound, triggerHaptic, sendLocalNotification } from './soundService';

const CHANNEL_ID = 'edutrack_alarms';

// Keep track of alarms that have already sounded in this session to prevent repeated ringing
const triggeredAlarmsSet = new Set<string>();

/**
 * Initialize Android notification channel with high priority sound and vibration
 */
export async function initializeNotificationChannel(): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      await LocalNotifications.createChannel({
        id: CHANNEL_ID,
        name: 'Class Alarms & Reminders',
        description: 'Pre-class audio alarms and lecture reminders',
        importance: 5, // High / Max importance on Android
        visibility: 1, // Visible on lockscreen
        sound: 'beep.wav',
        vibration: true,
        lights: true,
        lightColor: '#8EA6C4',
      });

      // Request notification permissions on Android
      const status = await LocalNotifications.checkPermissions();
      if (status.display !== 'granted') {
        await LocalNotifications.requestPermissions();
      }
    } else {
      // In browser, request standard HTML5 notification permission if available
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    }
  } catch (err) {
    console.warn('[EduTrack Alarms] Could not initialize notification channel:', err);
  }
}

/**
 * Synchronize and schedule native device notifications for all upcoming classes
 */
export async function scheduleClassAlarms(
  classes: ClassItem[],
  settings: AlarmSettings
): Promise<void> {
  try {
    if (!Capacitor.isNativePlatform()) {
      return;
    }

    // 1. Cancel existing scheduled class alarms
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      const classNotificationIds = pending.notifications
        .filter((n) => n.extra?.type === 'class_alarm')
        .map((n) => ({ id: n.id }));

      if (classNotificationIds.length > 0) {
        await LocalNotifications.cancel({ notifications: classNotificationIds });
      }
    }

    if (!settings.notificationsEnabled && !settings.soundEnabled) {
      return;
    }

    const now = new Date();
    const notificationsToSchedule: ScheduleOptions['notifications'] = [];

    // Schedule alarms for the next 7 days
    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
      const targetDate = new Date(now);
      targetDate.setDate(now.getDate() + dayOffset);
      const targetDayOfWeek = targetDate.getDay();

      const matchingClasses = classes.filter((c) => c.dayOfWeek === targetDayOfWeek);

      for (const cls of matchingClasses) {
        const [startH, startM] = cls.startTime.split(':').map(Number);
        if (isNaN(startH) || isNaN(startM)) continue;

        const classStartTime = new Date(targetDate);
        classStartTime.setHours(startH, startM, 0, 0);

        // Alarm trigger time = Class start minus leadMinutes
        const triggerTime = new Date(classStartTime.getTime() - settings.leadMinutes * 60 * 1000);

        // Only schedule if trigger time is in the future
        if (triggerTime.getTime() > now.getTime()) {
          // Generate unique positive 32-bit integer ID
          const numericId = Math.abs(
            (cls.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) * 1000 +
              dayOffset * 10 +
              startH) %
              2147483647
          );

          notificationsToSchedule.push({
            id: numericId,
            title: `Class Reminder: ${cls.title}`,
            body: `Starts in ${settings.leadMinutes} mins in ${cls.room || 'Classroom'}. Course: ${cls.code}`,
            channelId: CHANNEL_ID,
            schedule: { at: triggerTime, allowWhileIdle: true },
            sound: 'beep.wav',
            smallIcon: 'ic_stat_icon_config_sample',
            extra: {
              type: 'class_alarm',
              classId: cls.id,
              courseCode: cls.code,
            },
          });
        }
      }
    }

    if (notificationsToSchedule.length > 0) {
      await LocalNotifications.schedule({
        notifications: notificationsToSchedule,
      });
      console.log(
        `[EduTrack Alarms] Successfully scheduled ${notificationsToSchedule.length} native class alarms.`
      );
    }
  } catch (err) {
    console.warn('[EduTrack Alarms] Error scheduling notifications:', err);
  }
}

/**
 * Synchronize and schedule native device notifications for upcoming assignment deadlines
 */
export async function scheduleTaskAlarms(
  assignments: Assignment[],
  settings: AlarmSettings
): Promise<void> {
  try {
    if (!Capacitor.isNativePlatform() || (!settings.notificationsEnabled && !settings.soundEnabled)) {
      return;
    }

    // Cancel existing task notifications
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      const taskIds = pending.notifications
        .filter((n) => n.extra?.type === 'task_deadline')
        .map((n) => ({ id: n.id }));
      if (taskIds.length > 0) {
        await LocalNotifications.cancel({ notifications: taskIds });
      }
    }

    const now = new Date();
    const notificationsToSchedule: ScheduleOptions['notifications'] = [];

    const pendingAssignments = assignments.filter((a) => !a.completed && a.dueDate);

    for (const task of pendingAssignments) {
      const due = new Date(task.dueDate!);
      if (isNaN(due.getTime())) continue;

      // 1 day before reminder at 08:00 AM
      const dayBefore = new Date(due);
      dayBefore.setDate(dayBefore.getDate() - 1);
      dayBefore.setHours(8, 0, 0, 0);

      if (dayBefore.getTime() > now.getTime()) {
        const numericId = Math.abs(
          (task.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) * 1000 + 1) %
            2147483647
        );
        notificationsToSchedule.push({
          id: numericId,
          title: `Assignment Due Tomorrow: ${task.title}`,
          body: `Course: ${task.courseCode}. Due on ${task.dueDate}. Priority: ${task.priority || 'Normal'}`,
          channelId: CHANNEL_ID,
          schedule: { at: dayBefore, allowWhileIdle: true },
          sound: 'beep.wav',
          extra: { type: 'task_deadline', taskId: task.id },
        });
      }
    }

    if (notificationsToSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: notificationsToSchedule });
      console.log(`[EduTrack Alarms] Scheduled ${notificationsToSchedule.length} assignment reminders.`);
    }
  } catch (err) {
    console.warn('[EduTrack Alarms] Error scheduling task notifications:', err);
  }
}

/**
 * Synchronize and schedule native device notifications for upcoming exams
 */
export async function scheduleExamAlarms(
  exams: ExamItem[],
  settings: AlarmSettings
): Promise<void> {
  try {
    if (!Capacitor.isNativePlatform() || (!settings.notificationsEnabled && !settings.soundEnabled)) {
      return;
    }

    // Cancel existing exam notifications
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      const examIds = pending.notifications
        .filter((n) => n.extra?.type === 'exam_alert')
        .map((n) => ({ id: n.id }));
      if (examIds.length > 0) {
        await LocalNotifications.cancel({ notifications: examIds });
      }
    }

    const now = new Date();
    const notificationsToSchedule: ScheduleOptions['notifications'] = [];

    for (const exam of exams) {
      if (!exam.examDate) continue;
      const examDate = new Date(exam.examDate);
      if (isNaN(examDate.getTime())) continue;

      // 1 day before at 08:00 AM
      const dayBefore = new Date(examDate);
      dayBefore.setDate(dayBefore.getDate() - 1);
      dayBefore.setHours(8, 0, 0, 0);

      if (dayBefore.getTime() > now.getTime()) {
        const numericId = Math.abs(
          (exam.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) * 1000 + 2) %
            2147483647
        );
        notificationsToSchedule.push({
          id: numericId,
          title: `Exam Tomorrow: ${exam.title}`,
          body: `Course: ${exam.courseCode}. Room: ${exam.room || 'Main Hall'}. Time to review revision cards!`,
          channelId: CHANNEL_ID,
          schedule: { at: dayBefore, allowWhileIdle: true },
          sound: 'beep.wav',
          extra: { type: 'exam_alert', examId: exam.id },
        });
      }
    }

    if (notificationsToSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: notificationsToSchedule });
      console.log(`[EduTrack Alarms] Scheduled ${notificationsToSchedule.length} exam reminders.`);
    }
  } catch (err) {
    console.warn('[EduTrack Alarms] Error scheduling exam notifications:', err);
  }
}

/**
 * Master scheduler: coordinates class alarms, task deadlines, and exam reminders
 */
export async function scheduleAllAlarms(
  classes: ClassItem[],
  assignments: Assignment[],
  exams: ExamItem[],
  settings: AlarmSettings
): Promise<void> {
  await Promise.all([
    scheduleClassAlarms(classes, settings),
    scheduleTaskAlarms(assignments, settings),
    scheduleExamAlarms(exams, settings),
  ]);
}

/**
 * Active foreground alarm checker:
 * Runs periodically while user is viewing EduTrack to ring sound and vibrate
 */
export function checkForegroundAlarms(
  classes: ClassItem[],
  settings: AlarmSettings,
  onTriggerAlert: (cls: ClassItem, minsLeft: number) => void
): void {
  if (!settings.soundEnabled) return;

  const now = new Date();
  const currentDayOfWeek = now.getDay();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const dateKey = now.toDateString();

  const todayClasses = classes.filter((c) => c.dayOfWeek === currentDayOfWeek);

  for (const cls of todayClasses) {
    const [startH, startM] = cls.startTime.split(':').map(Number);
    if (isNaN(startH) || isNaN(startM)) continue;

    const startTotalMins = startH * 60 + startM;
    const diffMinutes = startTotalMins - currentMinutes;

    // Check if within lead time window (e.g. within 0 to leadMinutes before start)
    if (diffMinutes <= settings.leadMinutes && diffMinutes >= 0) {
      const alarmSessionKey = `${cls.id}-${cls.startTime}-${dateKey}`;

      if (!triggeredAlarmsSet.has(alarmSessionKey)) {
        triggeredAlarmsSet.add(alarmSessionKey);

        // Sound the chime & vibrate!
        playAlarmSound(settings.soundTone, settings.volume);
        triggerHaptic('alarm');
        onTriggerAlert(cls, Math.max(1, diffMinutes));

        if (settings.notificationsEnabled) {
          sendLocalNotification(
            `Class Reminder: ${cls.title}`,
            `Starts in ${Math.max(1, diffMinutes)} mins in ${cls.room || 'Classroom'}. Course: ${cls.code}`
          );
        }
      }
    }
  }
}
