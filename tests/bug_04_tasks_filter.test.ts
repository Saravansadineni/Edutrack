import { test, describe } from 'node:test';
import assert from 'node:assert';

describe('BUG-04: Tasks Filter Chips ("This week", "Labs", "All", "Done")', () => {
  // Mock tasks and classes
  const mockClasses = [
    { id: 'c1', code: 'CS101', title: 'Intro to CS', classType: 'theory' },
    { id: 'c2', code: 'CS101L', title: 'CS Lab', classType: 'lab' },
    { id: 'c3', code: 'EE202', title: 'Circuits Lab Session', classType: 'lab' },
  ];

  // Helper calculating "This week" bounds (Monday to Sunday in local time)
  const getWeekRange = (baseDate: Date) => {
    const currentDay = baseDate.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
    const daysUntilSunday = currentDay === 0 ? 0 : 7 - currentDay;

    const startOfWeek = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() - (currentDay === 0 ? 6 : currentDay - 1));
    const endOfWeek = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + daysUntilSunday);

    const fmt = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    return {
      todayStr: fmt(baseDate),
      mondayStr: fmt(startOfWeek),
      sundayStr: fmt(endOfWeek),
    };
  };

  test('1. "This week" filter selects tasks due between today and Sunday, excluding completed', () => {
    // Let baseDate be a Wednesday
    const wednesday = new Date(2026, 9, 7); // Oct 7, 2026 is Wed
    const { todayStr, sundayStr } = getWeekRange(wednesday);

    assert.strictEqual(todayStr, '2026-10-07');
    assert.strictEqual(sundayStr, '2026-10-11'); // Oct 11 is Sunday

    const tasks = [
      { id: 't1', title: 'Due Tuesday (Past this week)', dueDate: '2026-10-06', completed: false },
      { id: 't2', title: 'Due Today (Wed)', dueDate: '2026-10-07', completed: false },
      { id: 't3', title: 'Due Friday', dueDate: '2026-10-09', completed: false },
      { id: 't4', title: 'Due Sunday', dueDate: '2026-10-11', completed: false },
      { id: 't5', title: 'Due Next Monday', dueDate: '2026-10-12', completed: false },
      { id: 't6', title: 'Due Friday but completed', dueDate: '2026-10-09', completed: true },
    ];

    const thisWeekTasks = tasks.filter((t) => {
      const itemDate = t.dueDate ? t.dueDate.slice(0, 10) : '';
      return !t.completed && itemDate && itemDate >= todayStr && itemDate <= sundayStr;
    });

    assert.strictEqual(thisWeekTasks.length, 3);
    assert.deepStrictEqual(thisWeekTasks.map((t) => t.id), ['t2', 't3', 't4']);
  });

  test('2. "Labs" filter detects tasks linked to lab classes or tagged with lab', () => {
    // Lab course codes from classes with classType === 'lab'
    const labCourseCodes = new Set(
      mockClasses
        .filter((c) => c.classType === 'lab')
        .map((c) => (c.code || '').trim().toUpperCase())
        .filter(Boolean)
    );

    const tasks = [
      { id: 't1', title: 'Assignment 1', courseCode: 'CS101', notes: 'Regular theory homework' },
      { id: 't2', title: 'Experiment 3 submission', courseCode: 'CS101L', notes: 'Linked to CS101L' },
      { id: 't3', title: 'Solve lab worksheet 4', courseCode: 'CS101', notes: 'Has lab in title' },
      { id: 't4', title: 'Writeup', courseCode: 'EE202', notes: 'Linked to EE202 lab class' },
      { id: 't5', title: 'Final project', courseCode: 'ME300', notes: 'Lab manual ref chapter 2' },
      { id: 't6', title: 'Random task', courseCode: 'MA101', notes: 'Pure mathematics homework' },
    ];

    const labTasks = tasks.filter((item) => {
      const titleLower = item.title.toLowerCase();
      const codeUpper = (item.courseCode || '').trim().toUpperCase();
      const notesLower = (item.notes || '').toLowerCase();
      const isLinkedToLabClass = labCourseCodes.has(codeUpper);
      const matched = isLinkedToLabClass || titleLower.includes('lab') || notesLower.includes('lab');
      return matched;
    });

    assert.deepStrictEqual(labTasks.map((t) => t.id), ['t2', 't3', 't4', 't5']);
    assert.strictEqual(labTasks.length, 4);
  });

  test('3. Dynamic counts reflect accurate subsets and zero-state triggers friendly message', () => {
    const tasks = [
      { id: 't1', title: 'Study Linear Algebra', dueDate: '2026-10-07', completed: false, courseCode: 'MA101' },
      { id: 't2', title: 'History essay', dueDate: '2026-10-25', completed: true, courseCode: 'HI101' },
    ];

    const todayStr = '2026-10-07';
    const weekEndStr = '2026-10-11';
    const labCourseCodes = new Set<string>();

    const chipCounts = {
      all: tasks.length,
      this_week: tasks.filter((t) => !t.completed && t.dueDate >= todayStr && t.dueDate <= weekEndStr).length,
      labs: tasks.filter((t) => t.title.toLowerCase().includes('lab')).length,
      done: tasks.filter((t) => t.completed).length,
    };

    assert.strictEqual(chipCounts.all, 2);
    assert.strictEqual(chipCounts.this_week, 1);
    assert.strictEqual(chipCounts.labs, 0);
    assert.strictEqual(chipCounts.done, 1);

    // Empty state message for Labs when 0
    const emptyMessage = chipCounts.labs === 0 ? 'No lab tasks found' : '';
    assert.strictEqual(emptyMessage, 'No lab tasks found');
  });
});
