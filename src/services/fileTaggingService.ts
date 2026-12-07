import type { ClassItem, SyllabusSubject, FileTagPrediction } from '../types';

// Standard common academic course codes catalog for higher-ed engineering & science
const COMMON_COURSE_CATALOG: Array<{ code: string; name: string; aliases: string[] }> = [
  { code: 'EC1003', name: 'Digital Logic', aliases: ['digitallogic', 'digital logic design', 'dld', 'logic gates', 'digital systems'] },
  { code: 'CSE1001', name: 'Python Programming', aliases: ['python', 'python programming', 'py'] },
  { code: 'PHY1001', name: 'Engineering Physics', aliases: ['physics', 'phy', 'engg physics', 'applied physics'] },
  { code: 'MAT1001', name: 'Calculus and Linear Algebra', aliases: ['math', 'maths', 'mathematics', 'calculus', 'linear algebra', 'mat'] },
  { code: 'CSE2001', name: 'Data Structures and Algorithms', aliases: ['dsa', 'data structures', 'algorithms'] },
  { code: 'CSE2002', name: 'Operating Systems', aliases: ['os', 'operating systems'] },
  { code: 'CSE2003', name: 'Database Management Systems', aliases: ['dbms', 'database', 'sql'] },
  { code: 'ECE2001', name: 'Network Theory', aliases: ['network theory', 'circuits', 'signals'] },
  { code: 'CHE1001', name: 'Engineering Chemistry', aliases: ['chemistry', 'chem'] },
  { code: 'ENG1001', name: 'Technical English', aliases: ['english', 'communication'] },
];

/**
 * Split CamelCase or PascalCase strings into spaced words
 * e.g., "LogicGates" -> "Logic Gates", "BinaryTrees" -> "Binary Trees"
 */
function splitCamelCase(text: string): string {
  return text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1 $2')
    .trim();
}

/**
 * Clean and normalize text token
 */
