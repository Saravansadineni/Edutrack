import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  syncAttendanceSubjects,
  calculateAttendanceStats,
  recordAttendanceEntry,
} from '../src/services/attendanceService.ts';
import { updateWidgetData } from '../src/services/widgetService.ts';
import type { ClassItem, AttendanceSubject } from '../src/types/index.ts';

describe('BUG-01: Theory vs Lab Selector & Separate Attendance Rules', () => {
  test('1. Existing classes safely default to "theory" if classType is missing or undefined', () => {
    const rawSavedClasses = [
      {
        id: 'c1',
        dayOfWeek: 1,
        title: 'Data Structures',
        code: 'CS201',
        startTime: '09:00',
        endTime: '10:00',
        room: 'LH-1',
      },
      {
        id: 'c2',
        dayOfWeek: 1,
        title: 'Data Structures Lab',
        code: 'CS201',
        startTime: '14:00',
        endTime: '16:00',
        room: 'Lab-2',
        classType: 'lab',
      },
      {
        id: 'c3',
        dayOfWeek: 2,
        title: 'Computer Networks',
        code: 'CS202',
        startTime: '10:00',
        endTime: '11:00',
        room: 'LH-3',
        classType: undefined,
      },
    ];

    // Migration function used in App.tsx
    const migratedClasses: ClassItem[] = rawSavedClasses.map((c: any) => ({
      ...c,
      classType: (c.classType && (c.classType.toLowerCase() === 'lab' || c.classType.toLowerCase().includes('lab'))) ? 'lab' : 'theory',
    }));

    assert.strictEqual(migratedClasses[0].classType, 'theory', 'Class without classType must default to theory');
    assert.strictEqual(migratedClasses[1].classType, 'lab', 'Lab class must remain lab');
    assert.strictEqual(migratedClasses[2].classType, 'theory', 'Class with undefined classType must default to theory');
  });

  test('2. Attendance rules are tracked per type: Lab classes count separately from Theory', () => {
    const classes: ClassItem[] = [
      {
        id: 'cls-theory',
        dayOfWeek: 1,
        title: 'Digital Systems',
        code: 'ECE101',
        startTime: '09:00',
        endTime: '10:00',
        room: 'LH-1',
        classType: 'theory',
      },
      {
        id: 'cls-lab',
        dayOfWeek: 3,
        title: 'Digital Systems',
        code: 'ECE101',
        startTime: '14:00',
        endTime: '16:00',
        room: 'Lab-A',
        classType: 'lab',
      },
    ];

    // Sync from classes with empty initial subjects
    const subjects = syncAttendanceSubjects([], classes);

    // Should create TWO separate attendance records: one for Theory, one for Lab
    assert.strictEqual(subjects.length, 2, 'Should create 2 attendance subjects for same course code');
    
    const theorySub = subjects.find((s) => s.classType === 'theory');
    const labSub = subjects.find((s) => s.classType === 'lab');

    assert.ok(theorySub, 'Theory attendance subject must exist');
    assert.ok(labSub, 'Lab attendance subject must exist');
    assert.strictEqual(theorySub?.courseCode, 'ECE101');
    assert.strictEqual(labSub?.courseCode, 'ECE101');
    assert.strictEqual(theorySub?.classType, 'theory');
    assert.strictEqual(labSub?.classType, 'lab');

    // Simulate marking attendance on Theory
    const updatedTheory = recordAttendanceEntry(theorySub!, 'present', '2026-10-07', undefined, 'cls-theory');
    assert.strictEqual(updatedTheory.attended, 1);
    assert.strictEqual(updatedTheory.total, 1);

    // Verify Lab is completely untouched and separate
    assert.strictEqual(labSub!.attended, 0);
    assert.strictEqual(labSub!.total, 0);

    // Simulate missing a Lab class
    const updatedLab = recordAttendanceEntry(labSub!, 'absent', '2026-10-07', undefined, 'cls-lab');
    assert.strictEqual(updatedLab.attended, 0);
    assert.strictEqual(updatedLab.total, 1);

    // Theory stats: 1/1 = 100% (Safe)
    const theoryStats = calculateAttendanceStats(updatedTheory.attended, updatedTheory.total, 75);
    assert.strictEqual(theoryStats.percentage, 100);
    assert.strictEqual(theoryStats.isSafe, true);

    // Lab stats: 0/1 = 0% (Critical, at risk)
    const labStats = calculateAttendanceStats(updatedLab.attended, updatedLab.total, 75);
    assert.strictEqual(labStats.percentage, 0);
    assert.strictEqual(labStats.isSafe, false);
  });

  test('3. Widget data exports classType tag on nextClass', () => {
    const today = new Date().getDay();
    const classes: ClassItem[] = [
      {
        id: 'cls-w-lab',
        dayOfWeek: today,
        title: 'Microprocessors Lab',
        code: 'EE301',
        startTime: '23:00', // upcoming later today
        endTime: '23:50',
        room: 'Lab-Micro',
        classType: 'lab',
      },
    ];

    const payload = updateWidgetData(classes, []);
    assert.ok(payload.nextClass, 'nextClass should be defined');
    assert.strictEqual(payload.nextClass?.code, 'EE301');
    assert.strictEqual(payload.nextClass?.classType, 'lab', 'Widget payload must include classType');
  });
});
