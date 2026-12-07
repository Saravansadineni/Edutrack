/**
 * Local Deterministic Parser & Extraction Service
 * Fast, offline, rule-based text processing for EduTrack Campus.
 *
 * Capabilities:
 * 1. File Auto-Categorisation: extracts course code & academic material type from filenames
 *    based STRICTLY on the user's own saved courses and aliases.
 * 2. Quick Add Task Parsing: extracts task title, course code, due date, and priority from natural language.
 * 3. Keyword Search: offline note/document search (embeddings return null when no on-device model is loaded).
 */

import type { FileCategoryType, Course } from '../types/index.ts';

export interface LocalCategorizationResult {
  subjectCode: string | null;
  subjectName: string | null;
  fileType: FileCategoryType | null;
  confidence: number; // 0.0 to 1.0
  confidenceLevel: 'high' | 'medium' | 'low' | 'none';
  needsUserConfirmation: boolean;
  reasoning?: string;
}

export interface QuickTaskResult {
  title: string;
  courseCode: string | null;
  dueDate: string; // ISO date string if present, or '' if no date mentioned
  dueTime?: string; // e.g. "18:00"
  priority: 'urgent' | 'high' | 'medium' | 'normal' | 'low';
  taskKind: 'assignment' | 'study';
  confidence: number; // 0.0 to 1.0
  needsUserConfirmation: boolean;
  originalSentence: string;
}

/**
 * 1. File Auto-Categorisation
 * Matches ONLY against the user's saved courses and aliases.
 * Never invents course codes (e.g. will not map "DSA" unless the user's saved courses include it).
 * Files "lab manual" as "Notes", not "Lab record".
 */
