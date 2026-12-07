import type {
  Assignment,
  AttendanceSubject,
  ClassItem,
  ClassNote,
  ExamItem,
  Group,
  QuestionPaper,
  SyllabusSubject,
} from '../types/index.ts';
import { GROUP_MEMBER_COLORS, GROUPS_STORAGE_KEY } from '../services/groupsStorageService.ts';
import { checkIsDebugBuild, syncWidgetWithNative } from '../services/widgetService.ts';
import { preSeedSubjectColors } from '../services/subjectColorService.ts';

function formatHHMM(totalMins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 55, totalMins));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function isoDateOffset(base: Date, dayOffset: number, hour = 17, minute = 0): string {
  const d = new Date(base);
  d.setDate(d.getDate() + dayOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function yyyyMmDdOffset(base: Date, dayOffset: number): string {
  const d = new Date(base);
  d.setDate(d.getDate() + dayOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface DemoDataset {
  classes: ClassItem[];
  attendanceSubjects: AttendanceSubject[];
  assignments: Assignment[];
  exams: ExamItem[];
  notes: ClassNote[];
  questionPapers: QuestionPaper[];
  syllabus: SyllabusSubject[];
  groups: Group[];
}

/**
 * Generates clean, 100% synthetic student demo data for debug screenshots only.
 * Contains no real student names, emails, registration IDs, or copyrighted material.
 */
export function buildDemoDataset(now: Date = new Date()): DemoDataset {
  const todayDow = now.getDay(); // 0=Sun..6=Sat
  const nowMins = now.getHours() * 60 + now.getMinutes();

  // Pick a live/upcoming slot relative to current clock (clamped between 08:00 and 21:30)
  const liveStart = Math.min(20 * 60, Math.max(8 * 60 + 30, nowMins - 15));
  const liveEnd = liveStart + 50;
  const nextStart = Math.min(21 * 60, liveEnd + 25);
  const nextEnd = nextStart + 50;

  const classes: ClassItem[] = [
    // Today's dynamic classes so "Today" hero card & "Mark present" look alive right away
    {
      id: 'demo-cls-today-1',
      dayOfWeek: todayDow,
      title: 'Data Structures & Algorithms',
      code: 'CS 201',
      startTime: formatHHMM(liveStart),
      endTime: formatHHMM(liveEnd),
      room: 'Hall A-204',
      instructor: 'Dr. R. Nair',
      classType: 'theory',
      slot: 'A1',
    },
    {
      id: 'demo-cls-today-2',
      dayOfWeek: todayDow,
      title: 'Operating Systems',
      code: 'CS 204',
      startTime: formatHHMM(nextStart),
      endTime: formatHHMM(nextEnd),
      room: 'Room B-112',
      instructor: 'Prof. K. Rao',
      classType: 'theory',
      slot: 'B1',
    },
    // Full Mon-Sat weekly schedule (avoids duplicating today's dynamic slots)
    ...(todayDow !== 1
      ? [
          {
            id: 'demo-cls-mon-1',
            dayOfWeek: 1,
            title: 'Data Structures & Algorithms',
            code: 'CS 201',
            startTime: '09:00',
            endTime: '09:50',
            room: 'Hall A-204',
            instructor: 'Dr. R. Nair',
            classType: 'theory' as const,
            slot: 'A1',
          },
          {
            id: 'demo-cls-mon-2',
            dayOfWeek: 1,
            title: 'Linear Algebra',
            code: 'MA 102',
            startTime: '11:00',
            endTime: '11:50',
            room: 'Block C-301',
            instructor: 'Dr. S. Mehta',
            classType: 'theory' as const,
            slot: 'C1',
          },
        ]
      : []),
    ...(todayDow !== 2
      ? [
          {
            id: 'demo-cls-tue-1',
            dayOfWeek: 2,
            title: 'Operating Systems',
            code: 'CS 204',
            startTime: '10:00',
            endTime: '10:50',
            room: 'Room B-112',
            instructor: 'Prof. K. Rao',
            classType: 'theory' as const,
            slot: 'B1',
          },
          {
            id: 'demo-cls-tue-2',
            dayOfWeek: 2,
            title: 'Digital Logic Lab',
            code: 'EC 105',
            startTime: '14:00',
            endTime: '15:40',
            room: 'Lab E-02',
            instructor: 'Prof. T. Das',
            classType: 'lab' as const,
            slot: 'L1',
          },
        ]
      : []),
    ...(todayDow !== 3
      ? [
          {
            id: 'demo-cls-wed-1',
            dayOfWeek: 3,
            title: 'Database Systems',
            code: 'CS 210',
            startTime: '09:00',
            endTime: '09:50',
            room: 'Hall A-108',
            instructor: 'Dr. A. Verma',
            classType: 'theory' as const,
            slot: 'D1',
          },
          {
            id: 'demo-cls-wed-2',
            dayOfWeek: 3,
            title: 'Data Structures & Algorithms',
            code: 'CS 201',
            startTime: '11:00',
            endTime: '11:50',
            room: 'Hall A-204',
            instructor: 'Dr. R. Nair',
            classType: 'theory' as const,
            slot: 'A1',
          },
        ]
      : []),
    ...(todayDow !== 4
      ? [
          {
            id: 'demo-cls-thu-1',
            dayOfWeek: 4,
            title: 'Linear Algebra',
            code: 'MA 102',
            startTime: '10:00',
            endTime: '10:50',
            room: 'Block C-301',
            instructor: 'Dr. S. Mehta',
            classType: 'theory' as const,
            slot: 'C1',
          },
          {
            id: 'demo-cls-thu-2',
            dayOfWeek: 4,
            title: 'Algorithms Lab',
            code: 'CS 201',
            startTime: '15:00',
            endTime: '16:40',
            room: 'CS Lab 3',
            instructor: 'Dr. R. Nair',
            classType: 'lab' as const,
            slot: 'L4',
          },
        ]
      : []),
    ...(todayDow !== 5
      ? [
          {
            id: 'demo-cls-fri-1',
            dayOfWeek: 5,
            title: 'Operating Systems',
            code: 'CS 204',
            startTime: '09:00',
            endTime: '09:50',
            room: 'Room B-112',
            instructor: 'Prof. K. Rao',
            classType: 'theory' as const,
            slot: 'B1',
          },
          {
            id: 'demo-cls-fri-2',
            dayOfWeek: 5,
            title: 'Database Systems',
            code: 'CS 210',
            startTime: '14:00',
            endTime: '14:50',
            room: 'Hall A-108',
            instructor: 'Dr. A. Verma',
            classType: 'theory' as const,
            slot: 'D1',
          },
        ]
      : []),
  ];

  const attendanceSubjects: AttendanceSubject[] = [
    {
      id: 'demo-att-cs204',
      courseCode: 'CS 204',
      courseName: 'Operating Systems',
      classType: 'theory',
      requiredPercentage: 75,
      attended: 11,
      total: 16,
      instructor: 'Prof. K. Rao',
      room: 'Room B-112',
      history: [
        { id: 'h1', date: yyyyMmDdOffset(now, -4), status: 'absent' },
        { id: 'h2', date: yyyyMmDdOffset(now, -2), status: 'present' },
      ],
    },
    {
      id: 'demo-att-ec105',
      courseCode: 'EC 105',
      courseName: 'Digital Logic Design',
      classType: 'lab',
      requiredPercentage: 75,
      attended: 10,
      total: 13,
      instructor: 'Prof. T. Das',
      room: 'Lab E-02',
    },
    {
      id: 'demo-att-cs201',
      courseCode: 'CS 201',
      courseName: 'Data Structures & Algorithms',
      classType: 'theory',
      requiredPercentage: 75,
      attended: 17,
      total: 20,
      instructor: 'Dr. R. Nair',
      room: 'Hall A-204',
    },
    {
      id: 'demo-att-ma102',
      courseCode: 'MA 102',
      courseName: 'Linear Algebra',
      classType: 'theory',
      requiredPercentage: 75,
      attended: 16,
      total: 18,
      instructor: 'Dr. S. Mehta',
      room: 'Block C-301',
    },
    {
      id: 'demo-att-cs210',
      courseCode: 'CS 210',
      courseName: 'Database Systems',
      classType: 'theory',
      requiredPercentage: 75,
      attended: 14,
      total: 15,
      instructor: 'Dr. A. Verma',
      room: 'Hall A-108',
    },
  ];

  const assignments: Assignment[] = [
    {
      id: 'demo-task-1',
      title: 'CPU Scheduling Simulator Report',
      courseCode: 'CS 204',
      dueDate: isoDateOffset(now, 0, 21, 0),
      priority: 'urgent',
      completed: false,
      notes: 'Compare Round Robin (q=4ms) vs SJF turnaround times.',
    },
    {
      id: 'demo-task-2',
      title: 'AVL Tree Rotations Worksheet',
      courseCode: 'CS 201',
      dueDate: isoDateOffset(now, 1, 17, 0),
      priority: 'high',
      completed: false,
    },
    {
      id: 'demo-task-3',
      title: 'ER Diagram Normalization Exercise',
      courseCode: 'CS 210',
      dueDate: isoDateOffset(now, 3, 23, 59),
      priority: 'medium',
      completed: false,
    },
    {
      id: 'demo-task-4',
      title: 'Eigenvalues Problem Set 4',
      courseCode: 'MA 102',
      dueDate: isoDateOffset(now, 5, 18, 0),
      priority: 'normal',
      completed: false,
    },
    {
      id: 'demo-task-5',
      title: 'Karnaugh Map Simplification Lab',
      courseCode: 'EC 105',
      dueDate: isoDateOffset(now, -1, 18, 0),
      priority: 'high',
      completed: true,
    },
  ];

  const exams: ExamItem[] = [
    {
      id: 'demo-exam-1',
      title: 'Midterm Assessment',
      courseCode: 'CS 201',
      examDate: isoDateOffset(now, 6, 9, 30),
      room: 'Main Auditorium',
      syllabusCovered: 'Modules 1-3: Asymptotic complexity, Trees, Heaps',
      weight: '30%',
    },
    {
      id: 'demo-exam-2',
      title: 'Quiz 2: Process Sync',
      courseCode: 'CS 204',
      examDate: isoDateOffset(now, 11, 11, 0),
      room: 'Room B-112',
      syllabusCovered: 'Semaphores, Deadlocks, Banker Algorithm',
      weight: '15%',
    },
  ];

  const notes: ClassNote[] = [
    {
      id: 'demo-note-1',
      courseCode: 'CS 201',
      courseName: 'Data Structures & Algorithms',
      title: 'CS201_Trees_and_Graphs_Summary.pdf',
      content:
        'Balanced BSTs guarantee O(log n) search and insert. Dijkstra uses a min-heap for non-negative edge weights.',
      extractedText:
        'AVL rotation cases: LL, RR, LR, RL. BFS finds shortest path in unweighted graphs in O(V + E).',
      date: yyyyMmDdOffset(now, -2),
      starred: true,
      fileName: 'CS201_Trees_and_Graphs_Summary.pdf',
      fileType: 'pdf',
      fileSize: '420 KB',
      category: 'Notes',
      type: 'Notes',
      subjectId: 'CS 201',
    },
    {
      id: 'demo-note-2',
      courseCode: 'CS 204',
      courseName: 'Operating Systems',
      title: 'OS_Deadlock_Notes.md',
      content:
        'Coffman conditions: Mutual exclusion, Hold and wait, No preemption, Circular wait.',
      extractedText:
        'Break any one of the four Coffman conditions to prevent deadlocks safely.',
      date: yyyyMmDdOffset(now, -1),
      starred: false,
      fileName: 'OS_Deadlock_Notes.md',
      fileType: 'text',
      fileSize: '18 KB',
      category: 'Notes',
      type: 'Notes',
      subjectId: 'CS 204',
    },
    {
      id: 'demo-note-3',
      courseCode: 'MA 102',
      courseName: 'Linear Algebra',
      title: 'MA102_Eigenvalues_Cheatsheet.pdf',
      content: 'Characteristic polynomial det(A - lambda I) = 0; trace equals sum of eigenvalues.',
      date: yyyyMmDdOffset(now, -3),
      starred: true,
      fileName: 'MA102_Eigenvalues_Cheatsheet.pdf',
      fileType: 'pdf',
      fileSize: '310 KB',
      category: 'Notes',
      type: 'Notes',
      subjectId: 'MA 102',
    },
  ];

  const questionPapers: QuestionPaper[] = [
    {
      id: 'demo-pyq-1',
      courseCode: 'CS 201',
      courseName: 'Data Structures & Algorithms',
      title: 'CS201_Midterm_Sample_Paper.pdf',
      examType: 'midterm',
      year: 2025,
      topics: 'Recursion, Heaps, AVL Trees, Graph Traversals',
      fileName: 'CS201_Midterm_Sample_Paper.pdf',
      fileType: 'pdf',
      fileSize: '580 KB',
      hasSolutions: true,
      date: yyyyMmDdOffset(now, -5),
    },
  ];

  const syllabus: SyllabusSubject[] = [
    {
      id: 'demo-syl-cs201',
      courseName: 'Data Structures & Algorithms',
      courseCode: 'CS 201',
      color: '#5B8DEF',
      modules: [
        { id: 'm1', title: 'Asymptotic Analysis & Arrays', completed: true },
        { id: 'm2', title: 'Trees, AVL & Heaps', completed: true },
        { id: 'm3', title: 'Graphs & Shortest Paths', completed: false },
      ],
    },
  ];

  const ts = now.toISOString();
  const groups: Group[] = [
    {
      id: 'demo-grp-1',
      name: 'Project Team Alpha',
      members: [
        {
          id: 'demo-mem-you',
          displayName: 'You',
          color: GROUP_MEMBER_COLORS[0],
          updatedAt: ts,
          busy: [
            { day: 'Mon', start: '09:00', end: '09:50', label: 'CS 201' },
            { day: 'Mon', start: '11:00', end: '11:50', label: 'MA 102' },
            { day: 'Tue', start: '10:00', end: '10:50', label: 'CS 204' },
            { day: 'Tue', start: '14:00', end: '15:40', label: 'EC 105' },
            { day: 'Wed', start: '09:00', end: '09:50', label: 'CS 210' },
            { day: 'Thu', start: '10:00', end: '10:50', label: 'MA 102' },
            { day: 'Fri', start: '09:00', end: '09:50', label: 'CS 204' },
          ],
        },
        {
          id: 'demo-mem-maya',
          displayName: 'Maya',
          color: GROUP_MEMBER_COLORS[1],
          updatedAt: ts,
          busy: [
            { day: 'Mon', start: '10:00', end: '11:30' },
            { day: 'Tue', start: '09:00', end: '10:30' },
            { day: 'Wed', start: '14:00', end: '15:30' },
            { day: 'Thu', start: '11:00', end: '12:30' },
            { day: 'Fri', start: '10:00', end: '11:30' },
          ],
        },
        {
          id: 'demo-mem-sam',
          displayName: 'Sam',
          color: GROUP_MEMBER_COLORS[2],
          updatedAt: ts,
          busy: [
            { day: 'Mon', start: '08:30', end: '10:00' },
            { day: 'Tue', start: '11:00', end: '12:30' },
            { day: 'Wed', start: '10:00', end: '11:30' },
            { day: 'Thu', start: '14:00', end: '16:00' },
            { day: 'Fri', start: '15:00', end: '16:30' },
          ],
        },
        {
          id: 'demo-mem-priya',
          displayName: 'Priya',
          color: GROUP_MEMBER_COLORS[3],
          updatedAt: ts,
          busy: [
            { day: 'Mon', start: '14:00', end: '15:30' },
            { day: 'Tue', start: '13:00', end: '14:30' },
            { day: 'Wed', start: '11:00', end: '12:00' },
            { day: 'Fri', start: '11:30', end: '13:00' },
          ],
        },
      ],
    },
  ];

  return {
    classes,
    attendanceSubjects,
    assignments,
    exams,
    notes,
    questionPapers,
    syllabus,
    groups,
  };
}

/**
 * Populates localStorage + native widget bridge with synthetic demo data.
 * Intended strictly for debug/developer screenshot sessions.
 */
export async function applyDemoDataset(now: Date = new Date()): Promise<void> {
  const data = buildDemoDataset(now);

  localStorage.setItem('klas_data_version', 'wipe_all_preloaded_v6');
  localStorage.setItem('klas_classes', JSON.stringify(data.classes));
  localStorage.setItem('klas_attendance_subjects', JSON.stringify(data.attendanceSubjects));
  localStorage.setItem('klas_assignments', JSON.stringify(data.assignments));
  localStorage.setItem('klas_exams', JSON.stringify(data.exams));
  localStorage.setItem('klas_notes', JSON.stringify(data.notes));
  localStorage.setItem('klas_papers', JSON.stringify(data.questionPapers));
  localStorage.setItem('klas_syllabus', JSON.stringify(data.syllabus));
  localStorage.setItem(GROUPS_STORAGE_KEY, JSON.stringify(data.groups));

  // Ensure first-run login/onboarding modals stay skipped in demo state
  localStorage.setItem('klas_onboarding_completed', 'true');
  localStorage.setItem('edutrack_login_choice_made', 'true');
  localStorage.setItem('loginPromptShown', 'true');
  localStorage.setItem('skipped', 'true');
  localStorage.setItem('edutrack_login_skipped', 'true');

  try {
    const { Preferences } = await import('@capacitor/preferences');
    await Promise.all([
      Preferences.set({ key: 'edutrack_login_choice_made', value: 'true' }),
      Preferences.set({ key: 'loginPromptShown', value: 'true' }),
      Preferences.set({ key: 'skipped', value: 'true' }),
      Preferences.set({ key: 'edutrack_login_skipped', value: 'true' }),
    ]);
  } catch {}

  preSeedSubjectColors(['CS 201', 'CS 204', 'MA 102', 'EC 105', 'CS 210']);
  await syncWidgetWithNative(data.classes, data.attendanceSubjects);
}

export { checkIsDebugBuild };
