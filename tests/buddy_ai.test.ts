import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  fetchAIGoalSuggestions,
  validateGoalSuggestions,
  createSharedQuizFromMaterial,
  validateQuizQuestions,
  submitQuizAnswers,
  getActivePairQuizzes,
  getOrGenerateWeeklySummary,
  getCurrentWeekBounds,
  runLocalAiFallback,
} from '../src/services/buddyAiService.ts';
import { setCurrentUser } from '../src/services/pairingService.ts';
import type { ExamItem, Assignment, SyllabusSubject } from '../src/types/index.ts';

// In-memory mock localStorage
const mockStorage: Record<string, string> = {};
const mockLocalStorage = {
  getItem: (key: string) => mockStorage[key] || null,
  setItem: (key: string, val: string) => {
    mockStorage[key] = String(val);
  },
  removeItem: (key: string) => {
    delete mockStorage[key];
  },
  clear: () => {
    Object.keys(mockStorage).forEach((k) => delete mockStorage[k]);
  },
};

describe('Study Buddy AI Features (Step 10)', () => {
  beforeEach(() => {
    mockLocalStorage.clear();
    // @ts-ignore
    globalThis.localStorage = mockLocalStorage;
    setCurrentUser('user_alice', 'Alice');
  });

  describe('1. Goal Suggestions from Exams, Deadlines & Syllabus', () => {
    test('Suggests 3 actionable goals derived from real exams and deadlines', async () => {
      const now = new Date();
      const examDate = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000).toISOString();
      const dueDate = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000).toISOString();

      const exams: ExamItem[] = [
        {
          id: 'exam_1',
          title: 'CAT-1 DSP Exam',
          courseCode: 'ECE301',
          examDate: examDate,
          syllabusCovered: 'Module 1, Module 2, Module 3',
        },
      ];

      const assignments: Assignment[] = [
        {
          id: 'assign_1',
          title: 'DSP Lab Report',
          courseCode: 'ECE301',
          dueDate: dueDate,
          priority: 'high',
          completed: false,
        },
      ];

      const syllabus: SyllabusSubject[] = [
        {
          courseCode: 'ECE301',
          courseName: 'Digital Signal Processing',
          modules: [
            { id: 'm1', moduleNumber: 1, title: 'Z-Transforms', completed: false },
            { id: 'm2', moduleNumber: 2, title: 'FFT Algorithms', completed: false },
          ],
        },
      ];

      const suggestions = await fetchAIGoalSuggestions({ exams, assignments, syllabus });

      assert.equal(suggestions.length, 3, 'Should provide exactly 3 suggestions');
      // Verify first suggestion references the exam
      assert.ok(
        suggestions[0].contextReason.includes('8 days') || suggestions[0].title.includes('CAT-1'),
        'First suggestion should be grounded in the upcoming exam'
      );
      assert.ok(suggestions[0].suggestedMinutes >= 30, 'Duration should be at least 30 minutes');

      // Verify second suggestion references the assignment
      assert.ok(
        suggestions[1].title.includes('DSP Lab Report') || suggestions[1].contextReason.includes('3 days'),
        'Second suggestion should reference the upcoming assignment'
      );
    });

    test('Validates suggestion schema strictly and rejects invalid items', () => {
      // Valid item list
      const validItems = [
        { title: 'Solve 2 Past Papers', contextReason: 'CAT in 5 days', suggestedMinutes: 90 },
      ];
      const validated = validateGoalSuggestions(validItems);
      assert.equal(validated.length, 1);
      assert.equal(validated[0].title, 'Solve 2 Past Papers');
      assert.equal(validated[0].suggestedMinutes, 90);

      // Invalid item list (missing title)
      assert.throws(() => {
        validateGoalSuggestions([{ contextReason: 'No title' }]);
      }, /missing valid title|invalid title/i);
    });
  });

  describe('2. Shared 5-Question Quiz Generation & Side-by-Side Scores', () => {
    test('Generates a 5-question quiz from chosen study material with strict schema', async () => {
      const studyContent = `
        A finite impulse response (FIR) filter is a filter whose impulse response is of finite duration.
        FIR filters are always inherently stable because all poles are located at the origin z = 0.
        Linear phase response can be easily designed in FIR filters by ensuring coefficient symmetry.
      `;

      const quizSession = await createSharedQuizFromMaterial({
        pairId: 'pair_123',
        fileName: 'FIR_Filters_Notes.pdf',
        fileContent: studyContent,
      });

      assert.ok(quizSession.id.startsWith('quiz_'));
      assert.equal(quizSession.pairId, 'pair_123');
      assert.equal(quizSession.questions.length, 5, 'Must contain exactly 5 questions');

      // Validate each question structure
      quizSession.questions.forEach((q, idx) => {
        assert.ok(q.question.length > 5, `Question ${idx + 1} text must exist`);
        assert.equal(q.options.length, 4, `Question ${idx + 1} must have 4 options`);
        assert.ok(q.options.includes(q.answer), `Question ${idx + 1} answer must match one option`);
        assert.ok(q.explanation.length > 0, `Question ${idx + 1} must have an explanation`);
      });
    });

    test('Both User A and User B submit quiz and view side-by-side results', async () => {
      // Create quiz by Alice
      setCurrentUser('user_alice', 'Alice');
      const quiz = await createSharedQuizFromMaterial({
        pairId: 'pair_456',
        fileName: 'Signals_Unit_1.txt',
        fileContent: 'Signals and Systems Unit 1 summary notes and equations.',
      });

      // User A (Alice) takes the quiz and answers all correctly
      const aliceAnswers: { [index: number]: string } = {};
      quiz.questions.forEach((q, idx) => {
        aliceAnswers[idx] = q.answer; // 100% correct
      });
      const updatedQuizAfterAlice = submitQuizAnswers(quiz.id, aliceAnswers);

      assert.ok(updatedQuizAfterAlice.userA_submission);
      assert.equal(updatedQuizAfterAlice.userA_submission?.score, 5);
      assert.equal(updatedQuizAfterAlice.userA_submission?.userId, 'user_alice');
      assert.equal(updatedQuizAfterAlice.userB_submission, undefined);

      // User B (Bob) takes the same quiz
      setCurrentUser('user_bob', 'Bob');
      const bobAnswers: { [index: number]: string } = {};
      quiz.questions.forEach((q, idx) => {
        // Bob gets 3 right, 2 wrong
        bobAnswers[idx] = idx < 3 ? q.answer : 'Wrong Option';
      });
      const updatedQuizAfterBob = submitQuizAnswers(quiz.id, bobAnswers);

      // Verify side-by-side results
      assert.ok(updatedQuizAfterBob.userA_submission);
      assert.ok(updatedQuizAfterBob.userB_submission);
      assert.equal(updatedQuizAfterBob.userA_submission?.score, 5);
      assert.equal(updatedQuizAfterBob.userB_submission?.score, 3);
      assert.equal(updatedQuizAfterBob.userB_submission?.userName, 'Bob');

      // Check catalog persistence
      const catalog = getActivePairQuizzes('pair_456');
      assert.equal(catalog.length, 1);
      assert.equal(catalog[0].userA_submission?.score, 5);
      assert.equal(catalog[0].userB_submission?.score, 3);
    });

    test('Validates quiz questions rejects invalid question arrays', () => {
      assert.throws(() => {
        validateQuizQuestions([{ question: 'Only 1 question', options: ['A', 'B', 'C', 'D'], answer: 'A' }]);
      }, /must contain exactly 5 questions/i);

      assert.throws(() => {
        validateQuizQuestions([
          { question: 'Q1', options: ['A', 'B'], answer: 'A' },
          { question: 'Q2', options: ['A', 'B', 'C', 'D'], answer: 'A' },
          { question: 'Q3', options: ['A', 'B', 'C', 'D'], answer: 'A' },
          { question: 'Q4', options: ['A', 'B', 'C', 'D'], answer: 'A' },
          { question: 'Q5', options: ['A', 'B', 'C', 'D'], answer: 'A' },
        ]);
      }, /must have exactly 4 options/i);
    });
  });

  describe('3. Sunday Non-Shaming Weekly Summary Card', () => {
    test('Produces empathetic, encouraging coaching lines and never shames low days', async () => {
      // Case A: High participation (5 days)
      const highReview = runLocalAiFallback('weekly_summary', {
        daysCompleted: 5,
        currentStreak: 5,
      });
      assert.ok(
        highReview.encouragingLine.includes('dedication') || highReview.encouragingLine.includes('streak'),
        'High review celebrates momentum'
      );

      // Case B: Zero days completed - MUST NOT SHAME
      const zeroReview = runLocalAiFallback('weekly_summary', {
        daysCompleted: 0,
        currentStreak: 0,
      });
      assert.ok(
        zeroReview.encouragingLine.toLowerCase().includes('rest') ||
        zeroReview.encouragingLine.toLowerCase().includes('momentum') ||
        zeroReview.encouragingLine.toLowerCase().includes('fresh'),
        'Zero review must encourage rest and fresh start without shaming'
      );
      assert.equal(
        zeroReview.encouragingLine.toLowerCase().includes('lazy') ||
        zeroReview.encouragingLine.toLowerCase().includes('failed') ||
        zeroReview.encouragingLine.toLowerCase().includes('disappointing'),
        false,
        'Review must never use shame words'
      );
    });

    test('Stores and retrieves weekly summary with current week boundaries', async () => {
      const { weekStart, weekEnd } = getCurrentWeekBounds();
      assert.match(weekStart, /^\d{4}-\d{2}-\d{2}$/);
      assert.match(weekEnd, /^\d{4}-\d{2}-\d{2}$/);

      const summary = await getOrGenerateWeeklySummary({
        userId: 'user_alice',
        userName: 'Alice',
        daysCompleted: 4,
        minutesStudied: 240,
        currentStreak: 4,
        longestStreak: 12,
      });

      assert.equal(summary.userId, 'user_alice');
      assert.equal(summary.daysCompleted, 4);
      assert.equal(summary.minutesStudied, 240);
      assert.equal(summary.weekStartDate, weekStart);
      assert.ok(summary.encouragingLine.length > 10);

      // Re-fetching returns cached summary for same week
      const cached = await getOrGenerateWeeklySummary({
        userId: 'user_alice',
        userName: 'Alice',
        daysCompleted: 4,
        minutesStudied: 240,
        currentStreak: 4,
        longestStreak: 12,
      });
      assert.equal(cached.id, summary.id);
    });
  });

  describe('4. Privacy & Safe Fallback Protections', () => {
    test('Guarantees marks and attendance are never leaked into buddy quiz files', () => {
      // A student's quiz only processes the chosen file content
      const chosenFileName = 'Microprocessors_Lec1.txt';
      const fileContent = '8086 microprocessor is a 16-bit processor with 16-bit ALU.';

      const fallback = runLocalAiFallback('generate_quiz', {
        fileName: chosenFileName,
        fileContent: fileContent,
      });

      assert.equal(fallback.questions.length, 5);
      // Ensure no external marks or private data were inserted
      fallback.questions.forEach((q: any) => {
        assert.equal(q.question.includes('marks'), false);
        assert.equal(q.question.includes('attendance'), false);
      });
    });
  });
});
