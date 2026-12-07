import {
  ClassItem,
  Assignment,
  ExamItem,
  SyllabusSubject,
  AlarmSettings,
  ClassNote,
  QuestionPaper,
  AttendanceSubject,
  BankQuestion,
  RevisionCard,
  Semester,
  Mark,
  CourseWeightage,
  StudyTask,
  StudySession,
  CalendarEvent,
  RecentAccess,
} from '../types';

export const INITIAL_CLASSES: ClassItem[] = [];

export const INITIAL_ASSIGNMENTS: Assignment[] = [];

export const INITIAL_EXAMS: ExamItem[] = [];

export const INITIAL_SYLLABUS: SyllabusSubject[] = [];

export const INITIAL_SETTINGS: AlarmSettings = {
  leadMinutes: 10,
  soundEnabled: true,
  soundTone: 'chime',
  vibrationEnabled: true,
  hapticOnCompletion: true,
  notificationsEnabled: true,
  notificationTypes: {
    class_reminder: true,
    assignment_due: true,
    attendance: true,
    buddy_nudge: true,
    streak_risk: true,
  },
  quietHoursStart: '22:00',
  quietHoursEnd: '07:00',
  volume: 0.8,
  apiKey: '',
  userName: '',
};

export const INITIAL_NOTES: ClassNote[] = [];

export const INITIAL_QUESTION_PAPERS: QuestionPaper[] = [];

export const INITIAL_ATTENDANCE_SUBJECTS: AttendanceSubject[] = [];

export const INITIAL_BANK_QUESTIONS: BankQuestion[] = [];

export const INITIAL_REVISION_CARDS: RevisionCard[] = [];

export const INITIAL_SEMESTERS: Semester[] = [];

export const INITIAL_MARKS: Mark[] = [];

export const INITIAL_COURSE_WEIGHTAGES: CourseWeightage[] = [];

export const INITIAL_STUDY_TASKS: StudyTask[] = [];

export const INITIAL_STUDY_SESSIONS: StudySession[] = [];

export const INITIAL_CALENDAR_EVENTS: CalendarEvent[] = [];

export const INITIAL_RECENT_ACCESS: RecentAccess[] = [];
