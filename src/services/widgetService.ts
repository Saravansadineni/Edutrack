import { registerPlugin } from '@capacitor/core';
import type { ClassItem, Assignment, AttendanceSubject } from '../types/index.ts';

export interface WidgetPayload {
  lastUpdated: string;
  nextClass: {
    title: string;
    code: string;
    startTime: string;
    endTime: string;
    room: string;
    isLive: boolean;
    countdownText: string;
    classType: 'theory' | 'lab';
  } | null;
  urgentAssignment: {
    title: string;
    courseCode: string;
    dueDate: string;
    priority: string;
  } | null;
  lowestAttendance: {
    courseCode: string;
    percentage: number;
    requiredPercentage: number;
    isBelowTarget: boolean;
  } | null;
}

interface WidgetBridgePlugin {
  updateWidgetData(options: { data: string }): Promise<void>;
  isDebugBuild(): Promise<{ debug: boolean }>;
}

const WidgetBridge = registerPlugin<WidgetBridgePlugin>('WidgetBridge');

/**
 * Returns true only in Vite dev mode or when running a debuggable Android build.
 * Release builds always resolve to false.
 */
export async function checkIsDebugBuild(): Promise<boolean> {
  try {
    if (typeof import.meta !== 'undefined' && (import.meta as any).env?.DEV) {
      return true;
    }
  } catch {}
  try {
    const res = await WidgetBridge.isDebugBuild();
    return Boolean(res?.debug);
  } catch {
    return false;
  }
}

import { Preferences } from '@capacitor/preferences';

/**
 * Synchronize full timetable and attendance state to the native Android widget
 */
export async function syncWidgetWithNative(
  classes: ClassItem[],
  attendanceSubjects: AttendanceSubject[] = []
): Promise<void> {
  const widgetData = {
    updatedAt: new Date().toISOString(),
    classes: classes.map((c) => ({
      id: c.id,
      title: c.title,
      subject: c.title,
      code: c.code || '',
      courseCode: c.code || '',
      dayOfWeek: c.dayOfWeek,
      startTime: c.startTime,
      start: c.startTime,
      endTime: c.endTime,
      end: c.endTime,
      room: c.room || 'Classroom',
      type: (c.classType && c.classType.toLowerCase().includes('lab')) ? 'Lab' : 'Theory',
      classType: (c.classType && c.classType.toLowerCase().includes('lab')) ? 'Lab' : 'Theory',
    })),
    attendance: attendanceSubjects.map((s) => ({
      courseCode: s.courseCode,
      courseName: s.courseName,
      attended: s.attended,
      total: s.total,
      requiredPercentage: s.requiredPercentage,
    })),
  };

  try {
    const jsonStr = JSON.stringify(widgetData);
    localStorage.setItem('edutrack_widget_data', jsonStr);

    // 1. DATA BRIDGE: Save whole week's classes as JSON to Android SharedPreferences using @capacitor/preferences
    // Key: "widget_timetable" in "CapacitorStorage"
    await Preferences.set({
      key: 'widget_timetable',
      value: jsonStr,
    });

    // Also tell the native widget to refresh immediately via WidgetBridge plugin
    await WidgetBridge.updateWidgetData({ data: jsonStr });
  } catch (err) {
    // Graceful fallback for non-Android/web testing environments
    console.debug('[EduWidget] Non-fatal sync issue:', err);
  }
}

/**
 * Update and export the widget payload for Android AppWidget or In-App Quick View
 */
export function updateWidgetData(
  classes: ClassItem[],
  assignments: Assignment[],
  attendanceSubjects: AttendanceSubject[] = []
): WidgetPayload {
  const now = new Date();
  const currentDayOfWeek = now.getDay();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const todayClasses = classes
    .filter((c) => c.dayOfWeek === currentDayOfWeek)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  let nextClassData: WidgetPayload['nextClass'] = null;

  for (const c of todayClasses) {
    const [startH, startM] = c.startTime.split(':').map(Number);
    const [endH, endM] = c.endTime.split(':').map(Number);
    const startTotal = startH * 60 + startM;
    const endTotal = endH * 60 + endM;

    if (currentMinutes >= startTotal && currentMinutes < endTotal) {
      const minsLeft = endTotal - currentMinutes;
      nextClassData = {
        title: c.title,
        code: c.code,
        startTime: c.startTime,
        endTime: c.endTime,
        room: c.room || 'Classroom',
        isLive: true,
        countdownText: `${minsLeft}m left`,
        classType: (c.classType && c.classType.toLowerCase().includes('lab')) ? 'lab' : 'theory',
      };
      break;
    } else if (currentMinutes < startTotal) {
      const minsUntil = startTotal - currentMinutes;
      nextClassData = {
        title: c.title,
        code: c.code,
        startTime: c.startTime,
        endTime: c.endTime,
        room: c.room || 'Classroom',
        isLive: false,
        countdownText: minsUntil > 60 ? `in ${Math.floor(minsUntil / 60)}h ${minsUntil % 60}m` : `in ${minsUntil}m`,
        classType: (c.classType && c.classType.toLowerCase().includes('lab')) ? 'lab' : 'theory',
      };
      break;
    }
  }

  // Next imminent assignment
  const pending = assignments
    .filter((a) => !a.completed)
    .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''));
  const urgent = pending[0] || null;

  const urgentData: WidgetPayload['urgentAssignment'] = urgent
    ? {
        title: urgent.title,
        courseCode: urgent.courseCode,
        dueDate: urgent.dueDate,
        priority: urgent.priority,
      }
    : null;

  // Lowest attendance subject
  let lowestAtt: WidgetPayload['lowestAttendance'] = null;
  if (attendanceSubjects.length > 0) {
    const sorted = [...attendanceSubjects]
      .filter((s) => s.total > 0)
      .sort((a, b) => a.attended / a.total - b.attended / b.total);
    if (sorted.length > 0) {
      const target = sorted[0];
      const pct = Math.round((target.attended / target.total) * 100);
      lowestAtt = {
        courseCode: target.courseCode,
        percentage: pct,
        requiredPercentage: target.requiredPercentage || 75,
        isBelowTarget: pct < (target.requiredPercentage || 75),
      };
    }
  }

  const payload: WidgetPayload = {
    lastUpdated: now.toISOString(),
    nextClass: nextClassData,
    urgentAssignment: urgentData,
    lowestAttendance: lowestAtt,
  };

  try {
    localStorage.setItem('klas_widget_data', JSON.stringify(payload));
  } catch {}

  // Trigger native Android widget sync asynchronously
  syncWidgetWithNative(classes, attendanceSubjects).catch(() => {});

  return payload;
}
