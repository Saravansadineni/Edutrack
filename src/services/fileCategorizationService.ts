import type {
  Course,
  FileCategoryType,
  LearnedKeyword,
  CategorizeResult,
  ClassItem,
  SyllabusSubject,
} from '../types';

const LEARNED_KEYWORDS_STORAGE_KEY = 'edutrack_learned_keywords';

// Standard common academic abbreviations and aliases
const DEFAULT_COURSE_ALIASES: Record<string, string[]> = {
  ECE1003: ['dld', 'digital logic', 'digital logic design', 'logic gates', 'digital systems'],
  EC1003: ['dld', 'digital logic', 'digital logic design', 'logic gates', 'digital systems'],
  CSE2001: ['dsa', 'data structures', 'algorithms', 'data structure and algorithms'],
  CSE1001: ['python', 'py', 'python programming'],
  PHY1001: ['physics', 'phy', 'engg physics', 'applied physics'],
  MAT1001: ['math', 'maths', 'calculus', 'linear algebra', 'mat'],
  CSE2002: ['os', 'operating systems', 'operating system'],
  CSE2003: ['dbms', 'database', 'sql', 'database management'],
  ECE2001: ['circuits', 'network theory', 'signals'],
  CHE1001: ['chem', 'chemistry', 'engineering chemistry'],
  MGT1001: ['ethics', 'ethics and values', 'values', 'mgt'],
  CHY1009: ['chemistry', 'environmental studies', 'chem', 'env'],
  CSE1012: ['python', 'problem solving', 'psp'],
};

/**
 * Get the brand color for a subject by code, falling back to timetable/syllabus or stable hue
 */
export function getSubjectColor(
  code: string,
  classes?: ClassItem[],
  syllabus?: SyllabusSubject[]
): string {
  const upper = (code || '').trim().toUpperCase();
  if (upper === 'UNSORTED') return '#f59e0b'; // amber-500
  if (classes) {
    const matchingClass = classes.find((c) => (c.code || '').trim().toUpperCase() === upper);
    if (matchingClass?.color) return matchingClass.color;
  }
  if (syllabus) {
    const matchingSyllabus = syllabus.find((s) => (s.courseCode || '').trim().toUpperCase() === upper);
    if (matchingSyllabus?.color) return matchingSyllabus.color;
  }
  let hash = 0;
  for (let i = 0; i < upper.length; i++) hash = upper.charCodeAt(i) + ((hash << 5) - hash);
  const hues = [220, 260, 160, 30, 340, 190, 280, 10];
  const hue = hues[Math.abs(hash) % hues.length];
  return `hsl(${hue}, 70%, 48%)`;
}

/**
 * Normalise file name:
 * 1. Remove extension
 * 2. Convert to lowercase
 * 3. Replace _ - . and non-alphanumeric separators with spaces
 * 4. Strip standalone 4-digit years (e.g. 2024, 2025) while preserving alphanumeric codes like ece1003
 */
export function normalizeFileName(fileName: string): {
  normalized: string;
  words: string[];
  compact: string;
} {
  // Strip extension
  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  const lower = withoutExt.toLowerCase();

  // Replace _ - . and symbols with space
  const spaced = lower.replace(/[-_.\/\\]+/g, ' ');

  // Strip standalone year numbers (e.g. 2020-2035) to prevent year from skewing word match
  const strippedYears = spaced.replace(/\b(19\d{2}|20\d{2})\b/g, ' ');

  // Split into tokens
  const words = strippedYears.split(/\s+/).filter(Boolean);
  const normalized = words.join(' ');
  const compact = lower.replace(/[^a-z0-9]/g, '');

  return { normalized, words, compact };
}

/**
 * Detect file type from normalized filename words based on required keywords:
 * "notes", "module", "ppt", "paper", "cat", "fat", "question", "assignment", "lab", "record", "syllabus"
 */
export function detectFileType(normalized: string, words: string[]): FileCategoryType | null {
  // Past paper: paper, cat, fat, question, pyq, exam, midterm, final, quiz
  if (
    words.some((w) =>
      /^(paper|cat[123]?|fat|question|questions|pyq|exam|midterm|endsem|final|quiz|test)$/.test(w)
    ) ||
    /(?:question\s*paper|past\s*paper|cat\s*[123]|model\s*paper)/.test(normalized)
  ) {
    return 'Past paper';
  }

  // Assignment: assignment, hw, homework, task
  if (
    words.some((w) => /^(assignment[0-9]*|hw[0-9]*|homework|task)$/.test(w)) ||
    /problem\s*set/.test(normalized)
  ) {
    return 'Assignment';
  }

  // RULE: Lab manual or manual is classified as Notes
  if (/lab\s*manual/.test(normalized) || words.includes('manual')) {
    return 'Notes';
  }

  // Lab record: lab, record, experiment, practical
  if (words.some((w) => /^(lab|record|experiment[0-9]*|practical|code)$/.test(w))) {
    return 'Lab record';
  }

  // Syllabus: syllabus, curriculum
  if (words.some((w) => /^(syllabus|curriculum)$/.test(w))) {
    return 'Syllabus';
  }

  // Notes: notes, module, ppt, lecture, handout, summary
  if (words.some((w) => /^(notes|module[0-9ivx]*|unit[0-9ivx]*|ppt|lecture|handout|summary)$/.test(w))) {
    return 'Notes';
  }

  return null;
}

