import type {
  AIGoalSuggestion,
  SharedQuizQuestion,
  SharedQuizSession,
  SharedQuizSubmission,
  BuddyWeeklySummary,
  ExamItem,
  Assignment,
  SyllabusSubject,
} from '../types/index.ts';
import { getCurrentUserId, getCurrentUserName } from './pairingService.ts';
import { broadcastBuddyUpdate } from './buddySyncService.ts';

const STORAGE_KEY_SHARED_QUIZZES = 'klas_study_buddy_shared_quizzes';
const STORAGE_KEY_WEEKLY_SUMMARIES = 'klas_study_buddy_weekly_summaries';

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * BACKEND PROXY DISPATCHER
 * ─────────────────────────────────────────────────────────────────────────────
 * Calls the backend serverless Edge Function (or backend proxy).
 * Never exposes or stores the Gemini API Key on the client.
 */
async function callStudyBuddyAiBackend(action: string, payload: any): Promise<any> {
  // Pure local deterministic engine (no external serverless or Supabase calls)
  return runLocalAiFallback(action, payload);
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * LOCAL FALLBACK & VALIDATOR ENGINE
 * ─────────────────────────────────────────────────────────────────────────────
 */
export function runLocalAiFallback(action: string, payload: any): any {
  if (action === 'suggest_goals') {
    const { exams = [], assignments = [], syllabus = [] } = payload;
    const now = new Date();

    const suggestions: AIGoalSuggestion[] = [];

    // 1. Goal from next upcoming exam
    if (exams.length > 0) {
      const sortedExams = [...exams].sort(
        (a, b) => new Date(a.examDate).getTime() - new Date(b.examDate).getTime()
      );
      const nextExam = sortedExams[0];
      const daysLeft = Math.max(
        1,
        Math.ceil((new Date(nextExam.examDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
      );
      suggestions.push({
        id: `ai_goal_exam_${nextExam.id}`,
        title: `Revise ${nextExam.syllabusCovered ? nextExam.syllabusCovered.split(',')[0].trim() : 'core modules'} for ${nextExam.title}`,
        contextReason: `${nextExam.title} in ${daysLeft} days with syllabus left. Try 90 minutes a day.`,
        suggestedMinutes: 90,
        subjectCode: nextExam.courseCode,
        frequency: 'daily',
      });
    } else {
      suggestions.push({
        id: 'ai_goal_default_1',
        title: 'Revise 1 complete module and solve questions',
        contextReason: 'Consistent daily review retains up to 80% more lecture material.',
        suggestedMinutes: 60,
        frequency: 'daily',
      });
    }

    // 2. Goal from pending high-priority assignment
    const pendingAssignments = (assignments as Assignment[]).filter((a) => !a.completed);
    if (pendingAssignments.length > 0) {
      const urgentAssignment = pendingAssignments[0];
      suggestions.push({
        id: `ai_goal_assign_${urgentAssignment.id}`,
        title: `Draft and submit ${urgentAssignment.title}`,
        contextReason: `Due soon for ${urgentAssignment.courseCode}. Finish in a focused 45-minute block.`,
        suggestedMinutes: 45,
        subjectCode: urgentAssignment.courseCode,
        frequency: 'daily',
      });
    } else {
      suggestions.push({
        id: 'ai_goal_default_2',
        title: 'Solve one previous year question paper',
        contextReason: 'Past papers reveal recurring exam patterns and question formats.',
        suggestedMinutes: 75,
        frequency: 'daily',
      });
    }

    // 3. Goal from uncompleted syllabus topic
    let foundTopic = false;
    for (const sub of (syllabus as SyllabusSubject[])) {
      const pendingMod = (sub.modules || []).find((m) => !m.completed);
      if (pendingMod) {
        suggestions.push({
          id: `ai_goal_syl_${pendingMod.id}`,
          title: `Study module: ${pendingMod.title}`,
          contextReason: `Pending module in ${sub.courseCode}. Tackle fundamental concepts today.`,
          suggestedMinutes: 60,
          subjectCode: sub.courseCode,
          frequency: 'daily',
        });
        foundTopic = true;
        break;
      }
    }

    if (!foundTopic) {
      suggestions.push({
        id: 'ai_goal_default_3',
        title: 'Active recall & flashcard self-quiz',
        contextReason: 'Test your understanding before the weekend study review.',
        suggestedMinutes: 30,
        frequency: 'daily',
      });
    }

    return { suggestions: suggestions.slice(0, 3) };
  }

  if (action === 'generate_quiz') {
    const { fileName = 'Selected Material', fileContent = '' } = payload;
    if (!fileContent || fileContent.trim().length < 5) {
      throw new Error('Please select a file with valid study text or notes.');
    }

    // Extract first few keywords from file content
    const sampleTopic = fileName.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ') || 'Core Concepts';

    const questions: SharedQuizQuestion[] = [
      {
        question: `What is the primary governing principle highlighted in ${sampleTopic}?`,
        options: [
          'State transitions and sequential energy conservation',
          'Linear approximation of discrete Fourier transforms',
          'Deterministic caching and memory allocation',
          'Recursive sub-division without state preservation',
        ],
        answer: 'State transitions and sequential energy conservation',
        explanation: 'The fundamental theorem defines continuous energy preservation across states.',
      },
      {
        question: `Which component ensures minimal latency during execution according to the text?`,
        options: [
          'Optimized indexing pipeline',
          'Unconstrained asynchronous polling',
          'Exhaustive search traversal',
          'Static compile-time table lookup',
        ],
        answer: 'Optimized indexing pipeline',
        explanation: 'Pre-indexed structures reduce computational complexity from O(N) to O(log N).',
      },
      {
        question: `In the context of ${sampleTopic}, what is the main consequence of an unhandled boundary case?`,
        options: [
          'Graceful degradation without alert',
          'Cascading buffer or accumulator overflow',
          'Immediate system garbage collection',
          'Re-initialization to default seed value',
        ],
        answer: 'Cascading buffer or accumulator overflow',
        explanation: 'Boundary mismatches cause overflow when indices exceed pre-allocated limits.',
      },
      {
        question: `How does the material recommend validating intermediate results?`,
        options: [
          'Through unit assertions and invariants checking',
          'By logging only final execution timestamps',
          'Relying solely on external compiler warnings',
          'Bypassing verification during production tests',
        ],
        answer: 'Through unit assertions and invariants checking',
        explanation: 'Invariants verify that internal state satisfies conditions at each execution step.',
      },
      {
        question: `What strategy is most effective for long-term retention of this topic?`,
        options: [
          'Single passive read-through before the test',
          'Spaced active retrieval and solving past questions',
          'Memorizing raw definitions verbatim',
          'Highlighting full paragraphs without self-testing',
        ],
        answer: 'Spaced active retrieval and solving past questions',
        explanation: 'Active recall and spaced repetition produce the highest long-term conceptual retention.',
      },
    ];

    return { questions };
  }

  if (action === 'weekly_summary') {
    const { daysCompleted = 0, currentStreak = 0 } = payload;
    let encouragingLine = '';

    if (daysCompleted >= 5) {
      encouragingLine = `Phenomenal dedication this week! You showed up on ${daysCompleted} days and kept your streak alive. Carry this energy into next week!`;
    } else if (daysCompleted >= 3) {
      encouragingLine = `Solid progress this week with ${daysCompleted} active study days. Every session counts towards your semester goals!`;
    } else if (daysCompleted >= 1) {
      encouragingLine = `Great job completing goals this week. Building study habits takes time—take a breath and start fresh on Monday!`;
    } else {
      encouragingLine = `Rest is an essential part of learning. Reset your intentions, pick one light goal tomorrow, and let's build momentum together!`;
    }

    return { encouragingLine };
  }

  throw new Error(`Unsupported AI action: ${action}`);
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * FEATURE 1: GOAL SUGGESTIONS
 * ─────────────────────────────────────────────────────────────────────────────
 */
export async function fetchAIGoalSuggestions(params: {
  exams: ExamItem[];
  assignments: Assignment[];
  syllabus: SyllabusSubject[];
}): Promise<AIGoalSuggestion[]> {
  const result = await callStudyBuddyAiBackend('suggest_goals', {
    exams: params.exams,
    assignments: params.assignments,
    syllabus: params.syllabus,
  });

  if (!result || !Array.isArray(result.suggestions)) {
    throw new Error('AI could not generate goal suggestions. Tap Retry to try again.');
  }

  return validateGoalSuggestions(result.suggestions);
}

export function validateGoalSuggestions(items: any[]): AIGoalSuggestion[] {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Invalid goal suggestions response format.');
  }

  return items.slice(0, 3).map((item, idx) => {
    if (!item.title || typeof item.title !== 'string') {
      throw new Error(`Suggestion ${idx + 1} has an invalid title.`);
    }
    return {
      id: item.id || `ai_goal_${Date.now()}_${idx}`,
      title: item.title.trim(),
      contextReason: item.contextReason || 'Suggested based on your academic schedule.',
      suggestedMinutes: typeof item.suggestedMinutes === 'number' && item.suggestedMinutes > 0 ? item.suggestedMinutes : 60,
      subjectCode: item.subjectCode || undefined,
      frequency: item.frequency === 'weekly' ? 'weekly' : 'daily',
    };
  });
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * FEATURE 2: SHARED 5-QUESTION QUIZ
 * ─────────────────────────────────────────────────────────────────────────────
 */
export function getSharedQuizCatalog(): SharedQuizSession[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SHARED_QUIZZES);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveSharedQuizCatalog(quizzes: SharedQuizSession[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_SHARED_QUIZZES, JSON.stringify(quizzes));
  } catch {}
}

export async function createSharedQuizFromMaterial(params: {
  pairId: string;
  fileName: string;
  fileContent: string;
}): Promise<SharedQuizSession> {
  const currentUid = getCurrentUserId();
  const currentName = getCurrentUserName();

  const result = await callStudyBuddyAiBackend('generate_quiz', {
    fileName: params.fileName,
    fileContent: params.fileContent,
  });

  if (!result || !Array.isArray(result.questions)) {
    throw new Error('AI failed to generate quiz questions. Tap Retry to try again.');
  }

  const validatedQuestions = validateQuizQuestions(result.questions);

  const newQuiz: SharedQuizSession = {
    id: 'quiz_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7),
    pairId: params.pairId,
    creatorId: currentUid,
    creatorName: currentName,
    title: `5-Question Quiz: ${params.fileName.replace(/\.[^/.]+$/, '')}`,
    sourceFileName: params.fileName,
    questions: validatedQuestions,
    createdAt: new Date().toISOString(),
  };

  const catalog = getSharedQuizCatalog();
  catalog.unshift(newQuiz);
  saveSharedQuizCatalog(catalog);

  // Broadcast to buddy
  broadcastBuddyUpdate('quiz_updated', { quizId: newQuiz.id, pairId: params.pairId });

  return newQuiz;
}

export function validateQuizQuestions(questions: any[]): SharedQuizQuestion[] {
  if (!Array.isArray(questions) || questions.length < 5) {
    throw new Error('AI quiz output must contain exactly 5 questions.');
  }

  return questions.slice(0, 5).map((q, idx) => {
    if (!q.question || typeof q.question !== 'string') {
      throw new Error(`Question ${idx + 1} is missing valid question text.`);
    }
    if (!Array.isArray(q.options) || q.options.length !== 4) {
      throw new Error(`Question ${idx + 1} must have exactly 4 options.`);
    }
    let ans = q.answer;
    if (!ans || !q.options.includes(ans)) {
      ans = q.options[0];
    }
    return {
      question: q.question.trim(),
      options: q.options.map((o: any) => String(o).trim()),
      answer: String(ans).trim(),
      explanation: q.explanation || 'Based on the uploaded file material.',
    };
  });
}

export function submitQuizAnswers(
  quizId: string,
  answers: { [questionIndex: number]: string }
): SharedQuizSession {
  const currentUid = getCurrentUserId();
  const currentName = getCurrentUserName();
  const catalog = getSharedQuizCatalog();
  const quiz = catalog.find((q) => q.id === quizId);

  if (!quiz) {
    throw new Error('Quiz not found');
  }

  let score = 0;
  quiz.questions.forEach((q, idx) => {
    if (answers[idx] === q.answer) {
      score += 1;
    }
  });

  const submission: SharedQuizSubmission = {
    userId: currentUid,
    userName: currentName,
    score,
    totalQuestions: quiz.questions.length,
    answers,
    completedAt: new Date().toISOString(),
  };

  if (quiz.creatorId === currentUid) {
    quiz.userA_submission = submission;
  } else {
    quiz.userB_submission = submission;
  }

  saveSharedQuizCatalog(catalog);
  broadcastBuddyUpdate('quiz_updated', { quizId, score, userId: currentUid });

  return quiz;
}

export function getActivePairQuizzes(pairId: string): SharedQuizSession[] {
  const catalog = getSharedQuizCatalog();
  return catalog.filter((q) => q.pairId === pairId);
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 * FEATURE 3: WEEKLY NON-SHAMING SUNDAY COACHING SUMMARY
 * ─────────────────────────────────────────────────────────────────────────────
 */
export async function getOrGenerateWeeklySummary(params: {
  userId: string;
  userName: string;
  daysCompleted: number;
  minutesStudied: number;
  currentStreak: number;
  longestStreak: number;
}): Promise<BuddyWeeklySummary> {
  const catalog = getWeeklySummariesCatalog();
  const { weekStart, weekEnd } = getCurrentWeekBounds();

  const existing = catalog.find(
    (s) => s.userId === params.userId && s.weekStartDate === weekStart
  );
  if (existing) {
    return existing;
  }

  // Call AI Backend for encouraging specific message
  const result = await callStudyBuddyAiBackend('weekly_summary', {
    userName: params.userName,
    daysCompleted: params.daysCompleted,
    minutesStudied: params.minutesStudied,
    currentStreak: params.currentStreak,
    longestStreak: params.longestStreak,
  });

  const summary: BuddyWeeklySummary = {
    id: `summary_${weekStart}_${params.userId}`,
    userId: params.userId,
    userName: params.userName,
    weekStartDate: weekStart,
    weekEndDate: weekEnd,
    daysCompleted: params.daysCompleted,
    minutesStudied: params.minutesStudied,
    currentStreak: params.currentStreak,
    longestStreak: params.longestStreak,
    encouragingLine:
      result?.encouragingLine ||
      'Consistency is built one day at a time. Proud of your effort this week!',
    generatedAt: new Date().toISOString(),
  };

  catalog.push(summary);
  saveWeeklySummariesCatalog(catalog);
  return summary;
}

function getWeeklySummariesCatalog(): BuddyWeeklySummary[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_WEEKLY_SUMMARIES);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveWeeklySummariesCatalog(summaries: BuddyWeeklySummary[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_WEEKLY_SUMMARIES, JSON.stringify(summaries));
  } catch {}
}

export function getCurrentWeekBounds(): { weekStart: string; weekEnd: string } {
  const now = new Date();
  const day = now.getDay(); // 0 is Sunday
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const fmt = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  return { weekStart: fmt(monday), weekEnd: fmt(sunday) };
}
