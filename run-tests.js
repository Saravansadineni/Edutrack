import { runCategorizationTests, sampleCourses } from './tests/categorizeFile.fixture.ts';
import { categorizeFile } from './src/services/fileCategorizationService.ts';

console.log('=== RUNNING CATEGORIZATION UNIT TESTS ===\n');
const results = runCategorizationTests();

let allPassed = true;
results.forEach((r) => {
  const icon = r.passed ? '✓ PASSED' : '✕ FAILED';
  console.log(`${icon}: ${r.test}`);
  console.log(`   Result: subjectId=${r.details.subjectId}, type=${r.details.type}, confidence=${r.details.confidence}\n`);
  if (!r.passed) allPassed = false;
});

if (allPassed) {
  console.log('ALL 5 UNIT TESTS PASSED SUCCESSFULLY! (100% SUCCESS)\n');
} else {
  console.error('SOME UNIT TESTS FAILED!');
  process.exit(1);
}

console.log('=== SAMPLE FILE NAMES DEMONSTRATION ===\n');
const sampleFiles = [
  'ECE1003_Module3_LogicGates.pdf',
  'Python_CAT1_2025.pdf',
  'Physics_Unit2_Notes.pdf',
  'DSA_Assignment_2.docx',
  'Calculus_Lab_Record.pdf',
  'Midterm_Exam_QuestionPaper.pdf',
  'Random_Untitled_Document.pdf',
];

const sampleCoursesExtended = [
  ...sampleCourses,
  { id: 'PHY1001', code: 'PHY1001', name: 'Engineering Physics', aliases: ['physics', 'phy'] },
  { id: 'MAT1001', code: 'MAT1001', name: 'Calculus and Linear Algebra', aliases: ['calculus', 'math'] },
];

console.table(
  sampleFiles.map((f) => {
    const res = categorizeFile(f, sampleCoursesExtended, []);
    return {
      'File Name': f,
      'Detected Subject': res.matchedCourseName || res.subjectId || 'None (Unsorted)',
      'Detected Type': res.type || 'None',
      Confidence: res.confidence,
    };
  })
);