/**
 * Pure function to categorize a file based on its name, course catalog, and learned keywords.
 * Returns { subjectId, type, confidence }.
 *
 * Confidence rules:
 * - 'high': One subject clearly wins AND one type is detected.
 * - 'medium': Name matches a subject but no type, or matches a type but no subject, or multiple subjects tie.
 * - 'none': Name matches nothing.
 */
export function categorizeFile(
  fileName: string,
  courses: Course[],
  learnedKeywords: LearnedKeyword[] = []
): CategorizeResult {
  if (!fileName || fileName.trim().length === 0) {
    return { subjectId: null, type: null, confidence: 'none' };
  }

  const { normalized, words, compact } = normalizeFileName(fileName);
  const detectedType = detectFileType(normalized, words);

  // Score each course
  const scores = new Map<string, number>();
  const matchDetails = new Map<string, string[]>();

  courses.forEach((course) => {
    let score = 0;
    const reasons: string[] = [];

    const cleanCourseCode = course.code.toLowerCase().replace(/[^a-z0-9]/g, '');

    // 1. Exact course code match (Strongest match)
    // Checks if the course code is present as a word token or embedded in the compact name
    if (words.includes(course.code.toLowerCase())) {
      score += 5;
      reasons.push(`code token "${course.code}"`);
    } else if (cleanCourseCode && compact.includes(cleanCourseCode)) {
      score += 4;
      reasons.push(`code match "${course.code}"`);
    }

    // 2. Course Aliases (e.g. DLD, DSA, OS, Python, Physics)
    const aliases = (course.aliases || []).map((a) => a.toLowerCase().trim()).filter(Boolean);
    aliases.forEach((alias) => {
      const cleanAlias = alias.replace(/[^a-z0-9]/g, '');
      if (cleanAlias.length === 0) return;

      if (words.includes(alias)) {
        score += 3;
        reasons.push(`alias "${alias}"`);
      } else if (cleanAlias.length >= 3 && compact.includes(cleanAlias)) {
        score += 2;
        reasons.push(`alias match "${alias}"`);
      } else if (alias.includes(' ') && normalized.includes(alias)) {
        score += 3;
        reasons.push(`alias phrase "${alias}"`);
      }
    });

    // 3. Course name words match (length >= 3, skipping common noise words)
    const courseWords = course.name
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !/^(and|for|the|with|intro|introduction|engineering|science)$/.test(w));

    courseWords.forEach((cw) => {
      if (words.includes(cw)) {
        score += 2;
        reasons.push(`name keyword "${cw}"`);
      }
    });

    // 4. Learned keywords match (keywords previously assigned by user)
    learnedKeywords
      .filter((lk) => lk.subjectId === course.id)
      .forEach((lk) => {
        const lkNorm = lk.keyword.toLowerCase().trim();
        if (lkNorm.length >= 2 && (words.includes(lkNorm) || normalized.includes(lkNorm))) {
          score += 4;
          reasons.push(`learned keyword "${lk.keyword}"`);
        }
      });

    if (score > 0) {
      scores.set(course.id, score);
      matchDetails.set(course.id, reasons);
    }
  });

  // Evaluate scores: pick a course only when one clearly wins
  let winningCourse: Course | null = null;
  let isTied = false;

  if (scores.size > 0) {
    const sorted = Array.from(scores.entries()).sort((a, b) => b[1] - a[1]);
    const [topId, topScore] = sorted[0];

    if (sorted.length > 1 && sorted[1][1] === topScore) {
      // Multiple courses tie for the top score: ambiguous!
      isTied = true;
      winningCourse = null;
    } else {
      winningCourse = courses.find((c) => c.id === topId) || null;
    }
  }

  // Determine confidence levels:
  // - High: One subject AND one type matched clearly.
  // - Medium: One subject matched but no type, or one type matched but no subject, or subjects tied.
  // - None: Nothing matched.
  if (winningCourse && detectedType) {
    const reasons = matchDetails.get(winningCourse.id)?.join(', ') || '';
    return {
      subjectId: winningCourse.id,
      type: detectedType,
      confidence: 'high',
      matchedCourseName: winningCourse.name,
      matchedCourseCode: winningCourse.code,
      matchedReason: `Matched ${winningCourse.name} (${reasons}) and type ${detectedType}`,
    };
  }

  if (winningCourse && !detectedType) {
    return {
      subjectId: winningCourse.id,
      type: 'Other',
      confidence: 'medium',
      matchedCourseName: winningCourse.name,
      matchedCourseCode: winningCourse.code,
      matchedReason: `Matched course ${winningCourse.name}, but type was not specified`,
    };
  }

  if (!winningCourse && detectedType) {
    return {
      subjectId: null,
      type: detectedType,
      confidence: 'medium',
      matchedReason: isTied
        ? `Multiple subjects matched equally; type detected as ${detectedType}`
        : `Type detected as ${detectedType}, but subject was not identified`,
    };
  }

  if (isTied) {
    return {
      subjectId: null,
      type: null,
      confidence: 'medium',
      matchedReason: 'Multiple subjects matched equally (ambiguous)',
    };
  }

  return {
    subjectId: null,
    type: null,
    confidence: 'none',
    matchedReason: 'No matching subject or type keywords found',
  };
}