export function categorizeFileLocally(
  fileName: string,
  availableCourses: Course[] = []
): LocalCategorizationResult {
  if (!fileName || !fileName.trim()) {
    return {
      subjectCode: null,
      subjectName: null,
      fileType: null,
      confidence: 0,
      confidenceLevel: 'none',
      needsUserConfirmation: true,
      reasoning: 'Empty filename provided.',
    };
  }

  // Clean filename: remove extension and sanitize symbols
  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  const lower = withoutExt.toLowerCase();
  const tokens = lower.replace(/[-_./\\]+/g, ' ').split(/\s+/).filter(Boolean);
  const compact = lower.replace(/[^a-z0-9]/g, '');

  let matchedCourseCode: string | null = null;
  let matchedCourseName: string | null = null;
  let subjectScore = 0;
  let subjectReason = '';

  // Match ONLY against user's saved courses and their aliases
  for (const c of availableCourses) {
    const code = c.code.toUpperCase();
    const cleanCode = c.code.toLowerCase().replace(/[^a-z0-9]/g, '');

    // Exact course code in tokens
    if (tokens.includes(c.code.toLowerCase())) {
      matchedCourseCode = code;
      matchedCourseName = c.name;
      subjectScore = 0.95;
      subjectReason = `Matched saved course "${code}"`;
      break;
    }

    // Compact code match
    if (cleanCode && compact.includes(cleanCode)) {
      matchedCourseCode = code;
      matchedCourseName = c.name;
      subjectScore = 0.90;
      subjectReason = `Matched saved course code "${code}"`;
      break;
    }

    // Check course aliases saved by the user
    if (c.aliases && c.aliases.length > 0) {
      for (const alias of c.aliases) {
        const cleanAlias = alias.toLowerCase().trim();
        const compactAlias = cleanAlias.replace(/[^a-z0-9]/g, '');
        if (
          tokens.includes(cleanAlias) ||
          (cleanAlias.includes(' ') && lower.includes(cleanAlias)) ||
          (compactAlias.length >= 3 && compact.includes(compactAlias))
        ) {
          matchedCourseCode = code;
          matchedCourseName = c.name;
          subjectScore = 0.85;
          subjectReason = `Matched user alias "${alias}" for "${code}"`;
          break;
        }
      }
    }
    if (matchedCourseCode) break;
  }

  // If subject was not matched in availableCourses, do NOT invent codes.
  // Unknown subjects require user confirmation.

  // 2. Detect Material Category / Type
  let detectedType: FileCategoryType | null = null;
  let typeScore = 0;

  // RULE: "lab manual" or "manual" must be filed as "Notes", NOT "Lab record"
  if (/lab\s*manual/i.test(lower) || tokens.includes('manual')) {
    detectedType = 'Notes';
    typeScore = 0.90;
  }
  // Past paper / PYQ: paper, cat, fat, pyq, exam, midterm, final, quiz, test
  else if (
    tokens.some((w) => /^(paper|cat[123]?|fat|question|questions|pyq|exam|midterm|endsem|final|quiz|test)$/.test(w)) ||
    /(?:question\s*paper|past\s*paper|cat\s*[123]|model\s*paper)/.test(lower)
  ) {
    detectedType = 'Past paper';
    typeScore = 0.90;
  }
  // Assignment: assignment, hw, homework, task, problem set
  else if (
    tokens.some((w) => /^(assignment[0-9]*|hw[0-9]*|homework|task)$/.test(w)) ||
    /problem\s*set/.test(lower)
  ) {
    detectedType = 'Assignment';
    typeScore = 0.90;
  }
  // Lab record: lab, record, experiment, practical (excluding lab manual)
  else if (
    tokens.some((w) => /^(lab|record|experiment[0-9]*|practical|code)$/.test(w)) ||
    /lab\s*record|lab\s*report/.test(lower)
  ) {
    detectedType = 'Lab record';
    typeScore = 0.90;
  }
  // Syllabus: syllabus, curriculum
  else if (tokens.some((w) => /^(syllabus|curriculum)$/.test(w))) {
    detectedType = 'Syllabus';
    typeScore = 0.95;
  }
  // Notes: notes, module, unit, ppt, lecture, handout, summary
  else if (tokens.some((w) => /^(notes|module[0-9ivx]*|unit[0-9ivx]*|ppt|lecture|handout|summary)$/.test(w))) {
    detectedType = 'Notes';
    typeScore = 0.85;
  }

  // Calculate composite confidence score (0 to 1)
  let confidence = 0;
  let confidenceLevel: 'high' | 'medium' | 'low' | 'none' = 'none';

  if (subjectScore > 0 && typeScore > 0) {
    confidence = Math.min(0.98, subjectScore * 0.6 + typeScore * 0.4);
    confidenceLevel = confidence >= 0.8 ? 'high' : 'medium';
  } else if (subjectScore > 0) {
    confidence = subjectScore * 0.65;
    confidenceLevel = 'medium';
  } else if (typeScore > 0) {
    confidence = typeScore * 0.60;
    confidenceLevel = 'medium';
  } else {
    confidence = 0.1;
    confidenceLevel = 'none';
  }

  // Needs user confirmation if confidence is below 0.75, or subject is unknown, or type is unknown
  const needsUserConfirmation = confidence < 0.75 || !matchedCourseCode || !detectedType;

  return {
    subjectCode: matchedCourseCode,
    subjectName: matchedCourseName,
    fileType: detectedType,
    confidence: Number(confidence.toFixed(2)),
    confidenceLevel,
    needsUserConfirmation,
    reasoning:
      subjectReason ||
      (detectedType ? `Detected category: ${detectedType}` : 'Unrecognized course or type'),
  };
}

/**
 * 2. Quick Add Natural Language Task Parser
 *
 * Rules:
 * - Empty input creates no task (returns null).
 * - Matches only the user's saved courses and aliases (never invents codes).
 * - A task with no date keeps an empty due date (does NOT default to today).
 */
