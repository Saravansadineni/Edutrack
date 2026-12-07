import React, { useState, useEffect, useRef, useMemo } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import {
  Bell,
  X,
  ArrowRight,
  Plus,
  GraduationCap,
} from 'lucide-react';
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
  TabType,
  EmailPurpose,
  Mark,
  CourseWeightage,
  StudyTask,
  StudySession,
  CalendarEvent,
  RecentAccess,
  Group,
  Member,
} from './types';
import {
  buildTimetableCard,
  cardToMember,
  getOrCreateLocalMemberId,
  parseAndValidateTimetableCard,
  parseIncomingCardUrl,
  TimetableCardV1,
} from './services/timetableCardService';
import {
  loadGroups,
  saveGroups,
  createGroup,
  deleteGroup,
  removeMemberFromGroup,
  upsertMemberIntoGroup,
  findGroupFreeNow,
  pickColorForNewMember,
} from './services/groupsStorageService';
import { ShareTimetableModal } from './components/ShareTimetableModal';
import { ImportCardModal } from './components/ImportCardModal';
import {
  INITIAL_CLASSES,
  INITIAL_ASSIGNMENTS,
  INITIAL_EXAMS,
  INITIAL_SYLLABUS,
  INITIAL_SETTINGS,
  INITIAL_NOTES,
  INITIAL_QUESTION_PAPERS,
  INITIAL_ATTENDANCE_SUBJECTS,
  INITIAL_BANK_QUESTIONS,
  INITIAL_REVISION_CARDS,
  INITIAL_MARKS,
  INITIAL_COURSE_WEIGHTAGES,
  INITIAL_STUDY_TASKS,
  INITIAL_STUDY_SESSIONS,
  INITIAL_CALENDAR_EVENTS,
  INITIAL_RECENT_ACCESS,
} from './data/initialData';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { HomeView } from './components/HomeView';
import { ClassesView, ClassesSegment } from './components/ClassesView';
import { ScheduleView } from './components/ScheduleView';
import { TasksView } from './components/TasksView';
import { NotesAndPapersTab } from './components/NotesAndPapersTab';
import { AlertsView } from './components/AlertsView';
import { StudyWithGeminiView } from './components/StudyWithGeminiView';
import { VideoImportTab } from './components/VideoImportTab';
import { AttendanceView } from './components/AttendanceView';
import { QuestionBankView } from './components/QuestionBankView';
import { RevisionCardsView } from './components/RevisionCardsView';
import { SettingsModal } from './components/SettingsModal';
import { ClassDetailsModal } from './components/ClassDetailsModal';
import { AddClassModal } from './components/AddClassModal';
import { EmailDrafterModal } from './components/EmailDrafterModal';
import { WorkloadModal } from './components/WorkloadModal';
import { SubjectHubModal } from './components/SubjectHubModal';
import { ConnectedTopicModal } from './components/ConnectedTopicModal';
import { CommandCenterView } from './components/CommandCenterView';
import { ExamPlannerView } from './components/ExamPlannerView';
import { StudyPlannerView } from './components/StudyPlannerView';
import { AcademicCalendarView } from './components/AcademicCalendarView';
import { MarksTrackerView } from './components/MarksTrackerView';
import { SemesterProgressView } from './components/SemesterProgressView';
import { GlobalSearchView } from './components/GlobalSearchView';
import { StudySessionView } from './components/StudySessionView';
import { BackupExportView } from './components/BackupExportView';
import { QuickActionSheet } from './components/QuickActionSheet';
import { GoalsView } from './components/GoalsView';
import { StudyBuddyView } from './components/StudyBuddyView';
import { StudyBuddyModal } from './components/StudyBuddyModal';
import { OnboardingFlow, hasCompletedOnboarding, markOnboardingComplete } from './components/OnboardingFlow';
import { LoginPage } from './components/LoginPage';
import {
  getDriveSyncStatus,
  checkSavedAuthIdentity,
  initializeAuthState,
  backupToDrive,
} from './services/driveSyncService';
import { preSeedSubjectColors } from './services/subjectColorService';
import {
  safeLocalStorageSet,
  deleteFileAttachment,
  saveFileAttachment,
  clearAllAppData,
  checkMissingFileRecords,
} from './services/storageService';
import { syncAttendanceSubjects, recordAttendanceEntry } from './services/attendanceService';
import { calculateWorkloadMetrics } from './services/workloadService';
import { syncWidgetWithNative } from './services/widgetService';
import {
  initializeBuddyNotificationChannels,
  registerDevicePushToken,
} from './services/buddyNotificationService';
import { LocalNotifications } from '@capacitor/local-notifications';


// ─── One-time data migration: wipe old preloaded sample data ─────────────────
const DATA_VERSION = 'wipe_all_preloaded_v6';
if (localStorage.getItem('klas_data_version') !== DATA_VERSION) {
  clearAllAppData(true);
  [
    'klas_classes',
    'klas_assignments',
    'klas_exams',
    'klas_syllabus',
    'klas_notes',
    'klas_papers',
    'klas_attendance_subjects',
    'klas_bank_questions',
    'klas_revision_cards',
    'klas_marks',
    'klas_course_weightages',
    'klas_study_tasks',
    'klas_study_sessions',
    'klas_calendar_events',
    'klas_recent_access',
    'klas_chat_history',
  ].forEach((key) => localStorage.removeItem(key));

  try {
    const s = localStorage.getItem('klas_settings');
    if (s) {
      const parsed = JSON.parse(s);
      if (parsed.userName === 'Student') {
        parsed.userName = '';
        localStorage.setItem('klas_settings', JSON.stringify(parsed));
      }
    }
  } catch (_) {}

  localStorage.setItem('klas_data_version', DATA_VERSION);
}
// ─────────────────────────────────────────────────────────────────────────────

import {
  initializeNotificationChannel,
  scheduleClassAlarms,
  scheduleTaskAlarms,
  scheduleExamAlarms,
  scheduleAllAlarms,
  checkForegroundAlarms,
} from './services/alarmService';
import { syncDeadlineReminders } from './services/reminderService';
import { unlockAudioContext, triggerHaptic } from './services/soundService';

