export interface SyncableItem {
  createdAt?: string | number;
  updatedAt?: string | number;
  deletedAt?: string | null;
}

export interface ClassItem extends SyncableItem {
  id: string;
  dayOfWeek: number; // 0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday
  title: string;
  code: string;
  startTime: string; // "09:00" 24-hr format
  endTime: string;   // "10:30" 24-hr format
  room: string;
  instructor?: string;
  classType: 'theory' | 'lab';
  slot?: string;
  color?: string; // hex or badge color
  notes?: string;
  attendancePresent?: number;
  attendanceTotal?: number;
}

export interface Assignment extends SyncableItem {
  id: string;
  title: string;
  courseCode: string;
  dueDate: string; // ISO or YYYY-MM-DDTHH:mm
  priority: 'urgent' | 'high' | 'medium' | 'normal' | 'low';
  completed: boolean;
  notes?: string;
  subtasks?: { id: string; text: string; completed: boolean }[];
}

export interface ExamItem extends SyncableItem {
  id: string;
  title: string;
  courseCode: string;
  examDate: string; // ISO string or YYYY-MM-DDTHH:mm
  room: string;
  syllabusCovered: string;
  weight?: string;
}

export interface SyllabusModule {
  id: string;
  title: string;
  completed: boolean;
  topics?: string[];
}

export interface SyllabusSubject extends SyncableItem {
  id: string;
  courseName: string;
  courseCode: string;
  color: string;
  modules: SyllabusModule[];
}

export interface AlarmSettings {
  leadMinutes: number; // 5, 10, 15, 30, custom minutes before class
  soundEnabled: boolean;
  soundTone: 'chime' | 'bell' | 'radar' | 'digital';
  vibrationEnabled: boolean;
  /** Haptic feedback specifically on task / goal completion (separate from alarm vibration) */
  hapticOnCompletion: boolean;
  notificationsEnabled: boolean;
  /** Per-type notification toggles */
  notificationTypes: {
    class_reminder: boolean;
    assignment_due: boolean;
    attendance: boolean;
    buddy_nudge: boolean;
    streak_risk: boolean;
  };
  /** Quiet hours start — "HH:MM" 24-hr, e.g. "22:00" */
  quietHoursStart: string;
  /** Quiet hours end — "HH:MM" 24-hr, e.g. "07:00" */
  quietHoursEnd: string;
  volume: number; // 0.1 to 1.0
  apiKey?: string;
  customLeadMinutes?: number; // for custom input
  userName?: string;
}

export interface ClassNote extends SyncableItem {
  id: string;
  courseCode: string;
  courseName: string;
  title: string;
  content: string; // text content OR empty if file-based
  date: string; // YYYY-MM-DD
  starred: boolean;
  tags?: string[];
  // File attachment support
  fileName?: string;
  fileType?: 'pdf' | 'doc' | 'docx' | 'ppt' | 'pptx' | 'text' | 'image';
  fileSize?: string;
  fileDataUrl?: string; // base64 data URL
  extractedText?: string; // plain text extracted from uploaded file for AI access
  filePath?: string;
  localUri?: string;
  subjectId?: string;
  category?: string;
  type?: FileCategoryType;
  categorisedBy?: CategorisedBy;
  module?: string;
  topic?: string;
  isAutoClassified?: boolean;
  classificationConfidence?: number;
  userEdited?: boolean;
  isDataMissing?: boolean;
  createdAt?: number;
  updatedAt?: string | number;
}

export interface QuestionPaper extends SyncableItem {
  id: string;
  courseCode: string;
  courseName: string;
  title: string;
  examType: 'midterm' | 'final' | 'quiz' | 'pyq';
  year: number;
  topics?: string;
  fileUrl?: string; // base64 data URL
  fileName?: string;
  fileSize?: string;
  fileType?: 'pdf' | 'doc' | 'docx' | 'ppt' | 'pptx' | 'image' | 'text';
  hasSolutions: boolean;
  notes?: string;
  extractedText?: string;
  date?: string; // YYYY-MM-DD
  filePath?: string;
  localUri?: string;
  subjectId?: string;
  category?: string;
  type?: FileCategoryType;
  categorisedBy?: CategorisedBy;
  module?: string;
  topic?: string;
  isAutoClassified?: boolean;
  classificationConfidence?: number;
  userEdited?: boolean;
  isDataMissing?: boolean;
  createdAt?: number;
  updatedAt?: string | number;
}

export interface DoubtQuizItem {
  question: string;
  options: string[];
  answer: string;
  explanation: string;
}

export interface DoubtFlashcardItem {
  term: string;
  definition: string;
}

export interface DoubtStudyPlanItem {
  dayOrPhase: string;
  topics: string[];
  durationHours: number;
  tip: string;
}