export function parseQuickAddTask(
  sentence: string,
  availableCourses: Course[] = [],
  referenceDate: Date = new Date()
): QuickTaskResult | null {
  const clean = (sentence || '').trim();
  if (!clean) {
    // Empty input creates no task
    return null;
  }

  let workingText = clean;
  let confidence = 0.5;

  // 1. Detect Course Code from saved user courses only
  let matchedCourseCode: string | null = null;
  const lowerText = workingText.toLowerCase();

  for (const c of availableCourses) {
    const codeUpper = c.code.toUpperCase();
    const codeRegex = new RegExp(`\\b${c.code}\\b`, 'i');
    if (codeRegex.test(workingText)) {
      matchedCourseCode = codeUpper;
      workingText = workingText.replace(codeRegex, ' ');
      confidence += 0.2;
      break;
    }

    if (c.aliases && c.aliases.length > 0) {
      let aliasMatched = false;
      for (const alias of c.aliases) {
        const aliasRegex = new RegExp(`\\b${alias.trim()}\\b`, 'i');
        if (aliasRegex.test(lowerText)) {
          matchedCourseCode = codeUpper;
          workingText = workingText.replace(aliasRegex, ' ');
          confidence += 0.2;
          aliasMatched = true;
          break;
        }
      }
      if (aliasMatched) break;
    }
  }

  // 2. Detect Priority
  let priority: 'urgent' | 'high' | 'medium' | 'normal' | 'low' = 'normal';
  if (/\b(urgent|asap|critical|immediately)\b/i.test(workingText)) {
    priority = 'urgent';
    workingText = workingText.replace(/\b(urgent|asap|critical|immediately)\b/gi, ' ');
    confidence += 0.1;
  } else if (/\b(high priority|high)\b/i.test(workingText)) {
    priority = 'high';
    workingText = workingText.replace(/\b(high priority|high)\b/gi, ' ');
    confidence += 0.08;
  } else if (/\b(medium priority|medium)\b/i.test(workingText)) {
    priority = 'medium';
    workingText = workingText.replace(/\b(medium priority|medium)\b/gi, ' ');
  } else if (/\b(low priority|low)\b/i.test(workingText)) {
    priority = 'low';
    workingText = workingText.replace(/\b(low priority|low)\b/gi, ' ');
  }

  // 3. Detect Task Kind (assignment vs study goal)
  let taskKind: 'assignment' | 'study' = 'assignment';
  if (/\b(revise|revision|study|prepare|prep|read|review)\b/i.test(workingText)) {
    taskKind = 'study';
  } else if (/\b(assignment|hw|homework|lab|report|submission|submit|project)\b/i.test(workingText)) {
    taskKind = 'assignment';
  }

  // 4. Detect Due Date & Time
  let targetDate = new Date(referenceDate.getTime());
  let timeStr = '18:00';
  let timeExplicitlyFound = false;
  let dateFound = false;

  // Extract explicit time (e.g. "6pm", "6:30 pm", "11:59 pm", "14:00")
  const timeMatch = workingText.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (timeMatch) {
    let hours = parseInt(timeMatch[1], 10);
    const mins = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
    const meridian = timeMatch[3].toLowerCase();

    if (meridian === 'pm' && hours < 12) hours += 12;
    if (meridian === 'am' && hours === 12) hours = 0;

    timeStr = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
    workingText = workingText.replace(timeMatch[0], ' ');
    timeExplicitlyFound = true;
    confidence += 0.1;
  } else {
    // 24h format e.g. "18:00" or "14:00"
    const h24Match = workingText.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (h24Match) {
      timeStr = `${h24Match[1].padStart(2, '0')}:${h24Match[2]}`;
      workingText = workingText.replace(h24Match[0], ' ');
      timeExplicitlyFound = true;
      confidence += 0.1;
    }
  }

  // Relative days: "today", "tonight", "tomorrow"
  if (/\b(today|tonight)\b/i.test(workingText)) {
    dateFound = true;
    confidence += 0.15;
    workingText = workingText.replace(/\b(today|tonight)\b/gi, ' ');
  } else if (/\btomorrow\b/i.test(workingText)) {
    targetDate.setUTCDate(targetDate.getUTCDate() + 1);
    dateFound = true;
    confidence += 0.15;
    workingText = workingText.replace(/\btomorrow\b/gi, ' ');
  } else {
    // Day of week e.g. "due Friday", "on Monday", "by next Tuesday"
    const days = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    const shortDays = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

    for (let i = 0; i < 7; i++) {
      const dayName = days[i];
      const shortName = shortDays[i];
      const dayRegex = new RegExp(`\\b(due\\s+|on\\s+|by\\s+|next\\s+)?(${dayName}|${shortName})\\b`, 'i');

      if (dayRegex.test(workingText)) {
        const currentDay = referenceDate.getUTCDay();
        let diff = (i - currentDay + 7) % 7;
        // If said on the same day (diff === 0), jump to next week's occurrence
        if (diff === 0) diff = 7;
        targetDate.setUTCDate(targetDate.getUTCDate() + diff);
        dateFound = true;
        confidence += 0.15;
        workingText = workingText.replace(dayRegex, ' ');
        break;
      }
    }
  }

  // Remove filler words left dangling
  workingText = workingText.replace(/\b(due|by|at|for|on)\b/gi, ' ');

  // Clean title
  let title = workingText.replace(/\s+/g, ' ').trim();
  if (!title || title.length < 2) {
    title = clean;
  } else {
    title = title.charAt(0).toUpperCase() + title.slice(1);
  }

  // RULE: "A task with no date keeps an empty due date. Do not default to today."
  let dueDate = '';
  let dueTime: string | undefined = undefined;

  if (dateFound) {
    const year = targetDate.getUTCFullYear();
    const month = String(targetDate.getUTCMonth() + 1).padStart(2, '0');
    const day = String(targetDate.getUTCDate()).padStart(2, '0');
    dueDate = `${year}-${month}-${day}T${timeStr}:00.000Z`;
    dueTime = timeStr;
  } else if (timeExplicitlyFound) {
    // If only a time was given with no date, keep dueDate empty and record time
    dueTime = timeStr;
  }

  const finalConfidence = Math.min(0.98, Number(confidence.toFixed(2)));
  // Needs user confirmation if confidence is low, or course is unassigned, or date is missing
  const needsUserConfirmation = finalConfidence < 0.70 || !matchedCourseCode || !dueDate;

  return {
    title,
    courseCode: matchedCourseCode,
    dueDate,
    dueTime,
    priority,
    taskKind,
    confidence: finalConfidence,
    needsUserConfirmation,
    originalSentence: clean,
  };
}