function normalizeString(str: string): string {
  return str.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Predict subject, module, category, and topic for any uploaded file
 * based on filename first, course catalog, and syllabus topics.
 */
export function predictFileTags(
  fileName: string,
  courses: ClassItem[] = [],
  syllabi: SyllabusSubject[] = [],
  extractedText?: string
): FileTagPrediction {
  const cleanName = fileName.replace(/\.[^/.]+$/, ''); // remove extension
  const lowerName = cleanName.toLowerCase();
  const rawParts = cleanName.split(/[-_.\s]+/).filter(Boolean);

  // 1. Gather all known courses (User classes + Syllabi + Common catalog)
  const knownCourses: Array<{ code: string; name: string; aliases: string[]; isUserDefined: boolean }> = [];
  const addedCodes = new Set<string>();

  // Add from user's timetable classes
  courses.forEach((c) => {
    const code = (c.code || '').trim().toUpperCase();
    const name = (c.title || '').trim();
    if (code && !addedCodes.has(code)) {
      addedCodes.add(code);
      const nameWords = name
        .toLowerCase()
        .split(/[\s_-]+/)
        .filter((w) => w.length >= 3 && !/^(and|for|the|with|intro|introduction|engineering)$/i.test(w));
      const autoAliases = [normalizeString(name), normalizeString(code), ...nameWords.map(normalizeString)];
      if (/math|calculus|algebra/i.test(name)) autoAliases.push('math', 'maths', 'mat', 'calc');
      if (/physics/i.test(name)) autoAliases.push('physics', 'phy');
      if (/python/i.test(name)) autoAliases.push('python', 'py');
      if (/chemistry/i.test(name)) autoAliases.push('chemistry', 'chem');
      if (/logic/i.test(name)) autoAliases.push('logic', 'digitallogic', 'dld');

      knownCourses.push({
        code,
        name: name || code,
        aliases: Array.from(new Set(autoAliases)),
        isUserDefined: true,
      });
    }
  });

  // Add from user's syllabus
  syllabi.forEach((s) => {
    const code = (s.courseCode || '').trim().toUpperCase();
    const name = (s.courseName || '').trim();
    if (code && !addedCodes.has(code)) {
      addedCodes.add(code);
      const nameWords = name
        .toLowerCase()
        .split(/[\s_-]+/)
        .filter((w) => w.length >= 3 && !/^(and|for|the|with|intro|introduction|engineering)$/i.test(w));
      const autoAliases = [normalizeString(name), normalizeString(code), ...nameWords.map(normalizeString)];
      if (/math|calculus|algebra/i.test(name)) autoAliases.push('math', 'maths', 'mat', 'calc');
      if (/physics/i.test(name)) autoAliases.push('physics', 'phy');
      if (/python/i.test(name)) autoAliases.push('python', 'py');
      if (/chemistry/i.test(name)) autoAliases.push('chemistry', 'chem');
      if (/logic/i.test(name)) autoAliases.push('logic', 'digitallogic', 'dld');

      knownCourses.push({
        code,
        name: name || code,
        aliases: Array.from(new Set(autoAliases)),
        isUserDefined: true,
      });
    }
  });

  // Add from common catalog for standard matches
  COMMON_COURSE_CATALOG.forEach((item) => {
    if (!addedCodes.has(item.code.toUpperCase())) {
      const nameWords = item.name
        .toLowerCase()
        .split(/[\s_-]+/)
        .filter((w) => w.length >= 3 && !/^(and|for|the|with|intro|introduction|engineering)$/i.test(w));
      const allAliases = [
        ...item.aliases.map(normalizeString),
        ...nameWords.map(normalizeString),
        normalizeString(item.name),
        normalizeString(item.code),
      ];
      knownCourses.push({
        code: item.code,
        name: item.name,
        aliases: Array.from(new Set(allAliases)),
        isUserDefined: false,
      });
    }
  });

  // 2. Identify Course / Subject using filename FIRST
  let detectedCourseCode: string | undefined = undefined;
  let detectedCourseName: string | undefined = undefined;
  let subjectConfidence = 0.0;
  let matchedPattern = '';

  const cleanNormalized = normalizeString(cleanName);
  const normalizedParts = rawParts.map(normalizeString);

  // Pass A: Match exact course code token (e.g. "EC1003", "CSE1001", "PHY1001")
  for (const c of knownCourses) {
    const normCode = normalizeString(c.code);
    if (!normCode) continue;

    // Check if code is an isolated token or matches start of filename
    const codeRegex = new RegExp(`(^|[-_\\s])${c.code}([-_\\s]|$)`, 'i');
    const directCodeRegex = new RegExp(`\\b${c.code}\\b`, 'i');

    if (
      codeRegex.test(cleanName) ||
      directCodeRegex.test(cleanName) ||
      normalizedParts.some((p) => p === normCode) ||
      cleanNormalized.startsWith(normCode)
    ) {
      detectedCourseCode = c.code;
      detectedCourseName = c.name;
      subjectConfidence = c.isUserDefined ? 0.95 : 0.9;
      matchedPattern = 'Course Code';
      break;
    }
  }

  // Pass B: Match course name / alias (e.g. "DigitalLogic", "Python", "Physics", "Math")
  if (!detectedCourseCode) {
    for (const c of knownCourses) {
      // 1. Check full name match
      const normName = normalizeString(c.name);
      if (normName && (cleanNormalized.includes(normName) || normalizedParts.includes(normName))) {
        detectedCourseCode = c.code;
        detectedCourseName = c.name;
        subjectConfidence = c.isUserDefined ? 0.92 : 0.88;
        matchedPattern = 'Subject Name Match';
        break;
      }

      // 2. Check token match against aliases (e.g. "python", "physics", "math", "logic")
      const matchedAlias = c.aliases.find((alias) => {
        if (alias.length < 3) return false;
        // Direct part match: e.g. "python" in ["python", "module2"]
        if (normalizedParts.includes(alias)) return true;
        // Substring match in normalized name if alias has length >= 4
        if (alias.length >= 4 && cleanNormalized.includes(alias)) return true;
        return false;
      });

      if (matchedAlias) {
        detectedCourseCode = c.code;
        detectedCourseName = c.name;
        subjectConfidence = c.isUserDefined ? 0.88 : 0.85;
        matchedPattern = 'Subject Keyword Match';
        break;
      }
    }
  }

  // Pass C: Match against Syllabus module topics
  if (!detectedCourseCode) {
    for (const s of syllabi) {
      if (!s.modules) continue;
      for (const m of s.modules) {
        if (m.title && lowerName.includes(m.title.toLowerCase())) {
          detectedCourseCode = s.courseCode;
          detectedCourseName = s.courseName;
          subjectConfidence = 0.85;
          matchedPattern = 'Syllabus Module Title';
          break;
        }
        if (Array.isArray(m.topics)) {
          const matchedTopic = m.topics.find((t) => t.length > 3 && lowerName.includes(t.toLowerCase()));
          if (matchedTopic) {
            detectedCourseCode = s.courseCode;
            detectedCourseName = s.courseName;
            subjectConfidence = 0.85;
            matchedPattern = 'Syllabus Topic Match';
            break;
          }
        }
      }
      if (detectedCourseCode) break;
    }
  }

  // Fallback: If filename did not give subject, check extractedText (Requirement 4)
  if (!detectedCourseCode && extractedText && extractedText.length > 10) {
    const textSample = extractedText.slice(0, 1500).toLowerCase();
    for (const c of knownCourses) {
      if (c.code && textSample.includes(c.code.toLowerCase())) {
        detectedCourseCode = c.code;
        detectedCourseName = c.name;
        subjectConfidence = 0.72;
        matchedPattern = 'OCR / Content Extraction';
        break;
      }
      if (c.name && textSample.includes(c.name.toLowerCase())) {
        detectedCourseCode = c.code;
        detectedCourseName = c.name;
        subjectConfidence = 0.70;
        matchedPattern = 'OCR / Content Extraction';
        break;
      }
    }
  }

  // 3. Detect Module / Unit
  let detectedModule: string | undefined = undefined;
  // Match Unit 3, Module 3, Unit_3, Mod-2, Unit-2, M3, U2, Chapter 4, Module III
  const modRegex = /(?:unit|module|mod|chapter|ch|unit_)[\s_.-]*([0-9ivx]+)/i;
  const modMatch = cleanName.match(modRegex);

  if (modMatch && modMatch[1]) {
    const rawVal = modMatch[1].toUpperCase();
    const romanMap: Record<string, string> = {
      I: '1',
      II: '2',
      III: '3',
      IV: '4',
      V: '5',
      VI: '6',
      VII: '7',
      VIII: '8',
    };
    const num = romanMap[rawVal] || rawVal;
    detectedModule = `Module ${num}`;
  } else {
    // Check short forms like M3, U2, M-1, U_4 if isolated by delimiter
    const shortModMatch = cleanName.match(/(?:^|[-_.\s])([mu])[\s_.-]*([1-9])(?:$|[-_.\s])/i);
    if (shortModMatch && shortModMatch[2]) {
      detectedModule = `Module ${shortModMatch[2]}`;
    }
  }

  // 4. Detect File Category
  let fileCategory: FileTagPrediction['fileCategory'] = 'Study Material';
  let categoryDetected = false;

  if (/(?:pyq|question[\s_.-]*paper|past[\s_.-]*paper|exam[\s_.-]*paper)/i.test(lowerName)) {
    fileCategory = 'Question Paper';
    categoryDetected = true;
  } else if (/cat[\s_.-]*[123]|fat|midterm|endsem|final[\s_.-]*exam|quiz|test/i.test(lowerName)) {
    fileCategory = 'Question Paper';
    categoryDetected = true;
  } else if (/assignment|homework|hw[\s_.-]*[0-9]*|problem[\s_.-]*set|task/i.test(lowerName)) {
    fileCategory = 'Assignment';
    categoryDetected = true;
  } else if (/lab|manual|experiment|practical|code/i.test(lowerName)) {
    fileCategory = 'Lab Material';
    categoryDetected = true;
  } else if (/formula|cheat[\s_.-]*sheet|equation|quick[\s_.-]*revision/i.test(lowerName)) {
    fileCategory = 'Formula Sheet';
    categoryDetected = true;
  } else if (/syllabus|curriculum/i.test(lowerName)) {
    fileCategory = 'Syllabus';
    categoryDetected = true;
  } else if (/notes|lecture/i.test(lowerName)) {
    fileCategory = 'Notes';
    categoryDetected = true;
  } else if (/study[\s_.-]*material|handout|summary/i.test(lowerName)) {
    fileCategory = 'Study Material';
    categoryDetected = true;
  } else if (detectedModule) {
    // If a module/unit is present, default to Study Material
    fileCategory = 'Study Material';
    categoryDetected = true;
  }

  // 5. Extract Specific Topic (e.g., "LogicGates" in "EC1003_Module3_LogicGates.pdf")
  let detectedTopic: string | undefined = undefined;

  // Filter out tokens representing course code, module, category, extension
  const ignorePatterns = [
    /^(unit|module|chapter|mod|m|u)[0-9ivx]*$/i,
    /^(notes|lecture|assignment[0-9]*|cat[0-9]*|fat|pyq|exam|paper|test|hw[0-9]*|doc|pdf|txt|docx)$/i,
    /^[0-9]{4}$/, // years like 2024, 2025
  ];

  const matchedCourse = knownCourses.find(
    (c) => c.code.toUpperCase() === detectedCourseCode?.toUpperCase()
  );
  const subjectWords = new Set<string>();
  if (detectedCourseCode) {
    subjectWords.add(normalizeString(detectedCourseCode));
  }
  if (detectedCourseName) {
    detectedCourseName.toLowerCase().split(/\s+/).forEach((w) => subjectWords.add(normalizeString(w)));
  }
  if (matchedCourse) {
    matchedCourse.aliases.forEach((a) => subjectWords.add(normalizeString(a)));
  }

  const topicTokens = rawParts.filter((part) => {
    const p = part.trim();
    if (p.length < 3) return false;
    if (ignorePatterns.some((pattern) => pattern.test(p))) return false;
    if (subjectWords.has(normalizeString(p))) return false;
    return true;
  });

  if (topicTokens.length > 0) {
    const candidateTopic = topicTokens.join(' ');
    detectedTopic = splitCamelCase(candidateTopic);

    // If syllabus has matching topic, format exactly as syllabus topic
    if (detectedCourseCode) {
      const subjectSyllabus = syllabi.find(
        (s) => s.courseCode.toUpperCase() === detectedCourseCode?.toUpperCase()
      );
      if (subjectSyllabus?.modules) {
        for (const mod of subjectSyllabus.modules) {
          if (Array.isArray(mod.topics)) {
            const exactMatch = mod.topics.find(
              (t) =>
                t.toLowerCase().includes(detectedTopic!.toLowerCase()) ||
                detectedTopic!.toLowerCase().includes(t.toLowerCase())
            );
            if (exactMatch) {
              detectedTopic = exactMatch;
              if (!detectedModule && mod.title) {
                detectedModule = mod.title;
              }
              break;
            }
          }
        }
      }
    }
  }

  // If no course code was identified, do not guess a topic from generic words
  if (!detectedCourseCode) {
    detectedTopic = undefined;
  }

  // 6. Compute Final Confidence and isConfident Flag
  // If course code is detected with high subjectConfidence and either module, category, or topic is known
  let overallConfidence = subjectConfidence;
  if (detectedCourseCode) {
    if (detectedModule && categoryDetected) overallConfidence = Math.max(overallConfidence, 0.95);
    else if (detectedModule || categoryDetected) overallConfidence = Math.max(overallConfidence, 0.90);
    else overallConfidence = Math.max(overallConfidence, 0.80);
  } else {
    // If subject cannot be determined from filename or catalog, confidence is strictly low
    overallConfidence = categoryDetected ? 0.35 : 0.0;
  }

  // Strict confidence check: must have identified a subject to be confident
  const isConfident = Boolean(detectedCourseCode && overallConfidence >= 0.75);

  // 7. Generate Suggested Tags
  const tagsSet = new Set<string>();
  if (detectedCourseName) tagsSet.add(detectedCourseName);
  if (detectedCourseCode) tagsSet.add(detectedCourseCode);
  if (detectedModule) tagsSet.add(detectedModule);
  if (detectedTopic) tagsSet.add(detectedTopic);
  tagsSet.add(fileCategory);

  return {
    courseCode: detectedCourseCode,
    courseName: detectedCourseName,
    module: detectedModule,
    topic: detectedTopic,
    fileCategory,
    suggestedTags: Array.from(tagsSet).slice(0, 5),
    confidence: overallConfidence,
    isConfident,
    detectedPattern: matchedPattern
      ? `${matchedPattern}${detectedModule ? ' + ' + detectedModule : ''}${detectedTopic ? ' + ' + detectedTopic : ''}`
      : undefined,
    reason: isConfident
      ? `Identified from filename as ${detectedCourseName} (${detectedCourseCode || 'Catalog'})`
      : 'Subject could not be identified with certainty from filename.',
  };
}
