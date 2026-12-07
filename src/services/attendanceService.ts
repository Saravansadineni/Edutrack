import type { ClassItem, AttendanceSubject, AttendanceHistoryEntry } from '../types/index.ts';

export interface AttendanceMetrics {
  attended: number;
  total: number;
  missed: number;
  percentage: number;
  requiredPercentage: number;
  isSafe: boolean;
  safeToMiss: number;
  needToAttend: number;
  statusText: 'Safe' | 'Warning' | 'Critical' | 'Perfect';
}

/**
 * Calculate robust and accurate attendance statistics for any subject
 * Strictly enforces 0-100% ranges and prevents zero-division
 */
export function calculateAttendanceStats(
  attendedRaw: number,
  totalRaw: number,
  requiredPercentage: number = 75
): AttendanceMetrics {
  const req = Math.max(0, Math.min(100, Number(requiredPercentage) ?? 75));
  const attended = Math.max(0, Math.floor(Number(attendedRaw) || 0));
  const total = Math.max(attended, Math.floor(Number(totalRaw) || 0));
  const missed = Math.max(0, total - attended);

  if (total === 0) {
    return {
      attended: 0,
      total: 0,
      missed: 0,
      percentage: 100,
      requiredPercentage: req,
      isSafe: true,
      safeToMiss: 0,
      needToAttend: 0,
      statusText: 'Perfect',
    };
  }

  const percentage = Math.round((attended / total) * 1000) / 10; // 1 decimal place precision
  const isSafe = percentage >= req;

  // Safe to miss formula: (100 * A - R * T) / R
  let safeToMiss = 0;
  if (isSafe) {
    if (req === 0) {
      safeToMiss = 999; // effectively unlimited
    } else {
      const rawSafe = Math.floor((100 * attended - req * total) / req);
      safeToMiss = Math.max(0, rawSafe);
    }
  }

  // Need to attend formula: (R * T - 100 * A) / (100 - R)
  let needToAttend = 0;
  if (!isSafe) {
    if (req >= 100) {
      needToAttend = 999; // mathematically impossible to recover 100% once a class is missed
    } else {
      const rawNeed = Math.ceil((req * total - 100 * attended) / (100 - req));
      needToAttend = Math.max(0, rawNeed);
    }
  }

  let statusText: AttendanceMetrics['statusText'] = 'Safe';
  if (percentage === 100) statusText = 'Perfect';
  else if (isSafe) statusText = 'Safe';
  else if (percentage >= Math.max(0, req - 10)) statusText = 'Warning';
  else statusText = 'Critical';

  return {
    attended,
    total,
    missed,
    percentage,
    requiredPercentage: req,
    isSafe,
    safeToMiss,
    needToAttend,
    statusText,
  };
}

/**
 * Record attendance with automatic duplicate protection for the same date & class.
 * Supports 'present', 'absent', and 'cancelled' (AC-1.2).
 * Supports multiple class sessions on the same date via classId or sessionSlot.
 */