/**
 * Retrieve saved learned keywords from localStorage
 */
export function getLearnedKeywords(): LearnedKeyword[] {
  try {
    const raw = localStorage.getItem(LEARNED_KEYWORDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Save a learned keyword for a subject into localStorage
 */
export function saveLearnedKeyword(keyword: string, subjectId: string): void {
  if (!keyword || !subjectId) return;
  const clean = keyword.toLowerCase().trim();
  if (clean.length < 2) return;

  const current = getLearnedKeywords();
  // Check if already learned
  const exists = current.some((lk) => lk.keyword.toLowerCase() === clean && lk.subjectId === subjectId);
  if (!exists) {
    const updated = [...current, { keyword: clean, subjectId }];
    try {
      localStorage.setItem(LEARNED_KEYWORDS_STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {
      console.warn('Could not save learned keyword to localStorage:', e);
    }
  }
}

/**
 * Learn meaningful keywords from a user-categorized file name
 * e.g., "unit3_logic_gates.pdf" -> learns "unit3", "logic", "gates" for that subject
 */
export function learnFromFileName(fileName: string, subjectId: string): void {
  if (!fileName || !subjectId) return;
  const { words } = normalizeFileName(fileName);

  // Filter out file extensions, generic words, single letters
  const noise = /^(pdf|doc|docx|ppt|pptx|txt|notes|paper|cat|fat|exam|assignment|lab|record|syllabus|file|document)$/i;

  words.forEach((w) => {
    if (w.length >= 3 && !noise.test(w)) {
      saveLearnedKeyword(w, subjectId);
    }
  });
}

/**
 * Convert user's timetable classes and syllabus subjects into Course models with rich aliases
 */
export function coursesFromClassesAndSyllabus(
  classes: ClassItem[] = [],
  syllabus: SyllabusSubject[] = []
): Course[] {
  const map = new Map<string, Course>();

  classes.forEach((c) => {
    const code = (c.code || c.title).trim();
    if (!code) return;
    const upperCode = code.toUpperCase();
    if (!map.has(upperCode)) {
      const defaultAliases = DEFAULT_COURSE_ALIASES[upperCode] || [];
      const titleWords = c.title
        .toLowerCase()
        .split(/[\s_-]+/)
        .filter((w) => w.length >= 3 && !/^(and|for|the|with|intro|introduction|engineering)$/i.test(w));

      map.set(upperCode, {
        id: upperCode,
        code: upperCode,
        name: c.title || upperCode,
        aliases: Array.from(new Set([...defaultAliases, ...titleWords])),
      });
    }
  });

  syllabus.forEach((s) => {
    const code = (s.courseCode || s.courseName).trim();
    if (!code) return;
    const upperCode = code.toUpperCase();
    const existing = map.get(upperCode);
    const defaultAliases = DEFAULT_COURSE_ALIASES[upperCode] || [];
    const nameWords = s.courseName
      .toLowerCase()
      .split(/[\s_-]+/)
      .filter((w) => w.length >= 3 && !/^(and|for|the|with|intro|introduction|engineering)$/i.test(w));

    if (existing) {
      existing.aliases = Array.from(new Set([...existing.aliases, ...nameWords]));
      if (!existing.name || existing.name === existing.code) {
        existing.name = s.courseName;
      }
    } else {
      map.set(upperCode, {
        id: upperCode,
        code: upperCode,
        name: s.courseName || upperCode,
        aliases: Array.from(new Set([...defaultAliases, ...nameWords])),
      });
    }
  });

  // If no classes exist, populate with standard college courses so categorization works immediately
  if (map.size === 0) {
    Object.entries(DEFAULT_COURSE_ALIASES).forEach(([code, aliases]) => {
      const names: Record<string, string> = {
        ECE1003: 'Digital Logic Design',
        EC1003: 'Digital Logic Design',
        CSE2001: 'Data Structures and Algorithms',
        CSE1001: 'Python Programming',
        PHY1001: 'Engineering Physics',
        MAT1001: 'Calculus and Linear Algebra',
        CSE2002: 'Operating Systems',
        CSE2003: 'Database Management Systems',
      };
      map.set(code, {
        id: code,
        code,
        name: names[code] || code,
        aliases,
      });
    });
  }

  return Array.from(map.values());
}