export interface ActionConfirmationCard {
  status: 'executed' | 'failed';
  actionName: string;
  summary: string;
  targetTab: 'tasks' | 'schedule' | 'calendar' | 'goals';
  buttonText: string;
  details?: Record<string, any>;
}

export interface DoubtMessage {
  id: string;
  role: 'user' | 'ai';
  content: string;
  timestamp: string;
  isLoading?: boolean;
  sources?: string[]; // cited primary sources from user notes/syllabus
  isGeneralKnowledge?: boolean;
  retryQuery?: string;
  sourceChips?: Array<{ fileName: string; pageOrSection?: string; fileId?: string; courseCode?: string }>;
  quizData?: DoubtQuizItem[];
  flashcardData?: DoubtFlashcardItem[];
  studyPlanData?: DoubtStudyPlanItem[];
  followUpActions?: Array<'flashcards' | 'tasks' | 'notes'>;
  showUploadPrompt?: boolean;
  actionCard?: ActionConfirmationCard;
}

// ─── 1. Attendance Management ────────────────────────────────────────────────
export interface AttendanceHistoryEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  status: 'present' | 'absent' | 'cancelled';
  note?: string;
  classId?: string; // Unique class session ID
  sessionSlot?: string; // e.g. "09:00 - 09:50" or "Theory / Lab"
}

export interface AttendanceSubject extends SyncableItem {
  id: string;
  courseCode: string;
  courseName: string;
  classType?: 'theory' | 'lab';
  requiredPercentage: number; // 0 to 100
  attended: number;
  total: number;
  history?: AttendanceHistoryEntry[];
  instructor?: string;
  room?: string;
}

// ─── 2. Question Bank ────────────────────────────────────────────────────────
export interface BankQuestion extends SyncableItem {
  id: string;
  paperId?: string;
  courseCode: string;
  courseName: string;
  module: string; // e.g. "Module 1" or "Unit 2"
  topic: string;
  questionText: string;
  marks?: number;
  questionType: 'short' | 'long' | 'numerical' | 'mcq' | 'derivation' | 'conceptual';
  year: number;
  difficulty?: 'easy' | 'medium' | 'hard';
  examType?: 'midterm' | 'final' | 'quiz' | 'pyq';
  solutionText?: string;
  tags?: string[];
  requiresReview?: boolean; // AC-3.3: Marked for review when metadata or marks are uncertain
  uncertainReason?: string;
}


// ─── 3. Formula Sheets / Quick Revision ──────────────────────────────────────
export interface RevisionCard extends SyncableItem {
  id: string;
  courseCode: string;
  courseName: string;
  topic: string;
  category: 'formula' | 'definition' | 'concept' | 'rule' | 'shortcut';
  title: string;
  content: string; // mathematical formula or definition body
  exampleOrNotes?: string;
  isFavorite: boolean;
  lastViewedAt?: number;
  tags?: string[];
}

// ─── 4. Auto-Draft Email ─────────────────────────────────────────────────────
export type EmailPurpose =
  | 'leave_request'
  | 'assignment_extension'
  | 'attendance_issue'
  | 'missed_class'
  | 'meeting_help'
  | 'general_academic';

export interface EmailDraftRequest {
  purpose: EmailPurpose;
  facultyName: string;
  facultyEmail?: string;
  courseCode: string;
  courseName: string;
  details: string; // date, assignment name, reason
  studentName?: string;
  studentId?: string;
}

export interface EmailDraft {
  subject: string;
  body: string;
}

// ─── 5. Workload / Burnout Check-In ──────────────────────────────────────────
export type WorkloadLevel = 'light' | 'moderate' | 'heavy' | 'overload';

export interface WorkloadSuggestion {
  id: string;
  title: string;
  description: string;
  type: 'reschedule' | 'break_down' | 'rest_gap' | 'early_start';
  actionableContext?: string;
}

export interface WorkloadBreakdown {
  classesPoints: number;
  deadlinesPoints: number;
  examsPoints: number;
  attendancePoints: number;
  totalScore: number;
  threshold: number;
  formula: string;
}

export interface WorkloadMetrics {
  level: WorkloadLevel;
  score: number; // 0 to 20
  classesThisWeek: number;
  classesToday: number;
  urgentAssignmentsCount: number;
  upcomingExamsCount: number;
  attendanceWarningCount: number;
  suggestions: WorkloadSuggestion[];
  breakdown?: WorkloadBreakdown;
}

// ─── 6. Automatic File Categorization ─────────────────────────────────────────
export type FileCategoryType =
  | 'Notes'
  | 'Past paper'
  | 'Assignment'
  | 'Lab record'
  | 'Syllabus'
  | 'Other';

export interface Course {
  id: string;
  name: string;
  code: string;
  aliases: string[];
}

export interface LearnedKeyword {
  keyword: string;
  subjectId: string;
}