export function recordAttendanceEntry(
  subject: AttendanceSubject,
  status: 'present' | 'absent' | 'cancelled',
  date: string = new Date().toISOString().slice(0, 10),
  note?: string,
  classId?: string,
  sessionSlot?: string
): AttendanceSubject {
  const history = [...(subject.history || [])];
  const existingIndex = history.findIndex((e) => {
    if (e.date !== date) return false;
    if (classId && e.classId) return e.classId === classId;
    if (sessionSlot && e.sessionSlot) return e.sessionSlot === sessionSlot;
    if (!classId && !sessionSlot) return true;
    return false;
  });

  let newAttended = subject.attended;
  let newTotal = subject.total;

  if (existingIndex >= 0) {
    const prevStatus = history[existingIndex].status;
    if (prevStatus === status) {
      // Duplicate of the same status on the same day/session -> prevent duplicate records
      return subject;
    }

    // Revert previous effect
    if (prevStatus === 'present') {
      newAttended = Math.max(0, newAttended - 1);
      newTotal = Math.max(0, newTotal - 1);
    } else if (prevStatus === 'absent') {
      newTotal = Math.max(0, newTotal - 1);
    }
    // Cancelled has no effect on counts

    // Apply new effect
    if (status === 'present') {
      newAttended += 1;
      newTotal += 1;
    } else if (status === 'absent') {
      newTotal += 1;
    }

    // Update existing entry in place
    history[existingIndex] = {
      ...history[existingIndex],
      status,
      time: new Date().toTimeString().slice(0, 5),
      note: note || (status === 'cancelled' ? 'Class cancelled / Holiday' : history[existingIndex].note),
      classId: classId || history[existingIndex].classId,
      sessionSlot: sessionSlot || history[existingIndex].sessionSlot,
    };
  } else {
    // New entry
    if (status === 'present') {
      newAttended += 1;
      newTotal += 1;
    } else if (status === 'absent') {
      newTotal += 1;
    }

    history.unshift({
      id: 'att-h-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      date,
      time: new Date().toTimeString().slice(0, 5),
      status,
      note: note || (status === 'cancelled' ? 'Class cancelled / Holiday' : undefined),
      classId,
      sessionSlot,
    });
  }

  return {
    ...subject,
    attended: newAttended,
    total: newTotal,
    history,
  };
}

/**
 * Remove an attendance history entry and adjust attended/total counts accordingly.
 */
export function deleteAttendanceEntry(
  subject: AttendanceSubject,
  historyEntryId: string
): AttendanceSubject {
  const history = [...(subject.history || [])];
  const idx = history.findIndex((e) => e.id === historyEntryId);
  if (idx === -1) return subject;

  const entry = history[idx];
  let newAttended = subject.attended;
  let newTotal = subject.total;

  if (entry.status === 'present') {
    newAttended = Math.max(0, newAttended - 1);
    newTotal = Math.max(0, newTotal - 1);
  } else if (entry.status === 'absent') {
    newTotal = Math.max(0, newTotal - 1);
  }

  history.splice(idx, 1);

  return {
    ...subject,
    attended: newAttended,
    total: newTotal,
    history,
  };
}


/**
 * Synchronize attendance subjects with current classes list
 * Ensures each course in the timetable has an attendance entry
 */
export function syncAttendanceSubjects(
  currentSubjects: AttendanceSubject[],
  classes: ClassItem[]
): AttendanceSubject[] {
  const subjectMap = new Map<string, AttendanceSubject>();

  // Keep existing attendance records, indexing by code and type
  currentSubjects.forEach((sub) => {
    const type: 'theory' | 'lab' = (sub.classType && sub.classType.toLowerCase().includes('lab')) ? 'lab' : 'theory';
    const key = `${sub.courseCode.trim().toUpperCase()}_${type}`;
    subjectMap.set(key, {
      ...sub,
      classType: type,
    });
  });

  // Extract from classes: Lab classes tracked separately from Theory
  classes.forEach((cls) => {
    const code = (cls.code || cls.title).trim().toUpperCase();
    if (!code) return;

    const type: 'theory' | 'lab' = (cls.classType && cls.classType.toLowerCase().includes('lab')) ? 'lab' : 'theory';
    const key = `${code}_${type}`;

    const existing = subjectMap.get(key);
    if (!existing) {
      subjectMap.set(key, {
        id: 'att-' + code.toLowerCase().replace(/[^a-z0-9]/g, '-') + '-' + type,
        courseCode: cls.code || code,
        courseName: cls.title + (type === 'lab' ? ' (Lab)' : ' (Theory)'),
        classType: type,
        requiredPercentage: 75,
        attended: cls.attendancePresent ?? 0,
        total: cls.attendanceTotal ?? 0,
        history: [],
        instructor: cls.instructor,
        room: cls.room,
      });
    } else {
      // Update instructor and room if newly found
      if (!existing.instructor && cls.instructor) existing.instructor = cls.instructor;
      if (!existing.room && cls.room) existing.room = cls.room;
      if (!existing.classType) existing.classType = type;
    }
  });

  return Array.from(subjectMap.values());
}
