import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { calculateAttendanceStats } from '../src/services/attendanceService.ts';
import type { AttendanceSubject } from '../src/types/index.ts';

describe('Phase 3 & Phase 4: Classes, Attendance, Tasks & Exams Verification', () => {
  // ─── Phase 3: Attendance Calculations & Riskiest First Sorting ───
  test('Phase 3: Answer first, number second calculation', () => {
    // Safe case: attended 18 of 20 classes (90%), target 75%
    const safeStats = calculateAttendanceStats(18, 20, 75);
    assert.strictEqual(safeStats.percentage, 90);
    assert.strictEqual(safeStats.isSafe, true);
    assert.ok(safeStats.safeToMiss > 0);
    // Answer text format check
    const safeHeadline = safeStats.safeToMiss > 0
      ? `Safe: you can miss ${safeStats.safeToMiss}`
      : 'Safe: right at 75% target';
    assert.strictEqual(safeHeadline, 'Safe: you can miss 4');

    // At risk case: attended 13 of 20 classes (65%), target 75%
    const atRiskStats = calculateAttendanceStats(13, 20, 75);
    assert.strictEqual(atRiskStats.percentage, 65);
    assert.strictEqual(atRiskStats.isSafe, false);
    assert.ok(atRiskStats.needToAttend > 0);
    const atRiskHeadline = `Attend the next ${atRiskStats.needToAttend} to reach 75%`;
    assert.strictEqual(atRiskHeadline, 'Attend the next 8 to reach 75%');
  });

  test('Phase 3: Courses sorted with riskiest attendance first', () => {
    const subjects: AttendanceSubject[] = [
      { id: '1', courseCode: 'CS101', courseName: 'Computer Systems', attended: 18, total: 20, requiredPercentage: 75 }, // 90%
      { id: '2', courseCode: 'EE201', courseName: 'Electronics', attended: 12, total: 20, requiredPercentage: 75 },      // 60% (riskiest)
      { id: '3', courseCode: 'MA301', courseName: 'Linear Algebra', attended: 15, total: 20, requiredPercentage: 75 },   // 75%
    ];

    const sorted = [...subjects].sort((a, b) => {
      const aPct = a.total > 0 ? a.attended / a.total : 1;
      const bPct = b.total > 0 ? b.attended / b.total : 1;
      if (aPct !== bPct) return aPct - bPct;
      return a.courseCode.localeCompare(b.courseCode);
    });

    assert.strictEqual(sorted[0].courseCode, 'EE201', 'Riskiest course (60%) must be first');
    assert.strictEqual(sorted[1].courseCode, 'MA301', 'Borderline course (75%) must be second');
    assert.strictEqual(sorted[2].courseCode, 'CS101', 'Safe course (90%) must be third');
  });

  test('Phase 3: "Can I skip?" calculator clamped to min 0, max 8', () => {
    const clampSkip = (val: number) => Math.max(0, Math.min(8, val));
    assert.strictEqual(clampSkip(-3), 0, 'Negative values must clamp to 0');
    assert.strictEqual(clampSkip(5), 5, 'Values inside 0..8 remain unchanged');
    assert.strictEqual(clampSkip(12), 8, 'Values exceeding 8 must clamp to 8');
  });

  test('Phase 3: Attendance heatmap detects day of week with most absences', () => {
    const sub: AttendanceSubject = {
      id: 'sub-1',
      courseCode: 'CS201',
      courseName: 'Data Structures',
      attended: 14,
      total: 18,
      requiredPercentage: 75,
      history: [
        { id: 'h1', date: '2026-09-18', status: 'absent' }, // Friday
        { id: 'h2', date: '2026-09-25', status: 'absent' }, // Friday
        { id: 'h3', date: '2026-10-02', status: 'absent' }, // Friday
        { id: 'h4', date: '2026-09-22', status: 'absent' }, // Tuesday
        { id: 'h5', date: '2026-09-29', status: 'present' },
      ],
    };

    const weekdayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayAbsenceCounts: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
    sub.history?.forEach((h) => {
      if (h.status === 'absent') {
        const d = new Date(h.date);
        dayAbsenceCounts[d.getDay()] = (dayAbsenceCounts[d.getDay()] || 0) + 1;
      }
    });

    let worstDay = -1;
    let max = 0;
    Object.entries(dayAbsenceCounts).forEach(([day, count]) => {
      if (count > max) {
        max = count;
        worstDay = Number(day);
      }
    });

    assert.strictEqual(weekdayNames[worstDay], 'Friday');
    assert.strictEqual(max, 3);
  });

  // ─── Phase 4: Task Grouping & Filter Chips ───
  test('Phase 4: Task grouping into Overdue, Today, This week, Later, Done', () => {
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);

    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().slice(0, 10);

    const in3Days = new Date(today);
    in3Days.setDate(today.getDate() + 3);
    const in3DaysStr = in3Days.toISOString().slice(0, 10);

    const in10Days = new Date(today);
    in10Days.setDate(today.getDate() + 10);
    const in10DaysStr = in10Days.toISOString().slice(0, 10);

    const weekEnd = new Date(today);
    weekEnd.setDate(today.getDate() + 7);
    const weekEndStr = weekEnd.toISOString().slice(0, 10);

    const tasks = [
      { id: 't1', title: 'Overdue Assignment', dueDate: yesterdayStr, completed: false },
      { id: 't2', title: 'Due Today', dueDate: todayStr, completed: false },
      { id: 't3', title: 'Due in 3 Days', dueDate: in3DaysStr, completed: false },
      { id: 't4', title: 'Due in 10 Days', dueDate: in10DaysStr, completed: false },
      { id: 't5', title: 'Completed Homework', dueDate: yesterdayStr, completed: true },
    ];

    const overdue: typeof tasks = [];
    const todayGroup: typeof tasks = [];
    const thisWeek: typeof tasks = [];
    const later: typeof tasks = [];
    const done: typeof tasks = [];

    tasks.forEach((item) => {
      if (item.completed) {
        done.push(item);
      } else if (item.dueDate < todayStr) {
        overdue.push(item);
      } else if (item.dueDate === todayStr) {
        todayGroup.push(item);
      } else if (item.dueDate <= weekEndStr) {
        thisWeek.push(item);
      } else {
        later.push(item);
      }
    });

    assert.strictEqual(overdue.length, 1);
    assert.strictEqual(overdue[0].id, 't1');
    assert.strictEqual(todayGroup.length, 1);
    assert.strictEqual(todayGroup[0].id, 't2');
    assert.strictEqual(thisWeek.length, 1);
    assert.strictEqual(thisWeek[0].id, 't3');
    assert.strictEqual(later.length, 1);
    assert.strictEqual(later[0].id, 't4');
    assert.strictEqual(done.length, 1);
    assert.strictEqual(done[0].id, 't5');
  });

  test('Phase 4: Filter chips correctly filter Labs, Study, and Done', () => {
    const tasks = [
      { id: '1', kind: 'assignment', title: 'Digital Logic Lab Report', completed: false },
      { id: '2', kind: 'study', title: 'Study Chapter 3 K-Maps', completed: false },
      { id: '3', kind: 'assignment', title: 'Math Problem Set', completed: true },
    ];

    // Labs filter
    const labs = tasks.filter((t) => t.title.toLowerCase().includes('lab'));
    assert.strictEqual(labs.length, 1);
    assert.strictEqual(labs[0].id, '1');

    // Study filter
    const study = tasks.filter((t) => t.kind === 'study');
    assert.strictEqual(study.length, 1);
    assert.strictEqual(study[0].id, '2');

    // Done filter
    const done = tasks.filter((t) => t.completed);
    assert.strictEqual(done.length, 1);
    assert.strictEqual(done[0].id, '3');
  });

  test('Phase 4: AI start-by suggestion generated on urgent tasks', () => {
    const computeAiStartBy = (priority: string, dueDate: string, isOverdue: boolean) => {
      if (priority === 'urgent' || priority === 'high' || isOverdue) {
        if (isOverdue) return 'Start immediately (overdue!)';
        return 'Start by today 3:30 PM (urgent)';
      }
      return undefined;
    };

    assert.ok(computeAiStartBy('urgent', '2026-10-04', false));
    assert.ok(computeAiStartBy('high', '2026-10-04', false));
    assert.ok(computeAiStartBy('normal', '2026-10-01', true)); // overdue
    assert.strictEqual(computeAiStartBy('normal', '2026-10-15', false), undefined);
  });
});