export const App: React.FC = () => {
  // State with LocalStorage Persistence
  const [classes, setClasses] = useState<ClassItem[]>(() => {
    const saved = localStorage.getItem('klas_classes');
    if (saved) {
      try {
        const parsed: ClassItem[] = JSON.parse(saved);
        return parsed.map((c) => ({
          ...c,
          classType: (c.classType && (c.classType.toLowerCase() === 'lab' || c.classType.toLowerCase().includes('lab'))) ? 'lab' : 'theory',
        }));
      } catch {
        return INITIAL_CLASSES;
      }
    }
    return INITIAL_CLASSES;
  });

  const [assignments, setAssignments] = useState<Assignment[]>(() => {
    const saved = localStorage.getItem('klas_assignments');
    return saved ? JSON.parse(saved) : INITIAL_ASSIGNMENTS;
  });

  const [exams, setExams] = useState<ExamItem[]>(() => {
    const saved = localStorage.getItem('klas_exams');
    return saved ? JSON.parse(saved) : INITIAL_EXAMS;
  });

  const [syllabus, setSyllabus] = useState<SyllabusSubject[]>(() => {
    const saved = localStorage.getItem('klas_syllabus');
    return saved ? JSON.parse(saved) : INITIAL_SYLLABUS;
  });

  const [notes, setNotes] = useState<ClassNote[]>(() => {
    const saved = localStorage.getItem('klas_notes');
    return saved ? JSON.parse(saved) : INITIAL_NOTES;
  });

  const [questionPapers, setQuestionPapers] = useState<QuestionPaper[]>(() => {
    const saved = localStorage.getItem('klas_papers');
    return saved ? JSON.parse(saved) : INITIAL_QUESTION_PAPERS;
  });

  const [settings, setSettings] = useState<AlarmSettings>(() => {
    const saved = localStorage.getItem('klas_settings');
    return saved ? JSON.parse(saved) : INITIAL_SETTINGS;
  });

  const [attendanceSubjects, setAttendanceSubjects] = useState<AttendanceSubject[]>(() => {
    const saved = localStorage.getItem('klas_attendance_subjects');
    return saved ? JSON.parse(saved) : INITIAL_ATTENDANCE_SUBJECTS;
  });

  const [bankQuestions, setBankQuestions] = useState<BankQuestion[]>(() => {
    const saved = localStorage.getItem('klas_bank_questions');
    return saved ? JSON.parse(saved) : INITIAL_BANK_QUESTIONS;
  });

  const [revisionCards, setRevisionCards] = useState<RevisionCard[]>(() => {
    const saved = localStorage.getItem('klas_revision_cards');
    return saved ? JSON.parse(saved) : INITIAL_REVISION_CARDS;
  });

  const [marks, setMarks] = useState<Mark[]>(() => {
    const saved = localStorage.getItem('klas_marks');
    return saved ? JSON.parse(saved) : INITIAL_MARKS;
  });

  const [courseWeightages, setCourseWeightages] = useState<CourseWeightage[]>(() => {
    const saved = localStorage.getItem('klas_course_weightages');
    return saved ? JSON.parse(saved) : INITIAL_COURSE_WEIGHTAGES;
  });

  const [studyTasks, setStudyTasks] = useState<StudyTask[]>(() => {
    const saved = localStorage.getItem('klas_study_tasks');
    return saved ? JSON.parse(saved) : INITIAL_STUDY_TASKS;
  });

  const [studySessions, setStudySessions] = useState<StudySession[]>(() => {
    const saved = localStorage.getItem('klas_study_sessions');
    return saved ? JSON.parse(saved) : INITIAL_STUDY_SESSIONS;
  });

  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>(() => {
    const saved = localStorage.getItem('klas_calendar_events');
    return saved ? JSON.parse(saved) : INITIAL_CALENDAR_EVENTS;
  });

  const [recentAccess, setRecentAccess] = useState<RecentAccess[]>(() => {
    const saved = localStorage.getItem('klas_recent_access');
    return saved ? JSON.parse(saved) : INITIAL_RECENT_ACCESS;
  });

  // ─── Phase 3: Active (Non-Deleted) Entities for UI Display & Alarms ───────
  const activeClasses = useMemo(() => classes.filter((c) => !c.deletedAt), [classes]);
  const activeAssignments = useMemo(() => assignments.filter((a) => !a.deletedAt), [assignments]);
  const activeExams = useMemo(() => exams.filter((e) => !e.deletedAt), [exams]);
  const activeSyllabus = useMemo(() => syllabus.filter((s) => !s.deletedAt), [syllabus]);
  const activeNotes = useMemo(() => notes.filter((n) => !n.deletedAt), [notes]);
  const activeQuestionPapers = useMemo(() => questionPapers.filter((p) => !p.deletedAt), [questionPapers]);
  const activeAttendanceSubjects = useMemo(() => attendanceSubjects.filter((s) => !s.deletedAt), [attendanceSubjects]);
  const activeBankQuestions = useMemo(() => bankQuestions.filter((q) => !q.deletedAt), [bankQuestions]);
  const activeRevisionCards = useMemo(() => revisionCards.filter((c) => !c.deletedAt), [revisionCards]);
  const activeMarks = useMemo(() => marks.filter((m) => !m.deletedAt), [marks]);
  const activeCourseWeightages = useMemo(() => courseWeightages.filter((w) => !w.deletedAt), [courseWeightages]);
  const activeStudyTasks = useMemo(() => studyTasks.filter((t) => !t.deletedAt), [studyTasks]);
  const activeStudySessions = useMemo(() => studySessions.filter((s) => !s.deletedAt), [studySessions]);
  const activeCalendarEvents = useMemo(() => calendarEvents.filter((e) => !e.deletedAt), [calendarEvents]);

  const [currentTab, setCurrentTab] = useState<TabType>('home');
  const [navHistory, setNavHistory] = useState<{ tab: TabType; subTab?: string; courseCode?: string; question?: string }[]>([
    { tab: 'home' },
  ]);
  const [tasksSubTab, setTasksSubTab] = useState<'tasks' | 'exams' | 'calendar'>('tasks');
  const [filesSubTab, setFilesSubTab] = useState<'notes' | 'papers' | 'bank' | 'revision' | 'syllabus'>('notes');
  const [prefilledCourseCode, setPrefilledCourseCode] = useState<string | undefined>(undefined);
  const [prefilledAiQuestion, setPrefilledAiQuestion] = useState<string | undefined>(undefined);
  const [prefilledAiFileId, setPrefilledAiFileId] = useState<string | undefined>(undefined);
  const [prefilledAiScopeMode, setPrefilledAiScopeMode] = useState<'all' | 'subject' | 'file' | undefined>(undefined);
  const [exitToastVisible, setExitToastVisible] = useState(false);
  const lastBackPressRef = useRef<number>(0);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [selectedClassForDetails, setSelectedClassForDetails] = useState<ClassItem | null>(null);
  const [isAddClassModalOpen, setIsAddClassModalOpen] = useState(false);
  const [isEmailDrafterOpen, setIsEmailDrafterOpen] = useState(false);
  const [emailDrafterContext, setEmailDrafterContext] = useState<{
    courseCode?: string;
    facultyName?: string;
    purpose?: EmailPurpose;
    details?: string;
  }>({});
  const [isWorkloadModalOpen, setIsWorkloadModalOpen] = useState(false);
  const [selectedSubjectHubCode, setSelectedSubjectHubCode] = useState<string | null>(null);
  const [selectedTopicForModal, setSelectedTopicForModal] = useState<string | null>(null);
  const [doubtSubjectFilter, setDoubtSubjectFilter] = useState<string>('all');
  const [activeAlarmToast, setActiveAlarmToast] = useState<{
    cls: ClassItem;
    minsLeft: number;
  } | null>(null);
  const [isQuickActionSheetOpen, setIsQuickActionSheetOpen] = useState(false);
  const [isHubMenuOpen, setIsHubMenuOpen] = useState(false);
  const [isBuddyModalOpen, setIsBuddyModalOpen] = useState(false);
  const [classesSegment, setClassesSegment] = useState<ClassesSegment>('attendance');
  const [groups, setGroups] = useState<Group[]>(() => loadGroups());
  const [isShareCardModalOpen, setIsShareCardModalOpen] = useState(false);
  const [importModalState, setImportModalState] = useState<{
    isOpen: boolean;
    card: TimetableCardV1 | null;
    error: string | null;
  }>({ isOpen: false, card: null, error: null });

  const updateGroups = (next: Group[]) => {
    setGroups(next);
    saveGroups(next);
  };

  const freeGroupNow = useMemo(() => findGroupFreeNow(groups), [groups]);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(
    () => !hasCompletedOnboarding()
  );
  const [isAuthInitializing, setIsAuthInitializing] = useState<boolean>(true);
  const [hasMadeLoginChoice, setHasMadeLoginChoice] = useState<boolean>(() => {
    // Fast synchronous check of persistent identity BEFORE rendering
    const auth = checkSavedAuthIdentity();
    return auth.hasMadeChoice;
  });

  // Read saved identity BEFORE showing any screen (hydrating Android SharedPreferences + localStorage).
  // Never calls SocialLogin.login() on launch.
  useEffect(() => {
    let isMounted = true;
    const bootAuth = async () => {
      try {
        const auth = await initializeAuthState();
        if (isMounted) {
          setHasMadeLoginChoice(auth.hasMadeChoice);
        }
      } catch {
        const fallback = checkSavedAuthIdentity();
        if (isMounted && fallback.hasMadeChoice) {
          setHasMadeLoginChoice(true);
        }
      } finally {
        setTimeout(() => {
          if (isMounted) setIsAuthInitializing(false);
        }, 100);
      }
    };

    bootAuth();

    const handleAuthChanged = () => {
      const updated = checkSavedAuthIdentity();
      if (isMounted) {
        setHasMadeLoginChoice(updated.hasMadeChoice);
      }
    };
    window.addEventListener('edutrack_auth_changed', handleAuthChanged);

    return () => {
      isMounted = false;
      window.removeEventListener('edutrack_auth_changed', handleAuthChanged);
    };
  }, []);

  // Monitor virtual keyboard and input focus to hide floating actions
  useEffect(() => {
    const handleFocus = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        setIsKeyboardOpen(true);
      }
    };

    const handleBlur = () => {
      setTimeout(() => {
        const active = document.activeElement;
        const isEditable =
          active &&
          (active.tagName === 'INPUT' ||
            active.tagName === 'TEXTAREA' ||
            (active instanceof HTMLElement && active.isContentEditable));
        if (!isEditable) {
          setIsKeyboardOpen(false);
        }
      }, 50);
    };

    window.addEventListener('focusin', handleFocus);
    window.addEventListener('focusout', handleBlur);

    const handleViewportResize = () => {
      if (window.visualViewport) {
        const heightDiff = window.innerHeight - window.visualViewport.height;
        if (heightDiff > 140) {
          setIsKeyboardOpen(true);
        } else {
          setIsKeyboardOpen(false);
        }
      }
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportResize);
    }

    return () => {
      window.removeEventListener('focusin', handleFocus);
      window.removeEventListener('focusout', handleBlur);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleViewportResize);
      }
    };
  }, []);

  // 1. Initialize Android Alarm Notification Channel & Audio Context Unlock on launch
  useEffect(() => {
    initializeNotificationChannel();
    initializeBuddyNotificationChannels();
    registerDevicePushToken().catch(() => {});

    // Listen for notification tap action (Requirement 6: Tapping a notification opens the Study Buddy screen)
    try {
      LocalNotifications.addListener('localNotificationActionPerformed', (action) => {
        const extra = action.notification.extra;
        if (extra?.targetTab === 'study-buddy') {
          handleNavigate('study-buddy');
        }
      });
    } catch {}

    const handleUnlock = () => {
      unlockAudioContext();
    };
    window.addEventListener('click', handleUnlock, { once: true });
    window.addEventListener('touchstart', handleUnlock, { once: true });
    return () => {
      window.removeEventListener('click', handleUnlock);
      window.removeEventListener('touchstart', handleUnlock);
    };
  }, []);

  // 1b. Startup check: find file records whose attachment data is missing in storage and mark them (Requirement 6)
  useEffect(() => {
    let isCancelled = false;
    const runStorageIntegrityAudit = async () => {
      try {
        if (notes.length > 0) {
          const notesAudit = await checkMissingFileRecords(notes);
          if (!isCancelled && notesAudit.hasChanges) {
            setNotes(notesAudit.updatedFiles);
          }
        }
        if (questionPapers.length > 0) {
          const papersAudit = await checkMissingFileRecords(questionPapers);
          if (!isCancelled && papersAudit.hasChanges) {
            setQuestionPapers(papersAudit.updatedFiles);
          }
        }
      } catch (err) {
        console.warn('[EduTrack Storage] Startup integrity check non-fatal error:', err);
      }
    };

    runStorageIntegrityAudit();
    return () => {
      isCancelled = true;
    };
  }, []); // Run on initial launch

  // 2. Schedule native Android alarms whenever active classes, assignments, exams, or alarm settings change
  useEffect(() => {
    scheduleAllAlarms(activeClasses, activeAssignments, activeExams, settings);
  }, [activeClasses, activeAssignments, activeExams, settings]);

  // 2b. Schedule 8 AM day-before deadline reminders via AlarmManager (survives app kill)
  useEffect(() => {
    syncDeadlineReminders(activeAssignments, activeExams).catch(() => {});
  }, [activeAssignments, activeExams]);

  // 3. Foreground Alarm Ticker: checks clock every 10 seconds while viewing the app
  useEffect(() => {
    const interval = setInterval(() => {
      checkForegroundAlarms(activeClasses, settings, (cls, minsLeft) => {
        setActiveAlarmToast({ cls, minsLeft });
      });
    }, 10000);

    // Initial check
    checkForegroundAlarms(activeClasses, settings, (cls, minsLeft) => {
      setActiveAlarmToast({ cls, minsLeft });
    });

    return () => clearInterval(interval);
  }, [activeClasses, settings]);

  // Sync state to Storage safely
  useEffect(() => {
    safeLocalStorageSet('klas_classes', classes);
  }, [classes]);

  useEffect(() => {
    safeLocalStorageSet('klas_assignments', assignments);
  }, [assignments]);

  useEffect(() => {
    safeLocalStorageSet('klas_exams', exams);
  }, [exams]);

  useEffect(() => {
    safeLocalStorageSet('klas_syllabus', syllabus);
  }, [syllabus]);

  useEffect(() => {
    safeLocalStorageSet('klas_notes', notes);
  }, [notes]);

  useEffect(() => {
    safeLocalStorageSet('klas_papers', questionPapers);
  }, [questionPapers]);

  useEffect(() => {
    safeLocalStorageSet('klas_settings', settings);
  }, [settings]);

  // Auto-sync attendance subjects when classes change
  useEffect(() => {
    if (activeClasses.length > 0) {
      setAttendanceSubjects((prev) => syncAttendanceSubjects(prev, activeClasses));
    }
  }, [activeClasses]);

  useEffect(() => {
    safeLocalStorageSet('klas_attendance_subjects', attendanceSubjects);
  }, [attendanceSubjects]);

  useEffect(() => {
    safeLocalStorageSet('klas_bank_questions', bankQuestions);
  }, [bankQuestions]);

  useEffect(() => {
    safeLocalStorageSet('klas_revision_cards', revisionCards);
  }, [revisionCards]);

  useEffect(() => {
    safeLocalStorageSet('klas_marks', marks);
  }, [marks]);

  useEffect(() => {
    safeLocalStorageSet('klas_course_weightages', courseWeightages);
  }, [courseWeightages]);

  useEffect(() => {
    safeLocalStorageSet('klas_study_tasks', studyTasks);
  }, [studyTasks]);

  useEffect(() => {
    safeLocalStorageSet('klas_study_sessions', studySessions);
  }, [studySessions]);

  useEffect(() => {
    safeLocalStorageSet('klas_calendar_events', calendarEvents);
  }, [calendarEvents]);

  useEffect(() => {
    safeLocalStorageSet('klas_recent_access', recentAccess);
  }, [recentAccess]);

  // Keep native Android home-screen widget updated with current timetable and attendance
  useEffect(() => {
    syncWidgetWithNative(activeClasses, activeAttendanceSubjects);
  }, [activeClasses, activeAttendanceSubjects]);

  // Handle native deep links (e.g. from EduTrack Android AppWidget)
  useEffect(() => {
    const handleUrl = async (urlStr: string) => {
      if (!urlStr) return;
      try {
        if (urlStr.startsWith('edutrack://card')) {
          const res = parseIncomingCardUrl(urlStr);
          setImportModalState({
            isOpen: true,
            card: res.ok ? res.card : null,
            error: res.ok ? null : ('error' in res ? res.error : 'Invalid timetable card.'),
          });
          setClassesSegment('groups');
          setCurrentTab('classes');
          return;
        }
        if (urlStr.toLowerCase().endsWith('.edutrack') || urlStr.startsWith('content://') || urlStr.startsWith('file://')) {
          try {
            const { Filesystem, Encoding } = await import('@capacitor/filesystem');
            const readRes = await Filesystem.readFile({ path: urlStr, encoding: Encoding.UTF8 });
            const text = typeof readRes.data === 'string' ? readRes.data : '';
            const res = parseAndValidateTimetableCard(text);
            setImportModalState({
              isOpen: true,
              card: res.ok ? res.card : null,
              error: res.ok ? null : ('error' in res ? res.error : 'Invalid timetable card.'),
            });
            setClassesSegment('groups');
            setCurrentTab('classes');
            return;
          } catch {
            if (urlStr.toLowerCase().endsWith('.edutrack')) {
              setImportModalState({
                isOpen: true,
                card: null,
                error: 'Could not read that .edutrack timetable file. Try importing it inside Groups.',
              });
              return;
            }
          }
        }
        if (urlStr.includes('edutrack://attendance')) {
          setClassesSegment('attendance');
          setCurrentTab('classes');
          const match = urlStr.match(/[?&]id=([^&]+)/);
          if (match) {
            const classId = decodeURIComponent(match[1]);
            const targetClass = activeClasses.find((c) => c.id === classId || c.title === classId || c.code === classId);
            if (targetClass?.code) {
              setPrefilledCourseCode(targetClass.code);
            }
          }
        } else if (urlStr.includes('edutrack://class')) {
          const match = urlStr.match(/[?&]id=([^&]+)/);
          if (match) {
            const classId = decodeURIComponent(match[1]);
            const targetClass = activeClasses.find((c) => c.id === classId || c.title === classId || c.code === classId);
            if (targetClass) {
              setSelectedClassForDetails(targetClass);
              setCurrentTab('home');
            }
          }
        } else if (urlStr.includes('edutrack://today')) {
          setCurrentTab('home');
        }
      } catch (err) {
        console.error('Error handling deep link:', err);
      }
    };

    CapacitorApp.getLaunchUrl().then((launchUrl) => {
      if (launchUrl?.url) {
        handleUrl(launchUrl.url);
      }
    });

    let appUrlOpenHandle: any = null;
    CapacitorApp.addListener('appUrlOpen', (data) => {
      handleUrl(data.url);
    }).then((h) => {
      appUrlOpenHandle = h;
    });

    return () => {
      if (appUrlOpenHandle && typeof appUrlOpenHandle.remove === 'function') {
        appUrlOpenHandle.remove();
      }
    };
  }, [activeClasses]);

  // Workload Metrics memo
  const workloadMetrics = React.useMemo(() => {
    return calculateWorkloadMetrics(activeClasses, activeAssignments, activeExams, activeAttendanceSubjects);
  }, [activeClasses, activeAssignments, activeExams, activeAttendanceSubjects]);

  // Attendance Management Handlers
  const handleUpdateAttendanceSubject = (updated: AttendanceSubject) => {
    const now = new Date().toISOString();
    const stamped: AttendanceSubject = { ...updated, updatedAt: now, deletedAt: null };
    const existing = attendanceSubjects.find((s) => s.id === updated.id);
    const oldCode = existing?.courseCode.toLowerCase();
    const newCode = updated.courseCode.toLowerCase();

    setAttendanceSubjects((prev) =>
      prev.map((s) => (s.id === updated.id ? stamped : s))
    );

    // AC-10.2: If courseCode changed, cascade update all related entities to prevent orphaned data
    if (oldCode && oldCode !== newCode) {
      setClasses((prev) =>
        prev.map((c) =>
          (c.code || '').toLowerCase() === oldCode
            ? { ...c, code: updated.courseCode, title: updated.courseName || c.title, updatedAt: now }
            : c
        )
      );
      setAssignments((prev) =>
        prev.map((a) =>
          a.courseCode.toLowerCase() === oldCode ? { ...a, courseCode: updated.courseCode, updatedAt: now } : a
        )
      );
      setExams((prev) =>
        prev.map((e) =>
          e.courseCode.toLowerCase() === oldCode ? { ...e, courseCode: updated.courseCode, updatedAt: now } : e
        )
      );
      setNotes((prev) =>
        prev.map((n) =>
          n.courseCode.toLowerCase() === oldCode ? { ...n, courseCode: updated.courseCode, updatedAt: now } : n
        )
      );
      setQuestionPapers((prev) =>
        prev.map((p) =>
          p.courseCode.toLowerCase() === oldCode ? { ...p, courseCode: updated.courseCode, updatedAt: now } : p
        )
      );
      setBankQuestions((prev) =>
        prev.map((q) =>
          q.courseCode.toLowerCase() === oldCode ? { ...q, courseCode: updated.courseCode, updatedAt: now } : q
        )
      );
      setRevisionCards((prev) =>
        prev.map((r) =>
          r.courseCode.toLowerCase() === oldCode ? { ...r, courseCode: updated.courseCode, updatedAt: now } : r
        )
      );
    } else {
      // Keep classes in sync if same courseCode
      setClasses((prev) =>
        prev.map((c) =>
          (c.code || c.title).toLowerCase() === newCode
            ? { ...c, attendancePresent: updated.attended, attendanceTotal: updated.total, updatedAt: now }
            : c
        )
      );
    }
  };

  const handleAddAttendanceSubject = (newSubject: AttendanceSubject) => {
    const now = new Date().toISOString();
    setAttendanceSubjects((prev) => [...prev, { ...newSubject, updatedAt: now, deletedAt: null }]);
  };

  const handleDeleteAttendanceSubject = (id: string) => {
    const now = new Date().toISOString();
    setAttendanceSubjects((prev) =>
      prev.map((s) => (s.id === id ? { ...s, deletedAt: now, updatedAt: now } : s))
    );
  };

  // Uses recordAttendanceEntry to ensure duplicate prevention (AC-1.2)
  const handleMarkPresentSubject = (subject: AttendanceSubject) => {
    const updated = recordAttendanceEntry(subject, 'present');
    handleUpdateAttendanceSubject(updated);
  };

  const handleMarkAbsentSubject = (subject: AttendanceSubject) => {
    const updated = recordAttendanceEntry(subject, 'absent');
    handleUpdateAttendanceSubject(updated);
  };

  const handleMarkCancelledSubject = (subject: AttendanceSubject) => {
    const updated = recordAttendanceEntry(subject, 'cancelled');
    handleUpdateAttendanceSubject(updated);
  };

  // Phase 3 Rule 5: Listen for background notification action clicks (Present / Absent)
  useEffect(() => {
    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type === 'NOTIFICATION_ATTENDANCE_ACTION') {
        const { action, payload } = event.data;
        const sub = attendanceSubjects.find(
          (s) =>
            s.id === payload?.subjectId ||
            (payload?.courseCode && s.courseCode.toUpperCase() === payload.courseCode.toUpperCase())
        );
        if (sub) {
          if (action === 'present') handleMarkPresentSubject(sub);
          else if (action === 'absent') handleMarkAbsentSubject(sub);
        }
      }
    };

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage);
    }

    // Check URL parameters if opened from notification action click
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const action = params.get('attendance_action');
      const subjectId = params.get('subject_id');
      const courseCode = params.get('code');
      if (action && (subjectId || courseCode)) {
        const sub = attendanceSubjects.find(
          (s) =>
            s.id === subjectId ||
            (courseCode && s.courseCode.toUpperCase() === courseCode.toUpperCase())
        );
        if (sub) {
          if (action === 'present') handleMarkPresentSubject(sub);
          else if (action === 'absent') handleMarkAbsentSubject(sub);
        }
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }

    return () => {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage);
      }
    };
  }, [attendanceSubjects]);


  // Question Bank Handlers
  const handleAddBankQuestion = (newQ: Omit<BankQuestion, 'id'>) => {
    const now = new Date().toISOString();
    const item: BankQuestion = {
      ...newQ,
      id: 'bq-' + Date.now(),
      updatedAt: now,
      deletedAt: null,
    };
    setBankQuestions((prev) => [item, ...prev]);
  };

  const handleDeleteBankQuestion = (id: string) => {
    const now = new Date().toISOString();
    setBankQuestions((prev) =>
      prev.map((q) => (q.id === id ? { ...q, deletedAt: now, updatedAt: now } : q))
    );
  };

  const handleUpdateBankQuestion = (updated: BankQuestion) => {
    const now = new Date().toISOString();
    const stamped: BankQuestion = { ...updated, updatedAt: now, deletedAt: null };
    setBankQuestions((prev) => prev.map((q) => (q.id === updated.id ? stamped : q)));
  };

  // Revision Cards Handlers
  const handleAddRevisionCard = (newCard: Omit<RevisionCard, 'id'>) => {
    const now = new Date().toISOString();
    const item: RevisionCard = {
      ...newCard,
      id: 'rc-' + Date.now(),
      lastViewedAt: Date.now(),
      updatedAt: now,
      deletedAt: null,
    };
    setRevisionCards((prev) => [item, ...prev]);
  };

  const handleToggleFavoriteCard = (id: string) => {
    const now = new Date().toISOString();
    setRevisionCards((prev) =>
      prev.map((c) => (c.id === id ? { ...c, isFavorite: !c.isFavorite, updatedAt: now } : c))
    );
  };

  const handleDeleteRevisionCard = (id: string) => {
    const now = new Date().toISOString();
    setRevisionCards((prev) =>
      prev.map((c) => (c.id === id ? { ...c, deletedAt: now, updatedAt: now } : c))
    );
  };

  const handleCardViewed = (id: string) => {
    const now = new Date().toISOString();
    setRevisionCards((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, lastViewedAt: Date.now(), updatedAt: now } : c
      )
    );
  };

  // Canonical Navigation Dispatcher
  const handleNavigate = (
    destination: TabType,
    options?: {
      subTab?: string;
      courseCode?: string;
      question?: string;
      fileId?: string;
      scopeMode?: 'all' | 'subject' | 'file';
    }
  ) => {
    let targetTab: TabType = destination;
    let resolvedSubTab = options?.subTab;

    // Resolve sub-tab mappings for unified destinations
    if (destination === 'exams') {
      targetTab = 'tasks';
      resolvedSubTab = 'exams';
    } else if (destination === 'calendar') {
      targetTab = 'tasks';
      resolvedSubTab = 'calendar';
    } else if (destination === 'study') {
      targetTab = 'tasks';
      resolvedSubTab = 'tasks';
    } else if (destination === 'questions') {
      targetTab = 'notes';
      resolvedSubTab = 'bank';
    } else if (destination === 'revision') {
      targetTab = 'notes';
      resolvedSubTab = 'revision';
    } else if (destination === 'syllabus') {
      targetTab = 'notes';
      resolvedSubTab = 'syllabus';
    } else if (['classes', 'schedule', 'timetable', 'attendance'].includes(destination)) {
      targetTab = 'classes';
    } else if (['today', 'home'].includes(destination)) {
      targetTab = 'home';
    } else if (destination === 'study-buddy') {
      setIsBuddyModalOpen(true);
      return;
    }

    if (targetTab === 'tasks' && resolvedSubTab) {
      setTasksSubTab(resolvedSubTab as 'tasks' | 'exams' | 'calendar');
    } else if (targetTab === 'notes' && resolvedSubTab) {
      setFilesSubTab(resolvedSubTab as 'notes' | 'papers' | 'bank' | 'revision' | 'syllabus');
    }

    if (options?.courseCode) {
      setPrefilledCourseCode(options.courseCode);
      setDoubtSubjectFilter(options.courseCode);
    }
    if (options?.question) {
      setPrefilledAiQuestion(options.question);
    }
    if (options?.fileId) {
      setPrefilledAiFileId(options.fileId);
    }
    if (options?.scopeMode) {
      setPrefilledAiScopeMode(options.scopeMode);
    } else if (options?.fileId) {
      setPrefilledAiScopeMode('file');
    } else if (options?.courseCode) {
      setPrefilledAiScopeMode('subject');
    }

    setCurrentTab(targetTab);

    setNavHistory((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.tab === targetTab && last.subTab === resolvedSubTab) {
        return prev;
      }
      return [
        ...prev,
        {
          tab: targetTab,
          subTab: resolvedSubTab,
          courseCode: options?.courseCode,
          question: options?.question,
        },
      ];
    });
  };

  // Auto-redirect alias tabs to canonical parent views with appropriate sub-tab
  useEffect(() => {
    if (currentTab === 'exams') {
      setTasksSubTab('exams');
      setCurrentTab('tasks');
    } else if (currentTab === 'calendar') {
      setTasksSubTab('calendar');
      setCurrentTab('tasks');
    } else if (currentTab === 'study') {
      setTasksSubTab('tasks');
      setCurrentTab('tasks');
    } else if (currentTab === 'questions') {
      setFilesSubTab('bank');
      setCurrentTab('notes');
    } else if (currentTab === 'revision') {
      setFilesSubTab('revision');
      setCurrentTab('notes');
    } else if (['schedule', 'timetable', 'attendance'].includes(currentTab)) {
      setCurrentTab('classes');
    } else if (currentTab === 'today') {
      setCurrentTab('home');
    }
  }, [currentTab]);

  // Centralized Android Back Button & In-App Back Handler
  const handleBack = () => {
    // 1. Defocus / Blur active input if mobile keyboard is visible
    if (
      document.activeElement &&
      (document.activeElement instanceof HTMLInputElement ||
        document.activeElement instanceof HTMLTextAreaElement ||
        document.activeElement instanceof HTMLSelectElement)
    ) {
      (document.activeElement as HTMLElement).blur();
      return;
    }

    // 2. Dismiss topmost open modal or drawer in strict priority
    if (isQuickActionSheetOpen) {
      setIsQuickActionSheetOpen(false);
      return;
    }
    if (isSettingsOpen) {
      setIsSettingsOpen(false);
      return;
    }
    if (isEmailDrafterOpen) {
      setIsEmailDrafterOpen(false);
      return;
    }
    if (isWorkloadModalOpen) {
      setIsWorkloadModalOpen(false);
      return;
    }
    if (isAddClassModalOpen) {
      setIsAddClassModalOpen(false);
      return;
    }
    if (selectedTopicForModal) {
      setSelectedTopicForModal(null);
      return;
    }
    if (selectedSubjectHubCode) {
      setSelectedSubjectHubCode(null);
      return;
    }
    if (selectedClassForDetails) {
      setSelectedClassForDetails(null);
      return;
    }

    // 3. Inside Tasks tab: if on secondary sub-tab (exams or calendar), return to tasks
    if (currentTab === 'tasks' && tasksSubTab !== 'tasks') {
      setTasksSubTab('tasks');
      return;
    }

    // 4. Inside Files tab: if on secondary sub-tab (papers, bank, revision), return to notes
    if (currentTab === 'notes' && filesSubTab !== 'notes') {
      setFilesSubTab('notes');
      return;
    }

    // 5. If we came from a previous navigation in history (e.g., search, command, marks, progress, focus, backup, alerts)
    if (navHistory.length > 1) {
      const newHistory = [...navHistory];
      newHistory.pop(); // remove current
      const prevLocation = newHistory[newHistory.length - 1];
      setNavHistory(newHistory);
      if (prevLocation) {
        setCurrentTab(prevLocation.tab);
        if (prevLocation.tab === 'tasks' && prevLocation.subTab) {
          setTasksSubTab(prevLocation.subTab as any);
        }
        if (prevLocation.tab === 'notes' && prevLocation.subTab) {
          setFilesSubTab(prevLocation.subTab as any);
        }
        return;
      }
    }

    // 6. If currently on a non-home root tab (attendance, tasks, notes, doubt), return to home
    if (currentTab !== 'home') {
      setCurrentTab('home');
      setNavHistory([{ tab: 'home' }]);
      return;
    }

    // 7. If on home (Today) root, prompt "Press back again to exit" with 2000ms window
    const now = Date.now();
    if (now - lastBackPressRef.current < 2000) {
      CapacitorApp.exitApp();
    } else {
      lastBackPressRef.current = now;
      setExitToastVisible(true);
      setTimeout(() => {
        setExitToastVisible(false);
      }, 2000);
    }
  };

  const handleBackRef = useRef(handleBack);
  handleBackRef.current = handleBack;

  useEffect(() => {
    let backListener: any = null;
    CapacitorApp.addListener('backButton', () => {
      handleBackRef.current();
    }).then((handle) => {
      backListener = handle;
    });

    const handlePopState = (e: PopStateEvent) => {
      e.preventDefault();
      handleBackRef.current();
    };
    window.addEventListener('popstate', handlePopState);

    return () => {
      if (backListener && typeof backListener.remove === 'function') {
        backListener.remove();
      }
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  // Modal Open Handlers
  const handleOpenEmailDrafter = (
    courseCode?: string,
    facultyName?: string,
    purpose?: EmailPurpose,
    details?: string
  ) => {
    setEmailDrafterContext({ courseCode, facultyName, purpose, details });
    setIsEmailDrafterOpen(true);
  };

  const handleOpenSubjectHub = (courseCode: string) => {
    setSelectedSubjectHubCode(courseCode);
  };

  const handleOpenTopic = (tag: string) => {
    setSelectedTopicForModal(tag);
  };

  // Class Management Handlers
  const handleAddClass = (newClass: Omit<ClassItem, 'id'>) => {
    const now = new Date().toISOString();
    const item: ClassItem = {
      ...newClass,
      id: 'cls-' + Date.now(),
      createdAt: (newClass as any).createdAt || now,
      updatedAt: now,
      deletedAt: null,
    };
    setClasses((prev) => [...prev, item]);
  };

  const handleUpdateClass = (updatedClass: ClassItem) => {
    const now = new Date().toISOString();
    const stamped: ClassItem = { ...updatedClass, updatedAt: now, deletedAt: null };
    setClasses((prev) =>
      prev.map((c) => (c.id === updatedClass.id ? stamped : c))
    );
    if (selectedClassForDetails && selectedClassForDetails.id === updatedClass.id) {
      setSelectedClassForDetails(stamped);
    }
    // Also sync attendance subjects if present/total were updated
    if (updatedClass.attendancePresent !== undefined || updatedClass.attendanceTotal !== undefined) {
      const clsType = (updatedClass.classType && updatedClass.classType.toLowerCase().includes('lab')) ? 'lab' : 'theory';
      setAttendanceSubjects((prev) =>
        prev.map((s) => {
          const matchCode = s.courseCode.toLowerCase() === (updatedClass.code || updatedClass.title).toLowerCase();
          const matchType = !s.classType || s.classType.toLowerCase() === clsType;
          if (matchCode && matchType) {
            return {
              ...s,
              classType: clsType,
              attended: updatedClass.attendancePresent ?? s.attended,
              total: updatedClass.attendanceTotal ?? s.total,
              updatedAt: now,
              deletedAt: null,
            };
          }
          return s;
        })
      );
    }
  };

  const handleDeleteClass = (id: string) => {
    const now = new Date().toISOString();
    setClasses((prev) =>
      prev.map((c) => (c.id === id ? { ...c, deletedAt: now, updatedAt: now } : c))
    );
    if (selectedClassForDetails?.id === id) {
      setSelectedClassForDetails(null);
    }
  };

  const handleImportClasses = (newClasses: ClassItem[], mode: 'replace' | 'merge') => {
    const now = new Date().toISOString();
    const stamped = newClasses.map((c) => ({
      ...c,
      updatedAt: c.updatedAt || now,
      deletedAt: null,
    }));
    if (mode === 'replace') {
      setClasses(stamped);
    } else {
      setClasses((prev) => [...prev, ...stamped]);
    }
  };

  // Assignment Handlers
  const handleAddAssignment = (newAssignment: Omit<Assignment, 'id'>) => {
    const now = new Date().toISOString();
    const item: Assignment = {
      ...newAssignment,
      id: 'asg-' + Date.now(),
      updatedAt: now,
      deletedAt: null,
    };
    setAssignments((prev) => [...prev, item]);
  };

  const handleToggleAssignment = (id: string) => {
    const now = new Date().toISOString();
    setAssignments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, completed: !a.completed, updatedAt: now } : a))
    );
  };

  const handleDeleteAssignment = (id: string) => {
    const now = new Date().toISOString();
    setAssignments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, deletedAt: now, updatedAt: now } : a))
    );
  };

  const handleUpdateAssignment = (updated: Assignment) => {
    const now = new Date().toISOString();
    const stamped: Assignment = { ...updated, updatedAt: now, deletedAt: null };
    setAssignments((prev) => prev.map((a) => (a.id === updated.id ? stamped : a)));
  };

  // Exam Handlers
  const handleAddExam = (newExam: Omit<ExamItem, 'id'>) => {
    const now = new Date().toISOString();
    const item: ExamItem = {
      ...newExam,
      id: 'ex-' + Date.now(),
      updatedAt: now,
      deletedAt: null,
    };
    setExams((prev) => [...prev, item]);
  };

  const handleDeleteExam = (id: string) => {
    const now = new Date().toISOString();
    setExams((prev) =>
      prev.map((e) => (e.id === id ? { ...e, deletedAt: now, updatedAt: now } : e))
    );
  };

  // Notes & Question Papers Handlers
  const handleAddNote = async (newNote: Omit<ClassNote, 'id'>) => {
    const now = new Date().toISOString();
    const item: ClassNote = {
      ...newNote,
      id: 'note-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
      createdAt: newNote.createdAt || Date.now(),
      updatedAt: now,
      deletedAt: null,
    };
    if (newNote.fileDataUrl) {
      await saveFileAttachment(item.id, newNote.fileDataUrl);
    }
    setNotes((prev) => [item, ...prev]);
    return item;
  };

  const handleUpdateNote = (updatedNote: ClassNote) => {
    const now = new Date().toISOString();
    const updated: ClassNote = {
      ...updatedNote,
      updatedAt: now,
      deletedAt: null,
    };
    if (updated.fileDataUrl) {
      saveFileAttachment(updated.id, updated.fileDataUrl);
    }
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
  };

  const handleToggleStarNote = (id: string) => {
    const now = new Date().toISOString();
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, starred: !n.starred, updatedAt: now } : n))
    );
  };

  const handleDeleteNote = (id: string) => {
    deleteFileAttachment(id);
    const now = new Date().toISOString();
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, deletedAt: now, updatedAt: now } : n))
    );
    setRecentAccess((prev) => prev.filter((r) => r.entityId !== id));
  };

  const handleAddQuestionPaper = async (newPaper: Omit<QuestionPaper, 'id'>) => {
    const now = new Date().toISOString();
    const item: QuestionPaper = {
      ...newPaper,
      id: 'qp-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7),
      createdAt: newPaper.createdAt || Date.now(),
      updatedAt: now,
      deletedAt: null,
    };
    if (newPaper.fileUrl) {
      await saveFileAttachment(item.id, newPaper.fileUrl);
    }
    setQuestionPapers((prev) => [item, ...prev]);
    return item;
  };

  const handleUpdateQuestionPaper = (updatedPaper: QuestionPaper) => {
    const now = new Date().toISOString();
    const updated: QuestionPaper = {
      ...updatedPaper,
      updatedAt: now,
      deletedAt: null,
    };
    if (updated.fileUrl) {
      saveFileAttachment(updated.id, updated.fileUrl);
    }
    setQuestionPapers((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const handleDeleteQuestionPaper = (id: string) => {
    deleteFileAttachment(id);
    const now = new Date().toISOString();
    setQuestionPapers((prev) =>
      prev.map((p) => (p.id === id ? { ...p, deletedAt: now, updatedAt: now } : p))
    );
    setRecentAccess((prev) => prev.filter((r) => r.entityId !== id));
  };

  // Syllabus Handlers
  const handleSaveSyllabusSubject = (subject: SyllabusSubject) => {
    const now = new Date().toISOString();
    const stamped: SyllabusSubject = { ...subject, updatedAt: now, deletedAt: null };
    setSyllabus((prev) => {
      const idx = prev.findIndex(
        (s) =>
          s.id === subject.id ||
          (s.courseCode && s.courseCode.toLowerCase() === subject.courseCode.toLowerCase())
      );
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = stamped;
        return copy;
      }
      return [...prev, stamped];
    });
  };

  const handleDeleteSyllabusSubject = (idOrCode: string) => {
    const now = new Date().toISOString();
    setSyllabus((prev) =>
      prev.map((s) =>
        s.id === idOrCode ||
        (s.courseCode && s.courseCode.toLowerCase() === idOrCode.toLowerCase())
          ? { ...s, deletedAt: now, updatedAt: now }
          : s
      )
    );
  };

  // ─── Marks Handlers ─────────────────────────────────────────────────────────
  const handleAddMark = (newMark: Omit<Mark, 'id'>) => {
    const now = new Date().toISOString();
    const item: Mark = { ...newMark, id: 'mk-' + Date.now(), updatedAt: now, deletedAt: null };
    setMarks((prev) => [item, ...prev]);
  };

  const handleUpdateMark = (updated: Mark) => {
    const now = new Date().toISOString();
    const stamped: Mark = { ...updated, updatedAt: now, deletedAt: null };
    setMarks((prev) => prev.map((m) => (m.id === updated.id ? stamped : m)));
  };

  const handleDeleteMark = (id: string) => {
    const now = new Date().toISOString();
    setMarks((prev) =>
      prev.map((m) => (m.id === id ? { ...m, deletedAt: now, updatedAt: now } : m))
    );
  };

  // ─── Course Weightage Handlers ──────────────────────────────────────────────
  const handleAddCourseWeightage = (w: Omit<CourseWeightage, 'id'>) => {
    const now = new Date().toISOString();
    const item: CourseWeightage = { ...w, id: 'cw-' + Date.now(), updatedAt: now, deletedAt: null };
    setCourseWeightages((prev) => [item, ...prev]);
  };

  const handleUpdateCourseWeightage = (updated: CourseWeightage) => {
    const now = new Date().toISOString();
    const stamped: CourseWeightage = { ...updated, updatedAt: now, deletedAt: null };
    setCourseWeightages((prev) => prev.map((w) => (w.id === updated.id ? stamped : w)));
  };

  const handleDeleteCourseWeightage = (id: string) => {
    const now = new Date().toISOString();
    setCourseWeightages((prev) =>
      prev.map((w) => (w.id === id ? { ...w, deletedAt: now, updatedAt: now } : w))
    );
  };

  // ─── Study Task Handlers ────────────────────────────────────────────────────
  const handleAddStudyTask = (newTask: Omit<StudyTask, 'id'>) => {
    const now = new Date().toISOString();
    const item: StudyTask = { ...newTask, id: 'st-' + Date.now(), updatedAt: now, deletedAt: null };
    setStudyTasks((prev) => [item, ...prev]);
  };

  const handleUpdateStudyTask = (updated: StudyTask) => {
    const now = new Date().toISOString();
    const stamped: StudyTask = { ...updated, updatedAt: now, deletedAt: null };
    setStudyTasks((prev) => prev.map((t) => (t.id === updated.id ? stamped : t)));
  };

  const handleDeleteStudyTask = (id: string) => {
    const now = new Date().toISOString();
    setStudyTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, deletedAt: now, updatedAt: now } : t))
    );
  };

  // ─── Study Session Handlers ─────────────────────────────────────────────────
  const handleAddStudySession = (newSession: Omit<StudySession, 'id'>) => {
    const now = new Date().toISOString();
    const item: StudySession = { ...newSession, id: 'ss-' + Date.now(), updatedAt: now, deletedAt: null };
    setStudySessions((prev) => [item, ...prev]);
  };

  // ─── Calendar Event Handlers ────────────────────────────────────────────────
  const handleAddCalendarEvent = (newEvent: Omit<CalendarEvent, 'id'>) => {
    const now = new Date().toISOString();
    const item: CalendarEvent = { ...newEvent, id: 'ce-' + Date.now(), updatedAt: now, deletedAt: null };
    setCalendarEvents((prev) => [item, ...prev]);
  };

  const handleDeleteCalendarEvent = (id: string) => {
    const now = new Date().toISOString();
    setCalendarEvents((prev) =>
      prev.map((e) => (e.id === id ? { ...e, deletedAt: now, updatedAt: now } : e))
    );
  };

  // ─── Backup Import Handler ──────────────────────────────────────────────────
  const handleImportBackupData = (data: Record<string, unknown>) => {
    if (data.classes && Array.isArray(data.classes)) setClasses(data.classes as ClassItem[]);
    if (data.assignments && Array.isArray(data.assignments)) setAssignments(data.assignments as Assignment[]);
    if (data.exams && Array.isArray(data.exams)) setExams(data.exams as ExamItem[]);
    if (data.syllabus && Array.isArray(data.syllabus)) setSyllabus(data.syllabus as SyllabusSubject[]);
    if (data.notes && Array.isArray(data.notes)) setNotes(data.notes as ClassNote[]);
    if (data.questionPapers && Array.isArray(data.questionPapers)) setQuestionPapers(data.questionPapers as QuestionPaper[]);
    if (data.attendanceSubjects && Array.isArray(data.attendanceSubjects)) setAttendanceSubjects(data.attendanceSubjects as AttendanceSubject[]);
    if (data.bankQuestions && Array.isArray(data.bankQuestions)) setBankQuestions(data.bankQuestions as BankQuestion[]);
    if (data.revisionCards && Array.isArray(data.revisionCards)) setRevisionCards(data.revisionCards as RevisionCard[]);
    if (data.marks && Array.isArray(data.marks)) setMarks(data.marks as Mark[]);
    if (data.courseWeightages && Array.isArray(data.courseWeightages)) setCourseWeightages(data.courseWeightages as CourseWeightage[]);
    if (data.studyTasks && Array.isArray(data.studyTasks)) setStudyTasks(data.studyTasks as StudyTask[]);
    if (data.studySessions && Array.isArray(data.studySessions)) setStudySessions(data.studySessions as StudySession[]);
    if (data.calendarEvents && Array.isArray(data.calendarEvents)) setCalendarEvents(data.calendarEvents as CalendarEvent[]);
  };

  const getAllAppData = React.useCallback((): Record<string, unknown> => ({
    classes,
    assignments,
    exams,
    syllabus,
    settings,
    notes,
    questionPapers,
    attendanceSubjects,
    bankQuestions,
    revisionCards,
    marks,
    courseWeightages,
    studyTasks,
    studySessions,
    calendarEvents,
  }), [
    classes,
    assignments,
    exams,
    syllabus,
    settings,
    notes,
    questionPapers,
    attendanceSubjects,
    bankQuestions,
    revisionCards,
    marks,
    courseWeightages,
    studyTasks,
    studySessions,
    calendarEvents,
  ]);

  // Google Drive Cloud Sync: Debounced Changes (Lazy token access only when user modifies data after launch)
  const hasMountedForBackupRef = useRef(false);

  useEffect(() => {
    if (!hasMountedForBackupRef.current) {
      hasMountedForBackupRef.current = true;
      return;
    }

    const driveStatus = getDriveSyncStatus();
    if (!driveStatus.isConnected || (typeof navigator !== 'undefined' && !navigator.onLine)) return;

    const timer = setTimeout(() => {
      const data = getAllAppData();
      backupToDrive(data).catch(() => {});
    }, 15000); // 15-second debounce

    return () => clearTimeout(timer);
  }, [
    classes,
    assignments,
    exams,
    notes,
    questionPapers,
    attendanceSubjects,
    bankQuestions,
    revisionCards,
    marks,
    courseWeightages,
    studyTasks,
    studySessions,
    calendarEvents,
    getAllAppData,
  ]);

  const pendingTasksCount = React.useMemo(
    () => activeAssignments.filter((a) => !a.completed).length,
    [activeAssignments]
  );

  const overdueTasksCount = React.useMemo(() => {
    const now = Date.now();
    return activeAssignments.filter((a) => {
      if (a.completed || !a.dueDate) return false;
      const dueTime = new Date(a.dueDate).getTime();
      return !isNaN(dueTime) && dueTime < now;
    }).length;
  }, [activeAssignments]);

  const unsortedFilesCount = React.useMemo(() => {
    const allFiles = [...activeNotes, ...activeQuestionPapers];
    return allFiles.filter((f) => {
      const code = (f.courseCode || '').trim().toUpperCase();
      return (
        !code ||
        code === 'UNSORTED' ||
        code === 'GENERAL' ||
        (f as { categorisedBy?: string }).categorisedBy === 'unsorted'
      );
    }).length;
  }, [activeNotes, activeQuestionPapers]);

  // Tab scroll position preservation across tab switches
  const homeScrollRef = useRef<HTMLDivElement>(null);
  const classesScrollRef = useRef<HTMLDivElement>(null);
  const tasksScrollRef = useRef<HTMLDivElement>(null);
  const notesScrollRef = useRef<HTMLDivElement>(null);
  const doubtScrollRef = useRef<HTMLDivElement>(null);
  const tabScrollPositions = useRef<Record<string, number>>({});

  const handleTabScroll = (tab: string, e: React.UIEvent<HTMLDivElement>) => {
    tabScrollPositions.current[tab] = e.currentTarget.scrollTop;
  };

  useEffect(() => {
    const refMap: Record<string, React.RefObject<HTMLDivElement>> = {
      home: homeScrollRef,
      classes: classesScrollRef,
      tasks: tasksScrollRef,
      notes: notesScrollRef,
      doubt: doubtScrollRef,
    };
    const targetRef = refMap[currentTab];
    if (targetRef?.current) {
      const saved = tabScrollPositions.current[currentTab] || 0;
      targetRef.current.scrollTop = saved;
      // Post-reflow frame restoration ensures scroll stability when un-hiding tab
      requestAnimationFrame(() => {
        if (targetRef.current) {
          targetRef.current.scrollTop = saved;
        }
      });
    }
  }, [currentTab]);

  // Check if any modal, bottom sheet, drawer, overlay, or virtual keyboard is active
  const isAnyOverlayOrModalOpen = Boolean(
    isQuickActionSheetOpen ||
    isSettingsOpen ||
    isEmailDrafterOpen ||
    isWorkloadModalOpen ||
    isAddClassModalOpen ||
    selectedTopicForModal ||
    selectedSubjectHubCode ||
    selectedClassForDetails ||
    isHubMenuOpen ||
    isKeyboardOpen
  );

  // Short splash until the persistent identity check finishes: returning users NEVER see the login page
  if (isAuthInitializing) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#15171C] text-[#F5F7FA]">
        <div className="w-20 h-20 rounded-[26px] bg-gradient-to-tr from-[#1D2128] via-[#252A33] to-[#1D2128] border border-white/10 flex items-center justify-center shadow-2xl p-2.5 overflow-hidden animate-pulse">
          <img
            src="/edutrack-logo.jpg"
            alt="EduTrack Logo"
            className="w-full h-full object-cover rounded-[18px]"
            onError={(e) => {
              (e.currentTarget as HTMLElement).style.display = 'none';
              const fallback = e.currentTarget.parentElement?.querySelector('.logo-fallback');
              if (fallback) (fallback as HTMLElement).style.display = 'flex';
            }}
          />
          <div className="logo-fallback hidden w-full h-full items-center justify-center text-[#8EA6C4]">
            <GraduationCap className="w-10 h-10 stroke-[1.8]" />
          </div>
        </div>
        <h1 className="mt-4 text-xl font-bold tracking-tight text-[#F5F7FA] font-sans">
          EduTrack
        </h1>
        <p className="mt-1 text-xs text-[#8EA6C4] font-medium tracking-wide">
          Your academics, organised.
        </p>
      </div>
    );
  }

  if (!hasMadeLoginChoice) {
    return (
      <LoginPage
        onSignInSuccess={() => {
          setHasMadeLoginChoice(true);
        }}
        onNotNow={() => {
          setHasMadeLoginChoice(true);
        }}
        getAllAppData={getAllAppData}
        onDataRestored={handleImportBackupData}
      />
    );
  }

  return (
    <div
      className="h-[100dvh] max-h-[100dvh] w-full flex justify-center font-sans antialiased overflow-hidden"
      style={{ background: 'var(--bg)', color: 'var(--ink)' }}
    >
      {/* Responsive App Container */}
      <div
        className="w-full max-w-full sm:max-w-2xl md:max-w-3xl lg:max-w-4xl h-full max-h-full flex flex-col relative sm:border-x sm:border-[var(--line)] overflow-hidden"
        style={{
          background: 'var(--bg)',
          color: 'var(--ink)',
        }}
      >
        {/* Active Foreground Alarm Toast Banner */}
        {activeAlarmToast && (
          <div className="fixed top-3 left-1/2 -translate-x-1/2 w-11/12 max-w-sm z-50 animate-fade-in font-sans">
            <div
              className="p-4 rounded-2xl flex items-center justify-between space-x-3 shadow-lg"
              style={{
                background: 'var(--card)',
                border: '1px solid var(--line)',
                color: 'var(--ink)',
              }}
            >
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: 'var(--accsoft)', color: 'var(--acc)' }}
              >
                <Bell className="w-5 h-5" />
              </div>
              <div
                className="min-w-0 flex-1 cursor-pointer"
                onClick={() => {
                  setSelectedClassForDetails(activeAlarmToast.cls);
                  setActiveAlarmToast(null);
                }}
              >
                <div className="flex items-center space-x-1.5">
                  <span className="pill ok">
                    In {activeAlarmToast.minsLeft} min
                  </span>
                  <span className="text-xs font-mono" style={{ color: 'var(--mut)' }}>
                    {activeAlarmToast.cls.startTime}
                  </span>
                </div>
                <p
                  className="text-sm font-semibold truncate mt-0.5"
                  style={{ color: 'var(--ink)' }}
                >
                  {activeAlarmToast.cls.title}
                </p>
                <p className="text-xs" style={{ color: 'var(--mut)' }}>
                  {activeAlarmToast.cls.room || 'Classroom'}
                </p>
              </div>
              <button
                onClick={() => setActiveAlarmToast(null)}
                className="p-1.5 rounded-xl shrink-0 cursor-pointer"
                style={{ color: 'var(--mut)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Header */}
        <Header
          settings={settings}
          isTodayTab={['home', 'today'].includes(currentTab)}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenQuickAction={() => setIsQuickActionSheetOpen(true)}
          onNavigateToAlerts={() => handleNavigate('alerts')}
          onNavigateToSearch={() => handleNavigate('search')}
          onNavigateToTab={(tab) => handleNavigate(tab)}
          onOpenStudyBuddyModal={() => setIsBuddyModalOpen(true)}
          unreadAlertsCount={pendingTasksCount}
          isHubMenuOpen={isHubMenuOpen}
          onHubMenuOpenChange={setIsHubMenuOpen}
        />

        {/* Main View Area with Tab Scroll Preservation */}
        <main className="flex-1 min-h-0 w-full max-w-full overflow-hidden flex flex-col relative box-border">
          {/* 1. Today Tab */}
          <div
            ref={homeScrollRef}
            onScroll={(e) => handleTabScroll('home', e)}
            data-scroll-container="home"
            className={`flex-1 min-h-0 w-full max-w-full overflow-x-hidden px-4 pt-3 pb-44 sm:pb-48 overflow-y-auto box-border ${
              ['home', 'today'].includes(currentTab) ? 'block' : 'hidden'
            }`}
            style={{
              WebkitOverflowScrolling: 'touch',
              touchAction: 'pan-y',
              overscrollBehaviorY: 'contain',
            }}
          >
            <HomeView
              classes={activeClasses}
              assignments={activeAssignments}
              exams={activeExams}
              attendanceSubjects={activeAttendanceSubjects}
              studySessions={activeStudySessions}
              studyTasks={activeStudyTasks}
              settings={settings}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onNavigate={handleNavigate}
              onToggleAssignment={handleToggleAssignment}
              onSelectClassDetails={(cls) => setSelectedClassForDetails(cls)}
              onOpenAddClass={() => setIsAddClassModalOpen(true)}
              onOpenWorkloadModal={() => setIsWorkloadModalOpen(true)}
              onOpenEmailDrafter={handleOpenEmailDrafter}
              onOpenSubjectHub={handleOpenSubjectHub}
              onMarkPresentSubject={handleMarkPresentSubject}
              freeGroupNow={freeGroupNow}
              onOpenGroups={() => {
                setClassesSegment('groups');
                handleNavigate('classes');
              }}
            />
          </div>

          {/* 2. Classes Tab (Merged Timetable + Attendance) */}
          <div
            ref={classesScrollRef}
            onScroll={(e) => handleTabScroll('classes', e)}
            data-scroll-container="classes"
            className={`flex-1 min-h-0 w-full max-w-full overflow-x-hidden px-4 pt-3 pb-44 sm:pb-48 overflow-y-auto box-border ${
              ['classes', 'schedule', 'timetable', 'attendance'].includes(currentTab)
                ? 'block'
                : 'hidden'
            }`}
            style={{
              WebkitOverflowScrolling: 'touch',
              touchAction: 'pan-y',
              overscrollBehaviorY: 'contain',
            }}
          >
            <ClassesView
              classes={activeClasses}
              attendanceSubjects={activeAttendanceSubjects}
              groups={groups}
              initialSegment={classesSegment}
              onOpenAddClass={() => setIsAddClassModalOpen(true)}
              onSelectClassDetails={(cls) => setSelectedClassForDetails(cls)}
              onUpdateSubject={handleUpdateAttendanceSubject}
              onAddSubject={handleAddAttendanceSubject}
              onDeleteSubject={handleDeleteAttendanceSubject}
              onCreateGroup={(name, includeMe) => {
                const me = includeMe
                  ? cardToMember(
                      buildTimetableCard({
                        id: getOrCreateLocalMemberId(),
                        displayName: settings.userName || 'You',
                        color: pickColorForNewMember([]),
                        classes: activeClasses,
                        includeClassNames: false,
                      })
                    )
                  : undefined;
                const { groups: next } = createGroup(groups, name, me);
                updateGroups(next);
              }}
              onDeleteGroup={(gid) => updateGroups(deleteGroup(groups, gid))}
              onRemoveGroupMember={(gid, mid) =>
                updateGroups(removeMemberFromGroup(groups, gid, mid))
              }
              onAddSelfToGroup={(gid, me) => {
                const res = upsertMemberIntoGroup(groups, gid, me);
                if (res.ok) updateGroups(res.groups);
              }}
              onOpenShareCard={() => setIsShareCardModalOpen(true)}
              onOpenImportCard={() =>
                setImportModalState({ isOpen: true, card: null, error: null })
              }
              onNavigateToImport={() => handleNavigate('import')}
              onOpenEmailDrafter={handleOpenEmailDrafter}
              onOpenSubjectHub={handleOpenSubjectHub}
              onBack={handleBack}
            />
          </div>

          {/* 3. Tasks Tab */}
          <div
            ref={tasksScrollRef}
            onScroll={(e) => handleTabScroll('tasks', e)}
            data-scroll-container="tasks"
            className={`flex-1 min-h-0 w-full max-w-full overflow-x-hidden px-4 pt-3 pb-44 sm:pb-48 overflow-y-auto box-border ${
              ['tasks', 'exams', 'study', 'calendar'].includes(currentTab)
                ? 'block'
                : 'hidden'
            }`}
            style={{
              WebkitOverflowScrolling: 'touch',
              touchAction: 'pan-y',
              overscrollBehaviorY: 'contain',
            }}
          >
            <TasksView
              assignments={activeAssignments}
              exams={activeExams}
              classes={activeClasses}
              attendanceSubjects={activeAttendanceSubjects}
              studyTasks={activeStudyTasks}
              calendarEvents={activeCalendarEvents}
              initialSubTab={tasksSubTab}
              initialCourseCode={prefilledCourseCode}
              onAddAssignment={handleAddAssignment}
              onToggleAssignment={handleToggleAssignment}
              onDeleteAssignment={handleDeleteAssignment}
              onUpdateAssignment={handleUpdateAssignment}
              onAddExam={handleAddExam}
              onDeleteExam={handleDeleteExam}
              onAddStudyTask={handleAddStudyTask}
              onUpdateStudyTask={handleUpdateStudyTask}
              onDeleteStudyTask={handleDeleteStudyTask}
              onAddCalendarEvent={handleAddCalendarEvent}
              onDeleteCalendarEvent={handleDeleteCalendarEvent}
              onOpenEmailDrafter={handleOpenEmailDrafter}
              onOpenSubjectHub={handleOpenSubjectHub}
              onOpenDoubtAssistant={(code, question) => {
                handleNavigate('doubt', { courseCode: code, question });
              }}
              onNavigate={handleNavigate}
            />
          </div>

          {/* 4. Files Tab */}
          <div
            ref={notesScrollRef}
            onScroll={(e) => handleTabScroll('notes', e)}
            data-scroll-container="notes"
            className={`flex-1 min-h-0 w-full max-w-full overflow-x-hidden px-4 pt-3 pb-44 sm:pb-48 overflow-y-auto box-border ${
              ['notes', 'questions', 'revision', 'syllabus'].includes(currentTab)
                ? 'block'
                : 'hidden'
            }`}
            style={{
              WebkitOverflowScrolling: 'touch',
              touchAction: 'pan-y',
              overscrollBehaviorY: 'contain',
            }}
          >
            <NotesAndPapersTab
              notes={activeNotes}
              questionPapers={activeQuestionPapers}
              classes={activeClasses}
              syllabus={activeSyllabus}
              bankQuestions={activeBankQuestions}
              revisionCards={activeRevisionCards}
              apiKey={settings.apiKey}
              initialSubTab={filesSubTab}
              initialCourseCode={prefilledCourseCode}
              onAddNote={handleAddNote}
              onUpdateNote={handleUpdateNote}
              onToggleStarNote={handleToggleStarNote}
              onDeleteNote={handleDeleteNote}
              onAddQuestionPaper={handleAddQuestionPaper}
              onUpdateQuestionPaper={handleUpdateQuestionPaper}
              onDeleteQuestionPaper={handleDeleteQuestionPaper}
              onSaveSyllabus={handleSaveSyllabusSubject}
              onDeleteSyllabus={handleDeleteSyllabusSubject}
              onAddBankQuestion={handleAddBankQuestion}
              onUpdateBankQuestion={handleUpdateBankQuestion}
              onDeleteBankQuestion={handleDeleteBankQuestion}
              onAddRevisionCard={handleAddRevisionCard}
              onToggleFavoriteCard={handleToggleFavoriteCard}
              onDeleteRevisionCard={handleDeleteRevisionCard}
              onCardViewed={handleCardViewed}
              onSelectTag={handleOpenTopic}
              onOpenDoubtAssistant={(code, question, opts) => {
                handleNavigate('doubt', {
                  courseCode: code,
                  question,
                  fileId: opts?.fileId,
                  scopeMode: opts?.scopeMode,
                });
              }}
              onNavigateToImport={() => handleNavigate('import')}
            />
          </div>

          {/* 5. AI Tab */}
          <div
            ref={doubtScrollRef}
            onScroll={(e) => handleTabScroll('doubt', e)}
            data-scroll-container="doubt"
            className={`flex-1 min-h-0 w-full max-w-full overflow-x-hidden px-4 pt-3 pb-44 sm:pb-48 overflow-y-auto box-border ${
              currentTab === 'doubt' ? 'block' : 'hidden'
            }`}
            style={{
              WebkitOverflowScrolling: 'touch',
              touchAction: 'pan-y',
              overscrollBehaviorY: 'contain',
            }}
          >
            <StudyWithGeminiView
              notes={activeNotes}
              questionPapers={activeQuestionPapers}
              syllabus={activeSyllabus}
              initialCourseCode={
                prefilledCourseCode ||
                (doubtSubjectFilter !== 'all'
                  ? doubtSubjectFilter
                  : selectedSubjectHubCode || undefined)
              }
              initialFileId={prefilledAiFileId}
              initialPrompt={prefilledAiQuestion}
              onNavigate={handleNavigate}
            />
          </div>

          {/* Secondary Views (Rendered dynamically when active) */}
          {!['home', 'today', 'classes', 'schedule', 'timetable', 'attendance', 'tasks', 'exams', 'study', 'calendar', 'notes', 'questions', 'revision', 'syllabus', 'doubt'].includes(
            currentTab
          ) && (
            <div
              data-scroll-container="secondary"
              className="flex-1 min-h-0 w-full max-w-full overflow-x-hidden px-4 pt-3 pb-44 sm:pb-48 overflow-y-auto box-border"
              style={{
                WebkitOverflowScrolling: 'touch',
                touchAction: 'pan-y',
                overscrollBehaviorY: 'contain',
              }}
            >
              {currentTab === 'alerts' && (
                <AlertsView
                  classes={activeClasses}
                  assignments={activeAssignments}
                  exams={activeExams}
                  settings={settings}
                  onOpenSettings={() => setIsSettingsOpen(true)}
                  onBack={handleBack}
                />
              )}

              {currentTab === 'import' && (
                <VideoImportTab
                  apiKey={settings.apiKey}
                  onImportClasses={handleImportClasses}
                  onNavigate={handleNavigate}
                  onOpenSettings={() => setIsSettingsOpen(true)}
                />
              )}

              {currentTab === 'command' && (
                <CommandCenterView
                  classes={activeClasses}
                  assignments={activeAssignments}
                  exams={activeExams}
                  attendanceSubjects={activeAttendanceSubjects}
                  studyTasks={activeStudyTasks}
                  studySessions={activeStudySessions}
                  marks={activeMarks}
                  userName={settings.userName}
                  onNavigate={handleNavigate}
                  onOpenSubjectHub={handleOpenSubjectHub}
                  onSelectClassDetails={(cls) => setSelectedClassForDetails(cls)}
                />
              )}

              {currentTab === 'marks' && (
                <MarksTrackerView
                  marks={activeMarks}
                  courseWeightages={activeCourseWeightages}
                  classes={activeClasses}
                  exams={activeExams}
                  onAddMark={handleAddMark}
                  onUpdateMark={handleUpdateMark}
                  onDeleteMark={handleDeleteMark}
                  onAddCourseWeightage={handleAddCourseWeightage}
                  onUpdateCourseWeightage={handleUpdateCourseWeightage}
                  onDeleteCourseWeightage={handleDeleteCourseWeightage}
                  onNavigate={handleNavigate}
                  onBack={handleBack}
                />
              )}

              {currentTab === 'progress' && (
                <SemesterProgressView
                  classes={activeClasses}
                  assignments={activeAssignments}
                  exams={activeExams}
                  attendanceSubjects={activeAttendanceSubjects}
                  syllabus={activeSyllabus}
                  bankQuestions={activeBankQuestions}
                  revisionCards={activeRevisionCards}
                  studySessions={activeStudySessions}
                  marks={activeMarks}
                  onNavigate={handleNavigate}
                  onOpenSubjectHub={handleOpenSubjectHub}
                  onBack={handleBack}
                />
              )}

              {currentTab === 'search' && (
                <GlobalSearchView
                  classes={activeClasses}
                  assignments={activeAssignments}
                  exams={activeExams}
                  attendanceSubjects={activeAttendanceSubjects}
                  notes={activeNotes}
                  questionPapers={activeQuestionPapers}
                  bankQuestions={activeBankQuestions}
                  revisionCards={activeRevisionCards}
                  studyTasks={activeStudyTasks}
                  marks={activeMarks}
                  syllabus={activeSyllabus}
                  onNavigate={handleNavigate}
                  onOpenSubjectHub={handleOpenSubjectHub}
                  onOpenTopic={handleOpenTopic}
                  onBack={handleBack}
                />
              )}

              {currentTab === 'focus' && (
                <StudySessionView
                  studySessions={activeStudySessions}
                  studyTasks={activeStudyTasks}
                  classes={activeClasses}
                  onAddStudySession={handleAddStudySession}
                  onUpdateStudyTask={handleUpdateStudyTask}
                  onNavigate={handleNavigate}
                  onBack={handleBack}
                />
              )}

              {currentTab === 'backup' && (
                <BackupExportView
                  classes={activeClasses}
                  assignments={activeAssignments}
                  exams={activeExams}
                  syllabus={activeSyllabus}
                  settings={settings}
                  notes={activeNotes}
                  questionPapers={activeQuestionPapers}
                  attendanceSubjects={activeAttendanceSubjects}
                  bankQuestions={activeBankQuestions}
                  revisionCards={activeRevisionCards}
                  marks={activeMarks}
                  courseWeightages={activeCourseWeightages}
                  studyTasks={activeStudyTasks}
                  studySessions={activeStudySessions}
                  calendarEvents={activeCalendarEvents}
                  onImportData={handleImportBackupData}
                  onBack={handleBack}
                />
              )}

              {currentTab === 'goals' && (
                <GoalsView
                  classes={activeClasses}
                  onBack={handleBack}
                  onNavigate={handleNavigate}
                />
              )}

              {currentTab === 'study-buddy' && (
                <StudyBuddyView
                  onBack={handleBack}
                  onNavigate={handleNavigate}
                  onOpenBuddyModal={() => setIsBuddyModalOpen(true)}
                  exams={activeExams}
                  assignments={activeAssignments}
                  syllabus={activeSyllabus}
                  notes={activeNotes}
                  questionPapers={activeQuestionPapers}
                />
              )}
            </div>
          )}
        </main>

        {/* Bottom Navigation (Hidden when keyboard is active to prevent displacement) */}
        <div className={isKeyboardOpen ? 'hidden' : 'block'}>
          <Navigation
            currentTab={currentTab}
            onSelectTab={(tab) => {
              if (tab === 'email') {
                handleOpenEmailDrafter();
              } else {
                handleNavigate(tab);
              }
            }}
            pendingTasksCount={pendingTasksCount}
            overdueTasksCount={overdueTasksCount}
            unsortedFilesCount={unsortedFilesCount}
          />
        </div>

        {/* Exit Toast Banner */}
        {exitToastVisible && (
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 animate-fade-in font-sans pointer-events-none">
            <div className="px-4 py-2 rounded-xl bg-[#15171C]/90 text-white text-xs font-medium border border-white/10 shadow-lg backdrop-blur-md">
              Press back again to exit EduTrack
            </div>
          </div>
        )}

        {/* Quick Action Sheet */}
        <QuickActionSheet
          isOpen={isQuickActionSheetOpen}
          onClose={() => setIsQuickActionSheetOpen(false)}
          onAddTask={() => {
            setIsQuickActionSheetOpen(false);
            handleNavigate('tasks', { subTab: 'tasks' });
          }}
          onUploadFile={() => {
            setIsQuickActionSheetOpen(false);
            handleNavigate('notes', { subTab: 'notes' });
          }}
          onScanNotes={() => {
            setIsQuickActionSheetOpen(false);
            handleNavigate('import');
          }}
          onMarkAttendance={() => {
            setIsQuickActionSheetOpen(false);
            handleNavigate('classes');
          }}
          onAddNote={() => {
            setIsQuickActionSheetOpen(false);
            handleNavigate('notes', { subTab: 'notes' });
          }}
          onAddExam={() => {
            setIsQuickActionSheetOpen(false);
            handleNavigate('tasks', { subTab: 'exams' });
          }}
          onStartFocus={() => {
            setIsQuickActionSheetOpen(false);
            handleNavigate('focus');
          }}
          onAskAI={() => {
            setIsQuickActionSheetOpen(false);
            handleNavigate('doubt');
          }}
        />

        {/* Modals */}
        <ClassDetailsModal
          classItem={selectedClassForDetails}
          isOpen={!!selectedClassForDetails}
          onClose={() => setSelectedClassForDetails(null)}
          onUpdateClass={handleUpdateClass}
          onDeleteClass={handleDeleteClass}
          onNavigateToNotes={() => {
            setSelectedClassForDetails(null);
            handleNavigate('notes');
          }}
          onOpenEmailDrafter={handleOpenEmailDrafter}
          onOpenSubjectHub={handleOpenSubjectHub}
        />

        <EmailDrafterModal
          isOpen={isEmailDrafterOpen}
          onClose={() => setIsEmailDrafterOpen(false)}
          classes={activeClasses}
          assignments={activeAssignments}
          attendanceSubjects={activeAttendanceSubjects}
          defaultCourseCode={emailDrafterContext.courseCode}
          defaultFacultyName={emailDrafterContext.facultyName}
          defaultPurpose={emailDrafterContext.purpose}
          defaultDetails={emailDrafterContext.details}
          apiKey={settings.apiKey}
          userName={settings.userName}
        />

        <WorkloadModal
          isOpen={isWorkloadModalOpen}
          onClose={() => setIsWorkloadModalOpen(false)}
          metrics={workloadMetrics}
          apiKey={settings.apiKey}
          onNavigateToTab={(tab) => {
            setIsWorkloadModalOpen(false);
            handleNavigate(tab);
          }}
        />

        <SubjectHubModal
          courseCode={selectedSubjectHubCode}
          isOpen={!!selectedSubjectHubCode}
          onClose={() => setSelectedSubjectHubCode(null)}
          classes={activeClasses}
          assignments={activeAssignments}
          exams={activeExams}
          notes={activeNotes}
          questionPapers={activeQuestionPapers}
          bankQuestions={activeBankQuestions}
          revisionCards={activeRevisionCards}
          attendanceSubjects={activeAttendanceSubjects}
          syllabus={activeSyllabus}
          marks={activeMarks}
          studyTasks={activeStudyTasks}
          onOpenEmailDrafter={handleOpenEmailDrafter}
          onOpenDoubtAssistant={(code) => {
            setSelectedSubjectHubCode(null);
            handleNavigate('doubt', { courseCode: code });
          }}
          onOpenUploadSyllabus={(code) => {
            setSelectedSubjectHubCode(null);
            handleNavigate('notes', { subTab: 'syllabus', courseCode: code });
          }}
          onNavigateToTab={(tab) => {
            setSelectedSubjectHubCode(null);
            handleNavigate(tab);
          }}
          onMarkPresent={handleMarkPresentSubject}
          onMarkAbsent={handleMarkAbsentSubject}
        />

        <ConnectedTopicModal
          tag={selectedTopicForModal}
          isOpen={!!selectedTopicForModal}
          onClose={() => setSelectedTopicForModal(null)}
          data={{
            notes: activeNotes,
            questionPapers: activeQuestionPapers,
            bankQuestions: activeBankQuestions,
            assignments: activeAssignments,
            revisionCards: activeRevisionCards,
            classes: activeClasses,
          }}
          onSelectSubTag={(tag) => setSelectedTopicForModal(tag)}
          onNavigateToTab={(tab) => {
            setSelectedTopicForModal(null);
            handleNavigate(tab);
          }}
        />

        <AddClassModal
          isOpen={isAddClassModalOpen}
          onClose={() => setIsAddClassModalOpen(false)}
          onAddClass={handleAddClass}
          onNavigateToImport={() => handleNavigate('import')}
          existingClasses={activeClasses}
        />

        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          settings={settings}
          onSaveSettings={setSettings}
          onOpenStudyBuddy={() => handleNavigate('study-buddy')}
          onResetOnboarding={() => setIsOnboardingOpen(true)}
          onSignOut={() => setHasMadeLoginChoice(false)}
          getAllAppData={getAllAppData}
          onDataRestored={handleImportBackupData}
        />

        <StudyBuddyModal
          isOpen={isBuddyModalOpen}
          onClose={() => setIsBuddyModalOpen(false)}
        />

        <ShareTimetableModal
          isOpen={isShareCardModalOpen}
          onClose={() => setIsShareCardModalOpen(false)}
          classes={activeClasses}
          defaultName={settings.userName || 'You'}
        />

        <ImportCardModal
          isOpen={importModalState.isOpen}
          onClose={() =>
            setImportModalState({ isOpen: false, card: null, error: null })
          }
          groups={groups}
          initialCard={importModalState.card}
          initialError={importModalState.error}
          onConfirmImport={(card, targetGroupId, newGroupName) => {
            const member = cardToMember(card);
            if (!targetGroupId) {
              const { groups: withNew, created } = createGroup(
                groups,
                newGroupName || 'Study Group',
                member
              );
              updateGroups(withNew);
              return { ok: true, message: `Added ${member.displayName} to ${created.name}.` };
            }
            const res = upsertMemberIntoGroup(groups, targetGroupId, member);
            if (res.ok) updateGroups(res.groups);
            return { ok: res.ok, message: res.message };
          }}
        />

        {/* ── Phase 9: First-run onboarding ── */}
        <OnboardingFlow
          isOpen={isOnboardingOpen}
          onComplete={(data) => {
            setIsOnboardingOpen(false);
            if (data.userName) {
              setSettings((prev) => ({ ...prev, userName: data.userName }));
            }
            if (data.wantsBuddy) {
              setIsBuddyModalOpen(true);
            }
            // Pre-seed subject colours for any existing classes
            preSeedSubjectColors(activeClasses.map((c) => c.code).filter(Boolean));
          }}
          onSkip={() => {
            setIsOnboardingOpen(false);
            preSeedSubjectColors(activeClasses.map((c) => c.code).filter(Boolean));
          }}
          onGoToTimetable={() => handleNavigate('classes')}
          onOpenBuddyModal={() => setIsBuddyModalOpen(true)}
        />

      </div>
    </div>
  );
};

export default App;
