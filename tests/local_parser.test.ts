import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  categorizeFileLocally,
  parseQuickAddTask,
  generateLocalEmbedding,
  searchNotesLocally,
} from '../src/services/localParser.ts';
import type { Course } from '../src/types/index.ts';

// User's saved courses and their aliases (strictly no invented codes outside of these)
const SAVED_COURSES: Course[] = [
  {
    id: 'c-1',
    name: 'Digital Logic Design',
    code: 'ECE1003',
    aliases: ['dld', 'digital logic'],
  },
  {
    id: 'c-2',
    name: 'Data Structures and Algorithms',
    code: 'CSE2001',
    aliases: ['dsa', 'data structures'],
  },
  {
    id: 'c-3',
    name: 'Environmental Chemistry',
    code: 'CHY1009',
    aliases: ['chemistry', 'chem'],
  },
  {
    id: 'c-4',
    name: 'Operating Systems',
    code: 'CSE2002',
    aliases: ['os', 'operating systems'],
  },
];

// Helper to format ISO date and weekday
function formatWithWeekday(isoDate: string): string {
  if (!isoDate) return '(no date)';
  const d = new Date(isoDate);
  const weekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getUTCDay()];
  return `${isoDate.slice(0, 10)} (${weekday})`;
}

describe('Local Parser & Extraction Service Tests', () => {
  // Fixed "now" timestamp: 11 Oct 2026, 21:00 UTC
  const FIXED_NOW = new Date('2026-10-11T21:00:00.000Z');

  // ─────────────────────────────────────────────────────────────
  // 1. FILE AUTO-CATEGORISATION
  // ─────────────────────────────────────────────────────────────
  describe('1. File Auto-Categorisation', () => {
    it('matches only saved courses: extracts ECE1003 and Notes with high confidence', () => {
      const res = categorizeFileLocally('ECE1003_Lecture_Notes.pdf', SAVED_COURSES);
      assert.equal(res.subjectCode, 'ECE1003');
      assert.equal(res.fileType, 'Notes');
      assert.equal(res.confidenceLevel, 'high');
      assert.equal(res.needsUserConfirmation, false);
    });

    it('matches saved alias "dsa" to CSE2001 and detects Assignment', () => {
      const res = categorizeFileLocally('dsa_assignment_1.pdf', SAVED_COURSES);
      assert.equal(res.subjectCode, 'CSE2001');
      assert.equal(res.fileType, 'Assignment');
      assert.equal(res.needsUserConfirmation, false);
    });

    it('does NOT invent codes for unsaved courses: unknown subject asks user for confirmation', () => {
      // Physics / PHY1001 is NOT in SAVED_COURSES
      const res = categorizeFileLocally('PHY1001_Chapter1_Notes.pdf', SAVED_COURSES);
      assert.equal(res.subjectCode, null, 'Must NOT invent PHY1001 if not in saved courses');
      assert.equal(res.fileType, 'Notes');
      assert.equal(res.needsUserConfirmation, true, 'Unknown subject must ask user');
    });

    it('files "lab manual" as Notes, NOT Lab record', () => {
      const res = categorizeFileLocally('dld_lab_manual_exp3.docx', SAVED_COURSES);
      assert.equal(res.subjectCode, 'ECE1003');
      assert.equal(res.fileType, 'Notes', '"lab manual" must be filed as Notes');
      assert.equal(res.needsUserConfirmation, false);
    });

    it('files "lab record" or "lab report" as Lab record', () => {
      const res = categorizeFileLocally('dld_lab_report_exp3.docx', SAVED_COURSES);
      assert.equal(res.subjectCode, 'ECE1003');
      assert.equal(res.fileType, 'Lab record');
    });

    it('unrecognized or random filename returns confidence none and asks user', () => {
      const res = categorizeFileLocally('scan_0041.jpg', SAVED_COURSES);
      assert.equal(res.subjectCode, null);
      assert.equal(res.fileType, null);
      assert.equal(res.confidenceLevel, 'none');
      assert.equal(res.needsUserConfirmation, true);
    });

    it('past paper with no course code asks user for subject confirmation', () => {
      const res = categorizeFileLocally('final_exam_paper.pdf', SAVED_COURSES);
      assert.equal(res.subjectCode, null);
      assert.equal(res.fileType, 'Past paper');
      assert.equal(res.needsUserConfirmation, true);
    });
  });

  // ─────────────────────────────────────────────────────────────
  // 2. QUICK ADD NATURAL LANGUAGE TASK PARSING
  // ─────────────────────────────────────────────────────────────
  describe('2. Quick Add Task Parsing (Fixed Now: 11 Oct 2026, 21:00)', () => {
    it('empty input creates no task (returns null)', () => {
      const taskEmpty = parseQuickAddTask('', SAVED_COURSES, FIXED_NOW);
      const taskSpaces = parseQuickAddTask('     ', SAVED_COURSES, FIXED_NOW);
      assert.equal(taskEmpty, null, 'Empty string must return null');
      assert.equal(taskSpaces, null, 'Whitespace must return null');
    });

    it('task with no date keeps an empty due date (does NOT default to today)', () => {
      const task = parseQuickAddTask('OS homework', SAVED_COURSES, FIXED_NOW);
      assert.ok(task !== null);
      assert.equal(task.courseCode, 'CSE2002');
      assert.equal(task.dueDate, '', 'Due date must remain empty when no date was given');
      assert.equal(task.dueTime, undefined);
      assert.equal(task.needsUserConfirmation, true, 'Task without date must require user confirmation');
    });

    it('does NOT invent course code for unknown subject (keeps courseCode null and asks user)', () => {
      // Physics is not in SAVED_COURSES
      const task = parseQuickAddTask('Physics assignment due tomorrow 5pm', SAVED_COURSES, FIXED_NOW);
      assert.ok(task !== null);
      assert.equal(task.courseCode, null, 'Must NOT invent PHY1001 for unsaved course');
      assert.equal(task.needsUserConfirmation, true);
    });

    it('parses "DSA assignment due Friday 6pm" correctly with exact date and weekday', () => {
      // FIXED_NOW is 2026-10-11 (Sunday). The next Friday is 2026-10-16.
      const task = parseQuickAddTask('DSA assignment due Friday 6pm', SAVED_COURSES, FIXED_NOW);
      assert.ok(task !== null);
      assert.equal(task.courseCode, 'CSE2001');
      assert.equal(task.dueTime, '18:00');
      assert.ok(task.dueDate.startsWith('2026-10-16T18:00'));
      assert.equal(formatWithWeekday(task.dueDate), '2026-10-16 (Friday)');
      assert.equal(task.needsUserConfirmation, false);
    });

    it('handles "tomorrow": "Submit CHY1009 lab report tomorrow 11:59 pm urgent"', () => {
      // FIXED_NOW is 2026-10-11 (Sunday). Tomorrow is 2026-10-12 (Monday).
      const task = parseQuickAddTask(
        'Submit CHY1009 lab report tomorrow 11:59 pm urgent',
        SAVED_COURSES,
        FIXED_NOW
      );
      assert.ok(task !== null);
      assert.equal(task.courseCode, 'CHY1009');
      assert.equal(task.priority, 'urgent');
      assert.equal(task.dueTime, '23:59');
      assert.ok(task.dueDate.startsWith('2026-10-12T23:59'));
      assert.equal(formatWithWeekday(task.dueDate), '2026-10-12 (Monday)');
    });

    it('handles "tonight": "Calculus revision tonight 8pm"', () => {
      // FIXED_NOW is 2026-10-11 (Sunday). Tonight is 2026-10-11 (Sunday).
      const task = parseQuickAddTask('Calculus revision tonight 8pm', SAVED_COURSES, FIXED_NOW);
      assert.ok(task !== null);
      assert.equal(task.taskKind, 'study');
      assert.equal(task.dueTime, '20:00');
      assert.ok(task.dueDate.startsWith('2026-10-11T20:00'));
      assert.equal(formatWithWeekday(task.dueDate), '2026-10-11 (Sunday)');
    });

    it('handles "Friday said on a Friday": advances +7 days to the next Friday', () => {
      // Fixed date: Friday 16 Oct 2026, 14:00 UTC
      const fridayNow = new Date('2026-10-16T14:00:00.000Z');
      const task = parseQuickAddTask('Submit report Friday 5pm', SAVED_COURSES, fridayNow);
      assert.ok(task !== null);
      assert.equal(task.dueTime, '17:00');
      assert.ok(task.dueDate.startsWith('2026-10-23T17:00'));
      assert.equal(formatWithWeekday(task.dueDate), '2026-10-23 (Friday)');
    });
  });

  // ─────────────────────────────────────────────────────────────
  // 3. EMBEDDINGS & KEYWORD SEARCH
  // ─────────────────────────────────────────────────────────────
  describe('3. Embeddings & Plain Keyword Search', () => {
    it('generateLocalEmbedding returns null when no real model is loaded', () => {
      const emb = generateLocalEmbedding('Binary trees in DSA');
      assert.equal(emb, null, 'Embedding must be null when no model is bundled');
    });

    it('searchNotesLocally performs plain keyword search with clear labelling and no fake similarity numbers', () => {
      const mockNotes = [
        { id: 'n1', title: 'Data Structures Trees and Graphs', content: 'Detailed lecture notes on binary search trees' },
        { id: 'n2', title: 'Digital Logic Circuits', content: 'Karnaugh maps and Boolean algebra' },
        { id: 'n3', title: 'Operating Systems Scheduling', content: 'Round robin and shortest job first algorithms' },
      ];

      const results = searchNotesLocally('binary search trees', mockNotes);
      assert.equal(results.length, 1);
      assert.equal(results[0].id, 'n1');
      assert.equal(results[0].engine, 'keyword-search');
      assert.equal(results[0].matchType, 'keyword-exact');
      // Verify no made-up similarity float exists
      assert.equal((results[0] as any).similarity, undefined);
    });
  });
});
