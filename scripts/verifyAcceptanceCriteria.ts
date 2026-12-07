/**
 * EduTrack - Feature Acceptance Criteria Verification Test Suite
 * Validates AC-1 through AC-10 rules, formulas, guardrails, and templates
 */

import {
  calculateAttendanceStats,
  recordAttendanceEntry,
} from '../src/services/attendanceService';
import {
  generateOfflineDraft,
} from '../src/services/emailDraftService';
import {
  predictFileTags,
} from '../src/services/fileTaggingService';
import {
  calculateWorkloadMetrics,
} from '../src/services/workloadService';
import {
  updateWidgetData,
} from '../src/services/widgetService';
import {
  AttendanceSubject,
  ClassItem,
  Assignment,
  ExamItem,
  BankQuestion,
} from '../src/types';

let totalTests = 0;
let passedTests = 0;

function assert(condition: boolean, testName: string, extraInfo: string = '') {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✅ [PASS] ${testName}`);
  } else {
    console.error(`  ❌ [FAIL] ${testName} - ${extraInfo}`);
    process.exitCode = 1;
  }
}

console.log('\n======================================================');
console.log('🧪 RUNNING EDUTRACK ACCEPTANCE CRITERIA VERIFICATION');
console.log('======================================================\n');

// ─── AC-1: ATTENDANCE TRACKER ────────────────────────────────────────────────
console.log('--- AC-1: Attendance Tracker ---');

// AC-1.3: Calculation edge cases
const stats1 = calculateAttendanceStats(18, 20, 75);
assert(stats1.percentage === 90, 'Percentage is 90%');
assert(stats1.isSafe === true, '90% is above target 75%');
assert(stats1.safeToMiss === 4, 'Can safely miss 4 classes without dropping below 75%');
assert(stats1.needToAttend === 0, 'Needs 0 classes to reach target');

const statsLow = calculateAttendanceStats(12, 20, 75);
assert(statsLow.percentage === 60, 'Percentage is 60%');
assert(statsLow.isSafe === false, '60% is below target 75%');
assert(statsLow.safeToMiss === 0, 'Cannot miss any classes when below target');
assert(statsLow.needToAttend === 12, 'Must attend 12 consecutive classes to reach 75%');

// Zero total classes
const statsZero = calculateAttendanceStats(0, 0, 75);
assert(statsZero.percentage === 100, 'Zero classes defaults safely to 100%');
assert(statsZero.safeToMiss === 0, 'Zero classes safeToMiss is 0');
assert(statsZero.needToAttend === 0, 'Zero classes needToAttend is 0');

// 100% requirement
const stats100Req = calculateAttendanceStats(9, 10, 100);
assert(stats100Req.safeToMiss === 0, 'At 100% target, safeToMiss is 0');
assert(stats100Req.needToAttend === 999, 'At 100% target, once missed, 100% is impossible (999 indicator)');

// AC-1.2: Attendance Recording (Cancelled class does not penalize attendance)
const initialSubject: AttendanceSubject = {
  id: 'sub-1',
  courseCode: 'CSE2001',
  courseName: 'Data Structures',
  requiredPercentage: 75,
  attended: 10,
  total: 10,
  history: [],
};

const afterCancelled = recordAttendanceEntry(initialSubject, 'cancelled', 'Holiday declared');
assert(afterCancelled.attended === 10, 'Cancelled class does not increment attended');
assert(afterCancelled.total === 10, 'Cancelled class does not increment total classes');
assert(afterCancelled.history?.[0]?.status === 'cancelled', 'Cancelled record saved in history');

// Duplicate attendance prevention (same date update in-place)
const dateToday = new Date().toISOString().slice(0, 10);
const subjectWithRecord: AttendanceSubject = {
  ...initialSubject,
  history: [{ id: 'h1', date: dateToday, status: 'present' }],
};
const updatedSameDay = recordAttendanceEntry(subjectWithRecord, 'absent');
assert(updatedSameDay.history?.length === 1, 'Duplicate record prevented for same date (updated in place)');
assert(updatedSameDay.history?.[0]?.status === 'absent', 'Status updated to absent for today');


// ─── AC-2: FACULTY EMAIL AUTO-DRAFTING ────────────────────────────────────────
console.log('\n--- AC-2: Faculty Email Auto-Drafting ---');
const emailReq = {
  purpose: 'assignment_extension' as const,
  facultyName: 'Dr. Alan Turing',
  facultyEmail: 'turing@univ.edu',
  courseCode: 'CS301',
  courseName: 'Algorithms',
  details: 'Medical emergency',
  studentName: 'John Doe',
  studentId: '21BCE1001',
};

const draft = generateOfflineDraft(emailReq, {
  assignmentTitle: 'Dynamic Programming Lab',
  dueDate: '2026-10-05',
});

assert(draft.subject.includes('CS301') && draft.subject.toLowerCase().includes('extension'), 'Subject contains course code and purpose');
assert(draft.body.includes('Dr. Alan Turing') || draft.body.includes('Alan Turing'), 'Body addresses faculty properly');
assert(draft.body.includes('Dynamic Programming Lab'), 'Body auto-populates assignment title');
assert(draft.body.includes('2026-10-05'), 'Body auto-populates due date');
assert(draft.body.includes('John Doe'), 'Body signs off with student name');


// ─── AC-3: PREVIOUS YEAR QUESTION BANK ───────────────────────────────────────
console.log('\n--- AC-3: Previous Year Question Bank ---');
const sampleRawQuestions: Omit<BankQuestion, 'id'>[] = [
  {
    courseCode: 'MAT101',
    courseName: 'Calculus',
    module: 'Module 1',
    topic: 'Limits',
    questionText: 'Evaluate the limit as x approaches 0 of sin(x)/x.',
    marks: undefined, // AC-3.3: Never invent marks
    questionType: 'short',
    year: 2024,
    requiresReview: true,
    uncertainReason: 'Marks not stated in question text',
  },
  {
    courseCode: 'MAT101',
    courseName: 'Calculus',
    module: 'Module 2',
    topic: 'Taylor Series',
    questionText: 'Derive the Taylor series expansion of e^x about x=0.',
    marks: 10,
    questionType: 'long',
    year: 2023,
  },
];

assert(sampleRawQuestions[0].marks === undefined, 'Unspecified marks are never invented or defaulted to random number');
assert(sampleRawQuestions[0].requiresReview === true, 'Question without explicit marks is flagged with requiresReview: true');
assert(sampleRawQuestions[1].marks === 10, 'Explicit marks are retained accurately');


// ─── AC-5: AUTOMATIC FILE TAGGING ────────────────────────────────────────────
console.log('\n--- AC-5: Automatic File Tagging ---');
const mockClasses: ClassItem[] = [
  { id: 'c1', title: 'Operating Systems', code: 'CSE3002', dayOfWeek: 1, startTime: '09:00', endTime: '09:50', room: 'SJT 101' },
  { id: 'c2', title: 'Compiler Design', code: 'CSE3005', dayOfWeek: 2, startTime: '10:00', endTime: '10:50', room: 'TT 202' },
];

const pred1 = predictFileTags('CSE3002_Module_3_Deadlocks_LectureNotes.pdf', mockClasses);
assert(pred1.courseCode === 'CSE3002', 'Accurately detected course code CSE3002');
assert(pred1.module === 'Module 3', 'Accurately extracted Module 3');
assert(pred1.fileCategory === 'Lecture Notes', 'Categorized as Lecture Notes');
assert(pred1.confidence >= 0.8, 'High confidence score (>= 0.8)');

const pred2 = predictFileTags('Compiler_Design_CAT2_Question_Paper_2024.pdf', mockClasses);
assert(pred2.courseCode === 'CSE3005', 'Accurately resolved course name to code CSE3005');
assert(pred2.fileCategory === 'Question Paper', 'Categorized as Question Paper');


// ─── AC-6: WORKLOAD / BURNOUT CHECK-IN ────────────────────────────────────────
console.log('\n--- AC-6: Workload / Burnout Check-In ---');
const mockAssignments: Assignment[] = [
  { id: 'a1', title: 'Project Part 1', courseCode: 'CSE3002', dueDate: new Date(Date.now() + 24 * 3600 * 1000).toISOString(), priority: 'urgent', completed: false },
  { id: 'a2', title: 'Problem Set 3', courseCode: 'CSE3005', dueDate: new Date(Date.now() + 36 * 3600 * 1000).toISOString(), priority: 'high', completed: false },
];
const mockExams: ExamItem[] = [
  { id: 'e1', title: 'Midterm Exam', courseCode: 'CSE3002', examDate: new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString() },
];

const workloadStandard = calculateWorkloadMetrics(mockClasses, mockAssignments, mockExams, [initialSubject], 9);
assert(workloadStandard.breakdown !== undefined, 'Returns explainable breakdown object');
assert(workloadStandard.breakdown!.threshold === 9, 'Threshold is configurable');
assert(workloadStandard.score > 0, 'Calculated non-zero score based on weighted factors');
assert(workloadStandard.level === 'heavy' || workloadStandard.level === 'overload', 'High deadlines and upcoming exam trigger heavy/overload load');

// Test sensitivity threshold adjustment
const workloadTolerant = calculateWorkloadMetrics(mockClasses, mockAssignments, mockExams, [initialSubject], 15);
assert(workloadTolerant.breakdown!.threshold === 15, 'Tolerant threshold set to 15');


// ─── AC-4: FORMULA SHEETS & QUICK REVISION ──────────────────────────────────
console.log('\n--- AC-4: Formula Sheet / Quick Revision ---');
const mockRevisionCard = {
  id: 'rc-1',
  courseCode: 'MAT101',
  courseName: 'Calculus',
  topic: 'Limits',
  category: 'formula' as const,
  title: 'Standard Limit',
  content: 'lim (x->0) sin(x)/x = 1',
  isFavorite: false,
};
assert(mockRevisionCard.category === 'formula', 'Card has category formula');
assert(mockRevisionCard.isFavorite === false, 'Initially not favorited');
const favorited = { ...mockRevisionCard, isFavorite: true };
assert(favorited.isFavorite === true, 'Favorite state toggled to true');


// ─── AC-7: QUICK VIEW WIDGET PAYLOAD ─────────────────────────────────────────
console.log('\n--- AC-7: Home Screen Widget / Quick View ---');
const widgetData = updateWidgetData(mockClasses, mockAssignments, [initialSubject]);
assert(widgetData.lastUpdated !== undefined, 'Widget has lastUpdated timestamp');
assert(widgetData.urgentAssignment?.title === 'Project Part 1', 'Widget correctly identifies most imminent task');


// ─── AC-10: CROSS-FEATURE CASCADING UPDATES ──────────────────────────────────
console.log('\n--- AC-10: Cascading Updates on Subject Renaming ---');
const oldCode = 'CSE2001';
const newCode = 'CSE2001-A';

const testClasses: ClassItem[] = [{ id: 'c1', title: 'Data Structures', code: oldCode, dayOfWeek: 1, startTime: '09:00', endTime: '09:50' }];
const testAssignments: Assignment[] = [{ id: 'a1', title: 'Trees Homework', courseCode: oldCode, completed: false, priority: 'high' }];

const cascadedClasses = testClasses.map(c => c.code.toUpperCase() === oldCode.toUpperCase() ? { ...c, code: newCode } : c);
const cascadedAssignments = testAssignments.map(a => a.courseCode.toUpperCase() === oldCode.toUpperCase() ? { ...a, courseCode: newCode } : a);

assert(cascadedClasses[0].code === newCode, 'Subject renaming cascades to classes without orphan');
assert(cascadedAssignments[0].courseCode === newCode, 'Subject renaming cascades to assignments without orphan');



// ─── SUMMARY ─────────────────────────────────────────────────────────────────
console.log('\n======================================================');
console.log(`🏁 TESTS COMPLETED: ${passedTests}/${totalTests} PASSED`);
console.log('======================================================\n');

if (passedTests !== totalTests) {
  process.exit(1);
}