export type CategorisedBy = 'auto' | 'user' | 'unsorted';

export interface CategorizeResult {
  subjectId: string | null;
  type: FileCategoryType | null;
  confidence: 'high' | 'medium' | 'none';
  matchedCourseName?: string;
  matchedCourseCode?: string;
  matchedReason?: string;
}

export interface FileItem {
  id: string;
  name: string;
  subjectId: string | null;
  type: FileCategoryType | null;
  categorisedBy: CategorisedBy;
  uploadedAt: number;
}

export interface FileTagPrediction {
  courseCode?: string;
  courseName?: string;
  module?: string; // e.g. "Module 3"
  topic?: string;  // e.g. "Logic Gates"
  fileCategory: 'Lecture Notes' | 'Question Paper' | 'Formula Sheet' | 'Assignment' | 'Lab Material' | 'Study Material' | 'Syllabus' | 'Notes' | 'General';
  suggestedTags: string[];
  confidence: number;
  isConfident: boolean;
  detectedPattern?: string;
  reason?: string;
}

// ─── 7. Semester ─────────────────────────────────────────────────────────────
export interface Semester {
  id: string;
  name: string;
  startDate?: string;
  endDate?: string;
  isActive: boolean;
  createdAt: number;
  updatedAt?: string | number;
}

// ─── 8. Marks / Grade Tracker ────────────────────────────────────────────────
export type AssessmentType = 'cat' | 'midterm' | 'endsem' | 'lab' | 'quiz' | 'assignment' | 'internal' | 'project' | 'other';

export interface Mark extends SyncableItem {
  id: string;
  courseCode: string;
  courseName: string;
  assessmentType: AssessmentType;
  assessmentName: string;
  marksObtained: number;
  totalMarks: number;
  weightagePercent?: number;
  date?: string;
  examId?: string;
  notes?: string;
  createdAt: number;
  updatedAt?: string | number;
}

export interface WeightageComponent {
  assessmentType: AssessmentType;
  label: string;
  weightPercent: number;
}

export interface CourseWeightage extends SyncableItem {
  id: string;
  courseCode: string;
  courseName: string;
  components: WeightageComponent[];
  createdAt: number;
  updatedAt?: string | number;
}

// ─── 9. Study Planner ────────────────────────────────────────────────────────
export type StudyTaskStatus = 'not_started' | 'in_progress' | 'completed' | 'skipped';
export type StudyTaskPriority = 'high' | 'medium' | 'low';

export interface StudyTask extends SyncableItem {
  id: string;
  title: string;
  courseCode: string;
  courseName: string;
  topic?: string;
  estimatedMinutes: number;
  dueDate?: string;
  priority: StudyTaskPriority;
  status: StudyTaskStatus;
  relatedExamId?: string;
  relatedAssignmentId?: string;
  notes?: string;
  createdAt: number;
  updatedAt?: string | number;
}

// ─── 10. Focus / Study Session ───────────────────────────────────────────────
export interface StudySession extends SyncableItem {
  id: string;
  courseCode: string;
  courseName: string;
  topic?: string;
  startTime: string;
  endTime?: string;
  durationMinutes: number;
  studyTaskId?: string;
  notes?: string;
  createdAt: number;
}

// ─── 11. Academic Calendar ───────────────────────────────────────────────────
export type CalendarEventType = 'class' | 'assignment' | 'exam' | 'study_task' | 'college_event' | 'deadline' | 'custom';

export interface CalendarEvent extends SyncableItem {
  id: string;
  title: string;
  type: CalendarEventType;
  date: string;
  startTime?: string;
  endTime?: string;
  courseCode?: string;
  description?: string;
  createdAt: number;
  updatedAt?: string | number;
}

// ─── 12. Recently Used / Continue Studying ───────────────────────────────────
export type RecentEntityType = 'note' | 'topic' | 'file' | 'question' | 'revision_card' | 'study_task' | 'assignment' | 'exam';

export interface RecentAccess {
  id: string;
  entityType: RecentEntityType;
  entityId: string;
  title: string;
  subtitle?: string;
  courseCode?: string;
  accessedAt: number;
}

// ─── 13. Study Buddy & Goals ────────────────────────────────────────────────
export type GoalFrequency = 'daily' | 'weekly';

export interface Goal {
  id: string;
  owner_id?: string;
  pair_id?: string | null;
  title: string;
  subject_id?: string | null;
  frequency: GoalFrequency;
  target_minutes?: number | null;
  reminder_time?: string | null;
  created_at: string;
  archived: boolean;
}

export interface GoalLog {
  id: string;
  goal_id: string;
  user_id?: string;
  date: string; // YYYY-MM-DD
  done: boolean;
  minutes: number;
  created_at: string;
}

export interface GoalTemplate {
  id: string;
  title: string;
  target_minutes?: number | null;
  frequency: GoalFrequency;
  iconName?: string;
  description?: string;
}

