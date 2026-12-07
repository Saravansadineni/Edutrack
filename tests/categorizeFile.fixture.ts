import type { Course, LearnedKeyword } from '../src/types';
import { categorizeFile } from '../src/services/fileCategorizationService.ts';

// Sample mock courses for testing
export const sampleCourses: Course[] = [
  {
    id: 'course-dld',
    name: 'Digital Logic Design',
    code: 'ECE1003',
    aliases: ['dld', 'digital logic', 'logic gates', 'digital logic design'],
  },
  {
    id: 'course-dsa',
    name: 'Data Structures and Algorithms',
    code: 'CSE2001',
    aliases: ['dsa', 'data structures', 'algorithms'],
  },
  {
    id: 'course-os',
    name: 'Operating Systems',
    code: 'CSE2002',
    aliases: ['os', 'operating systems'],
  },
  {
    id: 'course-python',
    name: 'Python Programming',
    code: 'CSE1001',
    aliases: ['python', 'py'],
  },
];

export function runCategorizationTests() {
  const results: { test: string; passed: boolean; details: any }[] = [];

  // 1. Test: A clear match (Course code + Type)
  {
    const res = categorizeFile('ECE1003_Notes.pdf', sampleCourses, []);
    const passed =
      res.subjectId === 'course-dld' &&
      res.type === 'Notes' &&
      res.confidence === 'high';
    results.push({
      test: '1. Clear match (ECE1003_Notes.pdf)',
      passed,
      details: res,
    });
  }

  // 2. Test: Name with both a subject alias and type keyword
  {
    const res = categorizeFile('DSA_Assignment1.pdf', sampleCourses, []);
    const passed =
      res.subjectId === 'course-dsa' &&
      res.type === 'Assignment' &&
      res.confidence === 'high';
    results.push({
      test: '2. Subject alias and type (DSA_Assignment1.pdf)',
      passed,
      details: res,
    });
  }

  // 3. Test: An ambiguous name (Tied subjects or generic subject without a clear winner)
  {
    // A course code or keyword that doesn't distinguish between courses or no clear course winner
    const res = categorizeFile('Exam_Paper_Final.pdf', sampleCourses, []);
    // Has type "Past paper" but no subject!
    const passed =
      res.subjectId === null &&
      res.type === 'Past paper' &&
      res.confidence === 'medium';
    results.push({
      test: '3. Ambiguous/Unassigned subject (Exam_Paper_Final.pdf)',
      passed,
      details: res,
    });
  }

  // 4. Test: A name with no match at all
  {
    const res = categorizeFile('random_xyz_document_123.pdf', sampleCourses, []);
    const passed =
      res.subjectId === null &&
      res.type === null &&
      res.confidence === 'none';
    results.push({
      test: '4. No match (random_xyz_document_123.pdf)',
      passed,
      details: res,
    });
  }

  // 5. Test: A learned keyword match
  {
    // User previously mapped "unit3" to Digital Logic Design
    const learned: LearnedKeyword[] = [{ keyword: 'unit3', subjectId: 'course-dld' }];
    const res = categorizeFile('unit3_circuits_notes.pdf', sampleCourses, learned);
    const passed =
      res.subjectId === 'course-dld' &&
      res.type === 'Notes' &&
      res.confidence === 'high';
    results.push({
      test: '5. Learned keyword match (unit3_circuits_notes.pdf with unit3 -> course-dld)',
      passed,
      details: res,
    });
  }

  return results;
}
