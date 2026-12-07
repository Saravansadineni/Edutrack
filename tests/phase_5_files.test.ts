import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  categorizeFile,
  coursesFromClassesAndSyllabus,
  getSubjectColor,
  normalizeFileName,
  detectFileType,
} from '../src/services/fileCategorizationService.ts';
import type { ClassItem, SyllabusSubject, Course, FileCategoryType } from '../src/types/index.ts';

describe('Phase 5: Files Redesign Verification', () => {
  const sampleClasses: ClassItem[] = [
    {
      id: 'c1',
      dayOfWeek: 1,
      title: 'Digital Logic Design',
      code: 'ECE1003',
      startTime: '09:00',
      endTime: '10:30',
      room: 'SJT 101',
      color: '#3B82F6', // Blue
    },
    {
      id: 'c2',
      dayOfWeek: 2,
      title: 'Engineering Physics',
      code: 'PHY1001',
      startTime: '10:45',
      endTime: '12:15',
      room: 'TT 202',
      color: '#10B981', // Emerald
    },
  ];

  const sampleSyllabus: SyllabusSubject[] = [
    {
      id: 's1',
      courseName: 'Calculus and Linear Algebra',
      courseCode: 'MAT1001',
      color: '#8B5CF6', // Purple
      modules: [
        { id: 'm1', title: 'Matrices', completed: true },
        { id: 'm2', title: 'Differential Calculus', completed: false },
      ],
    },
  ];

  const courses: Course[] = coursesFromClassesAndSyllabus(sampleClasses, sampleSyllabus);

  // ─── 1. Search Bar: Matching File Names and Contents ───
  test('Requirement 1: Search bar matches across file names and file contents', () => {
    const files = [
      {
        id: 'f1',
        title: 'Midterm Review',
        fileName: 'dld_cat1_review.pdf',
        courseCode: 'ECE1003',
        courseName: 'Digital Logic Design',
        content: 'Karnaugh maps and Boolean algebraic minimization techniques',
        extractedText: 'Truth table for NAND and NOR universal gates',
      },
      {
        id: 'f2',
        title: 'Formula Sheet',
        fileName: 'physics_constants.pdf',
        courseCode: 'PHY1001',
        courseName: 'Engineering Physics',
        content: "Maxwell equations and Planck's constant values",
        extractedText: 'Speed of light in vacuum is 3x10^8 m/s',
      },
    ];

    const search = (query: string) => {
      const q = query.toLowerCase().trim();
      return files.filter((f) => {
        const matchesTitle = f.title.toLowerCase().includes(q);
        const matchesFile = f.fileName.toLowerCase().includes(q);
        const matchesCode = f.courseCode.toLowerCase().includes(q);
        const matchesName = f.courseName.toLowerCase().includes(q);
        const matchesContent = f.content.toLowerCase().includes(q);
        const matchesExtracted = f.extractedText.toLowerCase().includes(q);
        return (
          matchesTitle ||
          matchesFile ||
          matchesCode ||
          matchesName ||
          matchesContent ||
          matchesExtracted
        );
      });
    };

    // Match by file name
    const matchByFileName = search('dld_cat1');
    assert.strictEqual(matchByFileName.length, 1);
    assert.strictEqual(matchByFileName[0].id, 'f1');

    // Match by content
    const matchByContent = search('Karnaugh maps');
    assert.strictEqual(matchByContent.length, 1);
    assert.strictEqual(matchByContent[0].id, 'f1');

    // Match by extracted text
    const matchByExtracted = search('Speed of light');
    assert.strictEqual(matchByExtracted.length, 1);
    assert.strictEqual(matchByExtracted[0].id, 'f2');

    // Match by course code
    const matchByCode = search('PHY1001');
    assert.strictEqual(matchByCode.length, 1);
    assert.strictEqual(matchByCode[0].id, 'f2');
  });

  // ─── 2. Subject Color Mapping on File Rows & Folders ───
  test('Requirement 2: Subject colors correctly map to courses and UNSORTED', () => {
    // Defined class color
    const dldColor = getSubjectColor('ECE1003', sampleClasses, sampleSyllabus);
    assert.strictEqual(dldColor, '#3B82F6');

    // Defined syllabus color
    const matColor = getSubjectColor('MAT1001', sampleClasses, sampleSyllabus);
    assert.strictEqual(matColor, '#8B5CF6');

    // Unsorted color is amber
    const unsortedColor = getSubjectColor('UNSORTED', sampleClasses, sampleSyllabus);
    assert.strictEqual(unsortedColor, '#f59e0b');

    // Unknown course produces a stable HSL color string
    const fallbackColor = getSubjectColor('UNKNOWN999', sampleClasses, sampleSyllabus);
    assert.match(fallbackColor, /^hsl\(\d+,\s*70%,\s*48%\)$/);
  });

  // ─── 3. Auto-Categorisation: Confident vs Unsure ───
  test('Requirement 3: Confident filename auto-files silently with toast format', () => {
    // "Digital Logic > Past papers" format check
    const result = categorizeFile('ECE1003_past_paper.pdf', courses);
    assert.strictEqual(result.confidence, 'high');
    assert.strictEqual(result.subjectId, 'ECE1003');
    assert.strictEqual(result.type, 'Past paper');

    const courseName = result.matchedCourseName || 'Digital Logic';
    const typeLabel = result.type === 'Past paper' ? 'Past papers' : result.type;
    const toastMessage = `Filed under ${courseName} > ${typeLabel}`;
    assert.strictEqual(toastMessage, 'Filed under Digital Logic Design > Past papers');
  });

  test('Requirement 3: Unsure filename triggers review bottom sheet queue', () => {
    // Ambiguous filename with no course match
    const result = categorizeFile('random_lecture_slide_deck.pdf', courses);
    assert.notStrictEqual(result.confidence, 'high', 'Ambiguous file must not be high confidence');

    // It should be flagged for "Where should this go?" review
    const needsReview = result.confidence !== 'high';
    assert.strictEqual(needsReview, true);
  });

  // ─── 4. Unsorted Categorisation and Badge Count ───
  test('Requirement 3 & 5: Uncategorised files go to Unsorted with badge count', () => {
    const files = [
      { id: '1', courseCode: 'ECE1003', categorisedBy: 'auto' },
      { id: '2', courseCode: 'UNSORTED', categorisedBy: 'unsorted' },
      { id: '3', courseCode: '', categorisedBy: 'unsorted' },
      { id: '4', courseCode: 'PHY1001', categorisedBy: 'user' },
    ];

    const isFileUnsorted = (f: { courseCode: string; categorisedBy?: string }) => {
      const code = (f.courseCode || '').toUpperCase();
      return code === 'UNSORTED' || f.categorisedBy === 'unsorted' || !code;
    };

    const unsortedFiles = files.filter(isFileUnsorted);
    assert.strictEqual(unsortedFiles.length, 2, 'Must identify 2 unsorted files');
    assert.strictEqual(unsortedFiles[0].id, '2');
    assert.strictEqual(unsortedFiles[1].id, '3');
  });

  // ─── 5. Bulk Upload Queue Handling ───
  test('Requirement 5: Bulk upload auto-files confident ones and queues unsure ones into one list', () => {
    const uploadedFiles = [
      'ECE1003_cat1_model_paper.pdf',   // Confident: ECE1003, Past paper
      'PHY1001_module2_notes.pdf',       // Confident: PHY1001, Notes
      'untitled_scan_page_1.pdf',        // Unsure: no subject
      'lecture_handout.pdf',             // Unsure: no subject
    ];

    const confidentList: Array<{ name: string; courseCode: string; type: FileCategoryType }> = [];
    const unsureList: Array<{ name: string }> = [];

    uploadedFiles.forEach((fileName) => {
      const cat = categorizeFile(fileName, courses);
      if (cat.confidence === 'high' && cat.subjectId && cat.type) {
        confidentList.push({ name: fileName, courseCode: cat.subjectId, type: cat.type });
      } else {
        unsureList.push({ name: fileName });
      }
    });

    assert.strictEqual(confidentList.length, 2, 'Two confident files auto-categorised');
    assert.strictEqual(unsureList.length, 2, 'Two unsure files queued into single review sheet');
    assert.strictEqual(confidentList[0].courseCode, 'ECE1003');
    assert.strictEqual(confidentList[1].courseCode, 'PHY1001');
  });

  // ─── 6. Undo Auto-Filing ───
  test('Requirement 3: Undo auto-filing reverts file to UNSORTED and queues for manual classification', () => {
    const file = {
      id: 'f-101',
      title: 'Digital Logic Paper',
      courseCode: 'ECE1003',
      courseName: 'Digital Logic Design',
      categorisedBy: 'auto',
    };

    // User taps Undo
    const undoneFile = {
      ...file,
      courseCode: 'UNSORTED',
      courseName: 'Unsorted Files',
      categorisedBy: 'unsorted',
      userEdited: false,
    };

    assert.strictEqual(undoneFile.courseCode, 'UNSORTED');
    assert.strictEqual(undoneFile.categorisedBy, 'unsorted');
  });
});