export type TabType =
  | 'home'
  | 'classes'
  | 'schedule'
  | 'tasks'
  | 'notes'
  | 'alerts'
  | 'doubt'
  | 'import'
  | 'attendance'
  | 'revision'
  | 'questions'
  | 'today'
  | 'timetable'
  | 'email'
  | 'command'
  | 'exams'
  | 'study'
  | 'calendar'
  | 'marks'
  | 'progress'
  | 'search'
  | 'focus'
  | 'backup'
  | 'syllabus'
  | 'goals'
  | 'study-buddy';

// ─── 10. Study Buddy Reminders & Push Nudges (Step 7) ────────────────────────
export type BuddyNotificationType =
  | 'goal_finished'       // "[Name] just finished a goal"
  | 'streak_waiting'      // "[Name] is waiting for you to keep the shared streak"
  | 'streak_at_risk'      // "Your shared streak is at risk"
  | 'manual_nudge';       // "[Name] sent you a study nudge!"

export interface BuddyNotificationSettings {
  // Master switches
  personalRemindersEnabled: boolean; // Local notifications at goal's reminder time
  buddyPushEnabled: boolean;

  // Specific notification type toggles
  notifyGoalFinished: boolean; // "[Name] just finished a goal"
  notifyStreakWaiting: boolean; // "[Name] is waiting for you to keep the shared streak"
  notifyStreakAtRisk: boolean;  // "Your shared streak is at risk" (sent in evening)
  notifyManualNudge: boolean;   // Manual buddy nudges

  // Anti-spam & quiet hours
  quietHoursEnabled: boolean;
  quietHoursStart: string; // "22:00" (10 PM)
  quietHoursEnd: string;   // "07:00" (7 AM)
  maxDailyNotifications: number; // default: 3

  // Temporary mute
  mutedUntilDate: string | null; // e.g. "2026-10-04" for "Mute buddy for today"
}

export interface DevicePushToken {
  user_id: string;
  token: string;
  platform: 'android' | 'ios' | 'web';
  updated_at: string;
}

// ─── 11. Study Buddy Privacy, Unlinking & Blocking (Step 8) ──────────────────
export interface BuddyPrivacySettings {
  shareGoalCompletionAndStreak: boolean; // default: true
  shareStudyMinutes: boolean;            // default: false
  // Never shared: marks, attendance, files, notes, AI doubts (strictly isolated)
}

export interface BlockedBuddy {
  blocked_user_id: string;
  blocked_by: string;
  blocked_at: string;
  reason?: string;
}

// ─── 12. Study Buddy AI Features (Step 10) ──────────────────────────────────
export interface AIGoalSuggestion {
  id: string;
  title: string;
  contextReason: string; // e.g. "CAT-1 in 8 days with 3 modules left"
  suggestedMinutes: number; // e.g. 90
  subjectCode?: string;
  frequency: 'daily' | 'weekly';
}

export interface SharedQuizQuestion {
  question: string;
  options: string[]; // exactly 4 options
  answer: string;    // matching one of the options
  explanation: string;
}

export interface SharedQuizSubmission {
  userId: string;
  userName: string;
  score: number;
  totalQuestions: number;
  answers: { [questionIndex: number]: string };
  completedAt: string;
}

export interface SharedQuizSession {
  id: string;
  pairId: string;
  creatorId: string;
  creatorName: string;
  title: string;
  sourceFileName?: string;
  questions: SharedQuizQuestion[];
  createdAt: string;
  userA_submission?: SharedQuizSubmission;
  userB_submission?: SharedQuizSubmission;
}

export interface BuddyWeeklySummary {
  id: string;
  userId: string;
  userName: string;
  weekStartDate: string; // YYYY-MM-DD
  weekEndDate: string;   // YYYY-MM-DD
  daysCompleted: number; // 0 to 7
  minutesStudied: number;
  currentStreak: number;
  longestStreak: number;
  encouragingLine: string; // positive, non-shaming coaching message
  generatedAt: string;
}

// ─── 13. Groups & Free-Time Engine (Phase 1) ─────────────────────────────────
export type GroupDay = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';

export interface BusyBlock {
  day: GroupDay;
  start: string; // "HH:mm"
  end: string;   // "HH:mm"
  label?: string;
}

export interface TimeInterval {
  start: string; // "HH:mm"
  end: string;   // "HH:mm"
}

export interface CommonFreeSlot {
  day: GroupDay;
  start: string; // "HH:mm"
  end: string;   // "HH:mm"
  durationMinutes: number;
}

export interface Member {
  id: string;
  displayName: string;
  color: string;
  busy: BusyBlock[];
  updatedAt: string;
}

export interface Group {
  id: string;
  name: string;
  members: Member[];
}