/**
 * 3. Embeddings & Semantic Search
 *
 * RULE: If no real ML model is loaded, the embedding function must return null,
 * and search must be plain keyword search without fabricated similarity numbers.
 */
export function generateLocalEmbedding(_text: string): null {
  // No on-device embedding weights are bundled
  return null;
}

export interface KeywordSearchResult {
  id: string;
  title: string;
  matchType: 'keyword-exact' | 'keyword-partial';
  engine: 'keyword-search';
}

/**
 * Note/document search using plain offline keyword matching.
 * Returns matches without fabricated cosine similarity floats.
 */
export function searchNotesLocally(
  query: string,
  notes: Array<{ id: string; title: string; content?: string }>
): KeywordSearchResult[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) return [];

  const terms = q.split(/\s+/).filter(Boolean);
  const results: KeywordSearchResult[] = [];

  for (const note of notes) {
    const titleLower = note.title.toLowerCase();
    const contentLower = (note.content || '').toLowerCase();

    if (titleLower.includes(q) || contentLower.includes(q)) {
      results.push({
        id: note.id,
        title: note.title,
        matchType: 'keyword-exact',
        engine: 'keyword-search',
      });
    } else if (terms.every((t) => titleLower.includes(t) || contentLower.includes(t))) {
      results.push({
        id: note.id,
        title: note.title,
        matchType: 'keyword-partial',
        engine: 'keyword-search',
      });
    }
  }

  return results;
}
