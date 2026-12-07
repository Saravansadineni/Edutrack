import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Trash2,
  Check,
  Calendar as CalendarIcon,
  Clock,
  Plus,
  CheckSquare,
  Layers,
  ChevronDown,
  ChevronUp,
  MapPin,
  BookOpen,
  Sparkles,
  AlertCircle,
  X,
  RotateCcw,
  Bell,
  Target,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import {
  Assignment,
  ExamItem,
  ClassItem,
  AttendanceSubject,
  StudyTask,
  CalendarEvent,
  TabType,
  EmailPurpose,
  Goal,
  GoalLog,
  Course,
} from '../types';
import { triggerHaptic } from '../services/soundService';
import { getGoals, getGoalLogs, toggleGoalCompletion, getTodayDateString } from '../services/goalService';
import { EduModal } from './ui/EduModal';
import { EduInput } from './ui/EduInput';
import { EduSelect } from './ui/EduSelect';
import { EduTextArea } from './ui/EduTextArea';
import { AcademicCalendarView } from './AcademicCalendarView';
import { parseQuickAddTask } from '../services/localParser';

interface TasksViewProps {
  assignments: Assignment[];
  exams: ExamItem[];
  classes?: ClassItem[];
  attendanceSubjects?: AttendanceSubject[];
  studyTasks?: StudyTask[];
  calendarEvents?: CalendarEvent[];
  initialSubTab?: 'tasks' | 'exams' | 'calendar';
  initialCourseCode?: string;
  onAddAssignment: (assignment: Omit<Assignment, 'id'>) => void;
  onToggleAssignment: (id: string) => void;
  onDeleteAssignment: (id: string) => void;
  onUpdateAssignment?: (assignment: Assignment) => void;
  onAddExam: (exam: Omit<ExamItem, 'id'>) => void;
  onDeleteExam: (id: string) => void;
  onAddStudyTask?: (task: Omit<StudyTask, 'id'>) => void;
  onUpdateStudyTask?: (task: StudyTask) => void;
  onDeleteStudyTask?: (id: string) => void;
  onAddCalendarEvent?: (event: Omit<CalendarEvent, 'id'>) => void;
  onDeleteCalendarEvent?: (id: string) => void;
  onOpenEmailDrafter?: (courseCode?: string, facultyName?: string, purpose?: EmailPurpose, details?: string) => void;
  onOpenSubjectHub?: (courseCode: string) => void;
  onOpenDoubtAssistant?: (courseCode?: string, initialQuestion?: string) => void;
  onNavigate?: (tab: TabType) => void;
}

type TaskSubTab = 'tasks' | 'exams' | 'calendar';
type FilterChip = 'all' | 'this_week' | 'labs' | 'study' | 'done';

export interface UnifiedTask {
  id: string;
  rawId: string;
  kind: 'assignment' | 'study';
  title: string;
  courseCode: string;
  dueDate: string;
  priority: 'urgent' | 'high' | 'medium' | 'normal' | 'low';
  completed: boolean;
  notes?: string;
  estimatedMinutes?: number;
  effortText: string;
  aiStartBy?: string;
}

export const TasksView: React.FC<TasksViewProps> = ({
  assignments,
  exams,
  classes = [],
  attendanceSubjects = [],
  studyTasks = [],
  calendarEvents = [],
  initialSubTab,
  initialCourseCode,
  onAddAssignment,
  onToggleAssignment,
  onDeleteAssignment,
  onUpdateAssignment,
  onAddExam,
  onDeleteExam,
  onAddStudyTask,
  onUpdateStudyTask,
  onDeleteStudyTask,
  onAddCalendarEvent,
  onDeleteCalendarEvent,
  onOpenEmailDrafter,
  onOpenSubjectHub,
  onOpenDoubtAssistant,
  onNavigate,
}) => {
  const [subTab, setSubTab] = useState<TaskSubTab>(initialSubTab || 'tasks');
  const [filterChip, setFilterChip] = useState<FilterChip>('all');
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState(false);

  // Phase 4 Requirement 1: Collapsible headers for Overdue, Today, This week, Later, Done.
  // Overdue is expanded by default. Done is collapsed by default.
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({
    overdue: false,
    today: false,
    thisWeek: false,
    later: false,
    done: true,
  });

  const toggleSection = (key: string) => {
    triggerHaptic('short');
    setCollapsedSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Phase 4 Requirement 3: 5-second Undo toast
  interface UndoToastData {
    message: string;
    undo: () => void;
  }
  const [undoToast, setUndoToast] = useState<UndoToastData | null>(null);
  const [undoCountdown, setUndoCountdown] = useState<number>(5);
  const undoTimeoutRef = useRef<NodeJS.Timeout | number | null>(null);
  const undoIntervalRef = useRef<NodeJS.Timeout | number | null>(null);

  const showUndoToast = (message: string, undoAction: () => void) => {
    if (undoTimeoutRef.current) clearTimeout(undoTimeoutRef.current as any);
    if (undoIntervalRef.current) clearInterval(undoIntervalRef.current as any);

    setUndoToast({ message, undo: undoAction });
    setUndoCountdown(5);

    undoIntervalRef.current = setInterval(() => {
      setUndoCountdown((prev) => {
        if (prev <= 1) {
          if (undoIntervalRef.current) clearInterval(undoIntervalRef.current as any);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    undoTimeoutRef.current = setTimeout(() => {
      setUndoToast(null);
    }, 5000);
  };

  useEffect(() => {
    return () => {
      if (undoTimeoutRef.current) clearTimeout(undoTimeoutRef.current as any);
      if (undoIntervalRef.current) clearInterval(undoIntervalRef.current as any);
    };
  }, []);

  // Modals
  const [isTaskBottomSheetOpen, setIsTaskBottomSheetOpen] = useState(false);
  const [isExamModalOpen, setIsExamModalOpen] = useState(false);
  const [selectedTaskForDetails, setSelectedTaskForDetails] = useState<UnifiedTask | null>(null);

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (initialCourseCode) setTaskCourseCode(initialCourseCode);
  }, [initialCourseCode]);

  // Quick Add state (Local rule-based NLP)
  const [quickAddText, setQuickAddText] = useState('');

  const userCourses: Course[] = useMemo(() => {
    if (!classes) return [];
    const map = new Map<string, Course>();
    for (const c of classes) {
      if (!c.code) continue;
      const upper = c.code.toUpperCase();
      if (!map.has(upper)) {
        map.set(upper, {
          id: c.id,
          name: c.title,
          code: upper,
          aliases: [c.code.toLowerCase(), c.title.toLowerCase()],
        });
      }
    }
    return Array.from(map.values());
  }, [classes]);

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickAddText.trim();
    if (!trimmed) return;

    const parsed = parseQuickAddTask(trimmed, userCourses);
    if (!parsed) return;
    triggerHaptic('short');

    const newDueDate = parsed.dueDate ? parsed.dueDate.slice(0, 10) : '';

    if (!parsed.needsUserConfirmation && parsed.confidence >= 0.7 && parsed.courseCode && newDueDate) {
      onAddAssignment({
        title: parsed.title,
        courseCode: parsed.courseCode,
        dueDate: newDueDate,
        priority: parsed.priority,
        completed: false,
        notes: `Quick Add [Time: ${parsed.dueTime || '18:00'}]`,
      });
      showUndoToast(`Added "${parsed.title}"`, () => {});
      setQuickAddText('');
      triggerHaptic('success');
    } else {
      // Ambiguous or missing critical fields: prefill modal so user can confirm
      const mappedPriority = parsed.priority === 'medium' ? 'normal' : parsed.priority;
      setTaskTitle(parsed.title);
      setTaskCourseCode(parsed.courseCode || '');
      setTaskDueDate(newDueDate);
      setTaskPriority(mappedPriority);
      setTaskKind(parsed.taskKind);
      setIsTaskBottomSheetOpen(true);
      setQuickAddText('');
    }
  };

  // Daily Goals state & integration
  const [dailyGoals, setDailyGoals] = useState<Goal[]>([]);
  const [dailyGoalLogs, setDailyGoalLogs] = useState<GoalLog[]>([]);
  const [isGoalsExpanded, setIsGoalsExpanded] = useState(true);

  const loadGoalsData = async () => {
    try {
      const [fetchedGoals, fetchedLogs] = await Promise.all([getGoals(), getGoalLogs()]);
      setDailyGoals(fetchedGoals.filter((g) => !g.archived));
      setDailyGoalLogs(fetchedLogs);
    } catch {
      // Fallback silently if storage unavailable
    }
  };

  useEffect(() => {
    loadGoalsData();
  }, []);

  const handleToggleDailyGoal = async (goal: Goal) => {
    triggerHaptic('medium');
    const todayStr = getTodayDateString();
    const isCurrentlyDone = dailyGoalLogs.some(
      (l) => l.goal_id === goal.id && l.date === todayStr && l.done
    );

    try {
      const result = await toggleGoalCompletion(goal.id, todayStr, goal.target_minutes || 0);
      if (result.done && !isCurrentlyDone) {
        confetti({
          particleCount: 35,
          spread: 60,
          origin: { y: 0.75 },
          colors: ['#3b5bff', '#1f9d6b', '#f5a524', '#8EA6C4'],
        });
      }
      setDailyGoalLogs((prev) => {
        const filtered = prev.filter((l) => !(l.goal_id === goal.id && l.date === todayStr));
        return result.log ? [...filtered, result.log] : filtered;
      });
    } catch (err) {
      console.error('[TasksView] Error toggling goal:', err);
    }
  };

  // Phase 4 Requirement 6: Add Task bottom sheet form state
  const [taskKind, setTaskKind] = useState<'assignment' | 'study'>('assignment');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskCourseCode, setTaskCourseCode] = useState('');
  const [taskDueDate, setTaskDueDate] = useState(
    new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10)
  );
  const [taskPriority, setTaskPriority] = useState<'urgent' | 'high' | 'normal' | 'low'>('normal');
  const [taskEffort, setTaskEffort] = useState<'30m' | '1h' | '2h' | '3h+'>('1h');
  const [taskReminder, setTaskReminder] = useState<'none' | 'day_before' | 'day_of_9am' | '2h_before'>('day_before');
  const [taskNotes, setTaskNotes] = useState('');

  // Exam form state
  const [examTitle, setExamTitle] = useState('');
  const [examCourseCode, setExamCourseCode] = useState('');
  const [examDate, setExamDate] = useState(
    new Date(Date.now() + 86400000 * 7).toISOString().slice(0, 10)
  );
  const [examRoom, setExamRoom] = useState('');
  const [examSyllabus, setExamSyllabus] = useState('');

  // Available subjects for dropdowns
  const availableCourses = useMemo(() => {
    const map = new Map<string, string>();
    classes.forEach((c) => {
      const code = (c.code || c.title || '').trim().toUpperCase();
      if (code) map.set(code, c.title || code);
    });
    attendanceSubjects.forEach((s) => {
      const code = s.courseCode.trim().toUpperCase();
      if (code && !map.has(code)) map.set(code, s.courseName || code);
    });
    return Array.from(map.entries()).map(([code, name]) => ({
      value: code,
      label: `${code} — ${name}`,
    }));
  }, [classes, attendanceSubjects]);

  // Compute effort string & AI start-by suggestion
  const getEffortText = (kind: 'assignment' | 'study', priority: string, minutes?: number, notes?: string): string => {
    if (minutes && minutes > 0) {
      if (minutes >= 60) {
        const hrs = (minutes / 60).toFixed(1).replace('.0', '');
        return `about ${hrs} ${hrs === '1' ? 'hour' : 'hours'}`;
      }
      return `about ${minutes} mins`;
    }
    if (notes && notes.includes('[Effort:')) {
      const match = notes.match(/\[Effort:\s*([^\]]+)\]/);
      if (match) return match[1];
    }
    if (priority === 'urgent') return 'about 2 hours';
    if (priority === 'high') return 'about 1.5 hours';
    if (priority === 'medium') return 'about 1 hour';
    return 'about 45 mins';
  };

  const computeAiStartBy = (priority: string, dueDate: string, isOverdue: boolean): string | undefined => {
    if (priority === 'urgent' || priority === 'high' || isOverdue) {
      const now = new Date();
      const todayStr = now.toISOString().slice(0, 10);
      if (isOverdue) return 'Start immediately (overdue!)';
      if (dueDate && dueDate.slice(0, 10) === todayStr) {
        return 'Start by today 3:30 PM (urgent)';
      }
      return 'Start by tonight 7:00 PM';
    }
    return undefined;
  };

  // Combine Assignments + Study Tasks into unified items
  const unifiedTasks = useMemo<UnifiedTask[]>(() => {
    const list: UnifiedTask[] = [];
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);

    // Assignments
    assignments.forEach((a) => {
      const isOverdue = !a.completed && Boolean(a.dueDate && a.dueDate.slice(0, 10) < todayStr);
      const effort = getEffortText('assignment', a.priority || 'normal', undefined, a.notes);
      list.push({
        id: 'assign-' + a.id,
        rawId: a.id,
        kind: 'assignment',
        title: a.title,
        courseCode: a.courseCode || 'GENERAL',
        dueDate: a.dueDate || '',
        priority: (a.priority as any) || 'normal',
        completed: a.completed,
        notes: a.notes,
        effortText: effort,
        aiStartBy: computeAiStartBy(a.priority || 'normal', a.dueDate || '', isOverdue),
      });
    });

    // Study Tasks
    studyTasks.forEach((st) => {
      const isOverdue = st.status !== 'completed' && Boolean(st.dueDate && st.dueDate.slice(0, 10) < todayStr);
      const effort = getEffortText('study', st.priority || 'medium', st.estimatedMinutes, st.notes);
      list.push({
        id: 'study-' + st.id,
        rawId: st.id,
        kind: 'study',
        title: st.title,
        courseCode: st.courseCode || 'STUDY',
        dueDate: st.dueDate || '',
        priority: (st.priority as any) || 'medium',
        completed: st.status === 'completed',
        notes: st.notes,
        estimatedMinutes: st.estimatedMinutes,
        effortText: effort,
        aiStartBy: computeAiStartBy(st.priority || 'medium', st.dueDate || '', isOverdue),
      });
    });

    return list;
  }, [assignments, studyTasks]);

  // Phase 4 Requirement 1 & 2: 5 groups with collapsible headers and wrapping filter chips
  const { overdueList, todayList, thisWeekList, laterList, doneList, chipCounts, totalFiltered } = useMemo(() => {
    const overdue: UnifiedTask[] = [];
    const today: UnifiedTask[] = [];
    const thisWeek: UnifiedTask[] = [];
    const later: UnifiedTask[] = [];
    const done: UnifiedTask[] = [];

    const now = new Date();
    // Device local YYYY-MM-DD
    const todayYear = now.getFullYear();
    const todayMonth = String(now.getMonth() + 1).padStart(2, '0');
    const todayDate = String(now.getDate()).padStart(2, '0');
    const todayStr = `${todayYear}-${todayMonth}-${todayDate}`;

    // End of current week (Sunday in device time zone)
    const currentDay = now.getDay();
    const daysUntilSunday = currentDay === 0 ? 0 : 7 - currentDay;
    const endOfWeekDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysUntilSunday);
    const endOfWeekYear = endOfWeekDate.getFullYear();
    const endOfWeekMonth = String(endOfWeekDate.getMonth() + 1).padStart(2, '0');
    const endOfWeekDay = String(endOfWeekDate.getDate()).padStart(2, '0');
    const weekEndStr = `${endOfWeekYear}-${endOfWeekMonth}-${endOfWeekDay}`;

    // Set of course codes that have at least one lab class
    const labCourseCodes = new Set(
      classes
        .filter((c) => c.classType === 'lab')
        .map((c) => (c.code || c.title || '').trim().toUpperCase())
        .filter(Boolean)
    );

    // Compute counts across all unified tasks for filter chips
    const chipCounts = {
      all: unifiedTasks.length,
      this_week: unifiedTasks.filter((item) => {
        const itemDate = item.dueDate ? item.dueDate.slice(0, 10) : '';
        return !item.completed && itemDate && itemDate >= todayStr && itemDate <= weekEndStr;
      }).length,
      labs: unifiedTasks.filter((item) => {
        const titleLower = item.title.toLowerCase();
        const codeUpper = (item.courseCode || '').trim().toUpperCase();
        const notesLower = (item.notes || '').toLowerCase();
        return labCourseCodes.has(codeUpper) || titleLower.includes('lab') || notesLower.includes('lab');
      }).length,
      study: unifiedTasks.filter(
        (item) => item.kind === 'study' || item.title.toLowerCase().includes('study') || item.title.toLowerCase().includes('revise')
      ).length,
      done: unifiedTasks.filter((item) => item.completed).length,
    };

    // Filter Chips: All, This week, Labs, Done (and Study)
    const filtered = unifiedTasks.filter((item) => {
      if (filterChip === 'all') return true;
      if (filterChip === 'this_week') {
        const itemDate = item.dueDate ? item.dueDate.slice(0, 10) : '';
        // Due between today and end of this week (Mon-Sun), excluding done
        return !item.completed && itemDate && itemDate >= todayStr && itemDate <= weekEndStr;
      }
      if (filterChip === 'labs') {
        const titleLower = item.title.toLowerCase();
        const codeUpper = (item.courseCode || '').trim().toUpperCase();
        const notesLower = (item.notes || '').toLowerCase();
        const isLinkedToLabClass = labCourseCodes.has(codeUpper);
        return isLinkedToLabClass || titleLower.includes('lab') || notesLower.includes('lab');
      }
      if (filterChip === 'study') {
        return item.kind === 'study' || item.title.toLowerCase().includes('study') || item.title.toLowerCase().includes('revise');
      }
      if (filterChip === 'done') {
        return item.completed;
      }
      return true;
    });

    filtered.forEach((item) => {
      if (item.completed) {
        done.push(item);
      } else {
        const itemDateStr = item.dueDate ? item.dueDate.slice(0, 10) : '';
        if (itemDateStr && itemDateStr < todayStr) {
          overdue.push(item);
        } else if (itemDateStr && itemDateStr === todayStr) {
          today.push(item);
        } else if (itemDateStr && itemDateStr <= weekEndStr) {
          thisWeek.push(item);
        } else {
          later.push(item);
        }
      }
    });

    overdue.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    today.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    thisWeek.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    later.sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));

    return {
      overdueList: overdue,
      todayList: today,
      thisWeekList: thisWeek,
      laterList: later,
      doneList: done,
      chipCounts,
      totalFiltered: filtered.length,
    };
  }, [unifiedTasks, filterChip, classes]);

  // Handle task completion toggle with confetti & 5s Undo toast
  const handleToggleUnified = (item: UnifiedTask, withUndo = true) => {
    triggerHaptic('short');
    if (item.kind === 'assignment') {
      onToggleAssignment(item.rawId);
      if (!item.completed) {
        confetti({ particleCount: 35, spread: 45, origin: { y: 0.8 } });
      }
      if (withUndo) {
        showUndoToast(
          item.completed ? `Unchecked "${item.title}"` : `Completed "${item.title}"`,
          () => onToggleAssignment(item.rawId)
        );
      }
    } else if (onUpdateStudyTask) {
      const original = studyTasks.find((t) => t.id === item.rawId);
      if (original) {
        const newStatus = item.completed ? 'not_started' : 'completed';
        onUpdateStudyTask({
          ...original,
          status: newStatus,
        });
        if (!item.completed) {
          confetti({ particleCount: 35, spread: 45, origin: { y: 0.8 } });
        }
        if (withUndo) {
          showUndoToast(
            item.completed ? `Reopened "${item.title}"` : `Completed "${item.title}"`,
            () => onUpdateStudyTask({ ...original, status: original.status })
          );
        }
      }
    }
  };

  // Phase 4 Requirement 3: Snooze task +1 day with 5s Undo
  const handleSnoozeUnified = (item: UnifiedTask) => {
    triggerHaptic('short');
    const oldDueDate = item.dueDate;
    const baseDate = oldDueDate ? new Date(oldDueDate) : new Date();
    baseDate.setDate(baseDate.getDate() + 1);
    const newDueDate = baseDate.toISOString().slice(0, 10);

    if (item.kind === 'assignment') {
      const original = assignments.find((a) => a.id === item.rawId);
      if (original && onUpdateAssignment) {
        onUpdateAssignment({ ...original, dueDate: newDueDate });
        showUndoToast(`Snoozed "${item.title}" to ${newDueDate}`, () => {
          onUpdateAssignment({ ...original, dueDate: oldDueDate });
        });
      }
    } else if (onUpdateStudyTask) {
      const original = studyTasks.find((t) => t.id === item.rawId);
      if (original) {
        onUpdateStudyTask({ ...original, dueDate: newDueDate });
        showUndoToast(`Snoozed "${item.title}" to ${newDueDate}`, () => {
          onUpdateStudyTask({ ...original, dueDate: oldDueDate });
        });
      }
    }
  };

  // Phase 4 Requirement 3: Delete task with 5s Undo
  const handleDeleteUnified = (item: UnifiedTask) => {
    triggerHaptic('short');
    if (item.kind === 'assignment') {
      const original = assignments.find((a) => a.id === item.rawId);
      onDeleteAssignment(item.rawId);
      if (original) {
        showUndoToast(`Deleted "${item.title}"`, () => {
          onAddAssignment({
            title: original.title,
            courseCode: original.courseCode,
            dueDate: original.dueDate,
            priority: original.priority,
            completed: original.completed,
            notes: original.notes,
          });
        });
      }
    } else if (onDeleteStudyTask) {
      const original = studyTasks.find((t) => t.id === item.rawId);
      onDeleteStudyTask(item.rawId);
      if (original && onAddStudyTask) {
        showUndoToast(`Deleted "${item.title}"`, () => {
          onAddStudyTask({
            title: original.title,
            courseCode: original.courseCode,
            courseName: original.courseName,
            dueDate: original.dueDate,
            priority: original.priority,
            status: original.status,
            estimatedMinutes: original.estimatedMinutes,
            notes: original.notes,
            createdAt: original.createdAt,
            updatedAt: Date.now(),
          });
        });
      }
    }
    if (selectedTaskForDetails?.id === item.id) {
      setSelectedTaskForDetails(null);
    }
  };

  // Phase 4 Requirement 5: Generate Study Plan for Exam
  const handleGenerateStudyPlan = (exam: ExamItem) => {
    triggerHaptic('success');
    if (onAddStudyTask) {
      const examDate = exam.examDate ? new Date(exam.examDate) : new Date(Date.now() + 86400000 * 5);
      const d1 = new Date(examDate.getTime() - 86400000 * 2).toISOString().slice(0, 10);
      const d2 = new Date(examDate.getTime() - 86400000 * 1).toISOString().slice(0, 10);

      onAddStudyTask({
        title: `Review ${exam.syllabusCovered ? exam.syllabusCovered.slice(0, 25) : 'Core Topics'} for ${exam.title}`,
        courseCode: exam.courseCode,
        courseName: exam.title,
        dueDate: d1,
        priority: 'high',
        status: 'not_started',
        estimatedMinutes: 90,
        notes: `Focus on exam syllabus: ${exam.syllabusCovered}`,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      onAddStudyTask({
        title: `Practice PYQs & Mock Formulas for ${exam.courseCode}`,
        courseCode: exam.courseCode,
        courseName: exam.title,
        dueDate: d2,
        priority: 'high',
        status: 'not_started',
        estimatedMinutes: 60,
        notes: `Final prep before exam at ${exam.room || 'hall'}`,
        createdAt: Date.now() + 1,
        updatedAt: Date.now() + 1,
      });

      confetti({ particleCount: 30, spread: 50, origin: { y: 0.8 } });
      showUndoToast(`Generated 2 study plan tasks for ${exam.courseCode}`, () => {});
    } else if (onOpenDoubtAssistant) {
      onOpenDoubtAssistant(exam.courseCode, `Create a structured study revision plan for ${exam.title} covering ${exam.syllabusCovered}`);
    }
  };

  // Submit new task from Bottom Sheet
  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;

    const notesWithMetadata = [
      taskNotes.trim(),
      `[Effort: ${taskEffort === '30m' ? '30 min' : taskEffort === '1h' ? '1 hour' : taskEffort === '2h' ? '2 hours' : '3+ hours'}]`,
      taskReminder !== 'none' ? `[Reminder: ${taskReminder}]` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const estimatedMins =
      taskEffort === '30m' ? 30 : taskEffort === '1h' ? 60 : taskEffort === '2h' ? 120 : 180;

    if (taskKind === 'assignment') {
      onAddAssignment({
        title: taskTitle.trim(),
        courseCode: taskCourseCode.trim().toUpperCase() || 'GENERAL',
        dueDate: taskDueDate,
        priority: taskPriority,
        completed: false,
        notes: notesWithMetadata || undefined,
      });
    } else if (onAddStudyTask) {
      const now = Date.now();
      const code = taskCourseCode.trim().toUpperCase() || 'STUDY';
      const matchedCourse = classes.find((c) => (c.code || '').toUpperCase() === code);
      onAddStudyTask({
        title: taskTitle.trim(),
        courseCode: code,
        courseName: matchedCourse?.title || code,
        dueDate: taskDueDate,
        priority: taskPriority === 'urgent' ? 'high' : (taskPriority as 'high' | 'medium' | 'low'),
        status: 'not_started',
        estimatedMinutes: estimatedMins,
        notes: notesWithMetadata || undefined,
        createdAt: now,
        updatedAt: now,
      });
    }

    setTaskTitle('');
    setTaskNotes('');
    setIsTaskBottomSheetOpen(false);
    triggerHaptic('success');
    showUndoToast(`Added task "${taskTitle.trim()}"`, () => {});
  };

  // Submit new exam
  const handleCreateExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!examTitle.trim()) return;

    onAddExam({
      title: examTitle.trim(),
      courseCode: examCourseCode.trim().toUpperCase() || 'EXAM',
      examDate,
      room: examRoom.trim() || 'Hall TBA',
      syllabusCovered: examSyllabus.trim() || 'Complete Syllabus',
    });

    setExamTitle('');
    setExamRoom('');
    setExamSyllabus('');
    setIsExamModalOpen(false);
    triggerHaptic('success');
  };

  // Sorted exams by date
  const sortedExams = useMemo(() => {
    return [...exams].sort((a, b) => (a.examDate || '').localeCompare(b.examDate || ''));
  }, [exams]);

  const activeTaskCount = overdueList.length + todayList.length + thisWeekList.length + laterList.length;

  return (
    <div className="space-y-4 font-sans pb-4">
      {/* 1. STICKY HEADER WITH SEGMENTED NAVIGATION & ACTION & WRAPPING FILTER CHIPS */}
      <div className="sticky top-0 z-20 bg-[var(--bg)]/95 backdrop-blur-md pt-1 pb-2.5 -mx-4 px-4 border-b border-[var(--line)]/60 mb-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)] truncate">
              {subTab === 'tasks' ? 'Tasks & Deadlines' : subTab === 'exams' ? 'Exam Schedule' : 'Academic Calendar'}
            </h1>
            <p className="text-xs text-[var(--mut)] mt-0.5 truncate">
              {subTab === 'tasks' ? (
                <>
                  {overdueList.length > 0 && <span className="text-[var(--bad)] font-semibold">{overdueList.length} overdue · </span>}
                  {todayList.length} due today · {thisWeekList.length} this week
                </>
              ) : subTab === 'exams' ? (
                `${exams.length} scheduled exam${exams.length === 1 ? '' : 's'}`
              ) : (
                'Events, milestones & schedule'
              )}
            </p>
          </div>

          {/* Action Button - min 48px tap target */}
          {subTab === 'tasks' && (
            <button
              onClick={() => {
                triggerHaptic('short');
                setIsTaskBottomSheetOpen(true);
              }}
              className="min-h-[48px] px-4 rounded-xl bg-[var(--acc)] text-white text-[14px] font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer shrink-0"
              aria-label="Add task"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          )}

          {subTab === 'exams' && (
            <button
              onClick={() => {
                triggerHaptic('short');
                setIsExamModalOpen(true);
              }}
              className="button primary px-3.5 py-2 min-h-[44px] rounded-2xl text-xs font-semibold flex items-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer shrink-0"
              aria-label="Add exam"
            >
              <Plus className="w-4 h-4" />
              <span>Add Exam</span>
            </button>
          )}

          {subTab === 'calendar' && (
            <button
              onClick={() => {
                triggerHaptic('short');
                setIsCalendarModalOpen(true);
              }}
              className="button primary px-3.5 py-2 min-h-[44px] rounded-2xl text-xs font-semibold flex items-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer shrink-0"
              aria-label="Add event"
            >
              <Plus className="w-4 h-4" />
              <span>Add Event</span>
            </button>
          )}
        </div>

        {/* 2. Sub-Tab Segmented Controller (full width, min 44px height) */}
        <div className="flex p-1 rounded-2xl bg-[var(--card)] border border-[var(--line)] w-full">
          <button
            onClick={() => {
              triggerHaptic('short');
              setSubTab('tasks');
            }}
            className={`flex-1 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              subTab === 'tasks'
                ? 'bg-[var(--card2)] text-[var(--ink)] shadow-xs'
                : 'text-[var(--mut)] hover:text-[var(--ink)]'
            }`}
          >
            Tasks ({activeTaskCount})
          </button>
          <button
            onClick={() => {
              triggerHaptic('short');
              setSubTab('exams');
            }}
            className={`flex-1 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              subTab === 'exams'
                ? 'bg-[var(--card2)] text-[var(--ink)] shadow-xs'
                : 'text-[var(--mut)] hover:text-[var(--ink)]'
            }`}
          >
            Exams ({exams.length})
          </button>
          <button
            onClick={() => {
              triggerHaptic('short');
              setSubTab('calendar');
            }}
            className={`flex-1 py-2 min-h-[40px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
              subTab === 'calendar'
                ? 'bg-[var(--card2)] text-[var(--ink)] shadow-xs'
                : 'text-[var(--mut)] hover:text-[var(--ink)]'
            }`}
          >
            Calendar
          </button>
        </div>

        {/* Filter chips (All, This week, Labs, Study, Done) - Wrapping chips, zero horizontal scroll */}
        {subTab === 'tasks' && (
          <div className="flex flex-wrap gap-2 w-full pt-0.5 pb-0.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('short');
                setFilterChip('all');
              }}
              className={`chip text-xs py-1.5 px-3 min-h-[38px] whitespace-nowrap rounded-xl transition-all cursor-pointer shrink-0 ${filterChip === 'all' ? 'on' : ''}`}
            >
              All ({chipCounts.all})
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('short');
                setFilterChip('this_week');
              }}
              className={`chip text-xs py-1.5 px-3 min-h-[38px] whitespace-nowrap rounded-xl transition-all cursor-pointer shrink-0 ${filterChip === 'this_week' ? 'on' : ''}`}
            >
              This week ({chipCounts.this_week})
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('short');
                setFilterChip('labs');
              }}
              className={`chip text-xs py-1.5 px-3 min-h-[38px] whitespace-nowrap rounded-xl transition-all cursor-pointer shrink-0 ${filterChip === 'labs' ? 'on' : ''}`}
            >
              Labs ({chipCounts.labs})
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('short');
                setFilterChip('study');
              }}
              className={`chip text-xs py-1.5 px-3 min-h-[38px] whitespace-nowrap rounded-xl transition-all cursor-pointer shrink-0 ${filterChip === 'study' ? 'on' : ''}`}
            >
              Study ({chipCounts.study})
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('short');
                setFilterChip('done');
              }}
              className={`chip text-xs py-1.5 px-3 min-h-[38px] whitespace-nowrap rounded-xl transition-all cursor-pointer shrink-0 ${filterChip === 'done' ? 'on' : ''}`}
            >
              Done ({chipCounts.done})
            </button>
          </div>
        )}
      </div>

      {/* ═════════════════ SUB-TAB: TASKS ═════════════════ */}
      {subTab === 'tasks' && (
        <div className="space-y-4">
          {/* Quick Add Bar (Local NLP) */}
          <div className="p-3 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-2">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--mut)] px-0.5">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                <span className="font-bold text-[var(--ink)]">Quick Add</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 font-mono font-medium">
                  local NLP
                </span>
              </div>
              <span className="text-[10px] text-[var(--mut)] hidden sm:inline">Type natural sentence</span>
            </div>
            <form onSubmit={handleQuickAddSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={quickAddText}
                onChange={(e) => setQuickAddText(e.target.value)}
                placeholder='e.g. "DSA assignment due Friday 6pm" or "CHY1009 lab tomorrow urgent"'
                className="flex-1 py-2 px-3 bg-[var(--card2)] rounded-xl border border-[var(--line)] text-xs text-[var(--ink)] placeholder-[var(--mut)] focus:outline-none focus:border-indigo-500 transition-all"
              />
              <button
                type="submit"
                disabled={!quickAddText.trim()}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-semibold text-xs transition-all cursor-pointer shrink-0 shadow-xs active:scale-95"
              >
                Add
              </button>
            </form>
          </div>

          {/* Daily Goals Checklist & Progress Card */}
          {dailyGoals.length > 0 ? (
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-indigo-50/80 via-white to-purple-50/60 dark:from-indigo-950/20 dark:via-slate-900/40 dark:to-purple-950/20 border border-indigo-100 dark:border-indigo-900/40 shadow-xs space-y-2.5">
              <div
                onClick={() => setIsGoalsExpanded(!isGoalsExpanded)}
                className="flex items-center justify-between cursor-pointer select-none"
              >
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-indigo-600/10 dark:bg-indigo-400/10 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                    <Target className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">Daily Goals</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {dailyGoals.filter((g) => dailyGoalLogs.some((l) => l.goal_id === g.id && l.date === getTodayDateString() && l.done)).length} of {dailyGoals.length} Completed
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    {Math.round(
                      (dailyGoals.filter((g) => dailyGoalLogs.some((l) => l.goal_id === g.id && l.date === getTodayDateString() && l.done)).length / dailyGoals.length) * 100
                    )}%
                  </span>
                  {isGoalsExpanded ? (
                    <ChevronUp className="w-4 h-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400" />
                  )}
                </div>
              </div>

              {/* Progress Bar */}
              <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-indigo-600 dark:bg-indigo-500 h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.round(
                      (dailyGoals.filter((g) => dailyGoalLogs.some((l) => l.goal_id === g.id && l.date === getTodayDateString() && l.done)).length / dailyGoals.length) * 100
                    )}%`,
                  }}
                />
              </div>

              {/* Goals Checklist */}
              {isGoalsExpanded && (
                <div className="pt-1.5 space-y-1.5 border-t border-slate-100 dark:border-slate-800/80">
                  {dailyGoals.map((goal) => {
                    const isDone = dailyGoalLogs.some(
                      (l) => l.goal_id === goal.id && l.date === getTodayDateString() && l.done
                    );
                    return (
                      <div
                        key={goal.id}
                        onClick={() => handleToggleDailyGoal(goal)}
                        className={`flex items-center justify-between p-2 rounded-xl border transition-all cursor-pointer ${
                          isDone
                            ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200/60 dark:border-emerald-900/30 text-emerald-800 dark:text-emerald-300'
                            : 'bg-white/80 dark:bg-slate-900/60 border-slate-200/60 dark:border-slate-800 text-slate-800 dark:text-slate-200 hover:border-indigo-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-all ${
                              isDone
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 dark:border-slate-600 bg-transparent'
                            }`}
                          >
                            {isDone && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </div>
                          <span className={`text-xs font-medium truncate ${isDone ? 'line-through opacity-70' : ''}`}>
                            {goal.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 ml-2">
                          {goal.target_minutes ? (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {goal.target_minutes}m
                            </span>
                          ) : null}
                          {goal.subject_id && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 border border-indigo-200/40">
                              {goal.subject_id}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            /* Fallback Daily Study Target Progress Banner when no custom goals configured */
            unifiedTasks.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-indigo-50/80 via-white to-purple-50/60 dark:from-indigo-950/20 dark:via-slate-900/40 dark:to-purple-950/20 border border-indigo-100 dark:border-indigo-900/40 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-indigo-600/10 dark:bg-indigo-400/10 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                      <Target className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">Daily Study Target</h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {chipCounts.done} of {unifiedTasks.length} Completed
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    {Math.round((chipCounts.done / unifiedTasks.length) * 100)}%
                  </span>
                </div>
                <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div
                    className="bg-indigo-600 dark:bg-indigo-500 h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.round((chipCounts.done / unifiedTasks.length) * 100)}%` }}
                  />
                </div>
              </div>
            )
          )}

          {/* Empty State: Overall Empty */}
          {unifiedTasks.length === 0 && (
            <div className="p-8 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-center space-y-3">
              <CheckSquare className="w-10 h-10 text-[var(--mut)] mx-auto opacity-40" />
              <div>
                <h3 className="font-bold text-sm text-[var(--ink)]">No tasks or assignments</h3>
                <p className="text-xs text-[var(--mut)] mt-0.5">
                  Keep track of homework, lab submissions, and study goals here.
                </p>
              </div>
              <button
                onClick={() => setIsTaskBottomSheetOpen(true)}
                className="button primary px-4 py-2 rounded-xl text-xs font-semibold shadow-sm inline-flex items-center space-x-1.5 cursor-pointer min-h-[44px]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Your First Task</span>
              </button>
            </div>
          )}

          {/* Empty State: Filter-Specific Empty */}
          {unifiedTasks.length > 0 && totalFiltered === 0 && (
            <div className="p-8 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-center space-y-3">
              <CheckSquare className="w-10 h-10 text-[var(--mut)] mx-auto opacity-40" />
              <div>
                <h3 className="font-bold text-sm text-[var(--ink)]">
                  {filterChip === 'this_week'
                    ? 'Nothing due this week'
                    : filterChip === 'labs'
                    ? 'No lab tasks found'
                    : filterChip === 'done'
                    ? 'No completed tasks yet'
                    : 'No tasks matching this filter'}
                </h3>
                <p className="text-xs text-[var(--mut)] mt-0.5">
                  {filterChip === 'this_week'
                    ? "You're all caught up for this week!"
                    : filterChip === 'labs'
                    ? 'Add tasks with "Lab" in the title or linked to a lab subject.'
                    : 'Check off tasks to see them here.'}
                </p>
              </div>
              <button
                onClick={() => {
                  triggerHaptic('short');
                  setFilterChip('all');
                }}
                className="button secondary px-4 py-2 rounded-xl text-xs font-semibold shadow-sm inline-flex items-center space-x-1.5 cursor-pointer min-h-[44px]"
              >
                <span>View All Tasks</span>
              </button>
            </div>
          )}

          {/* Phase 4 Requirement 1: Collapsible Headers (Overdue, Today, This week, Later, Done) */}

          {/* 1. OVERDUE (Expanded by default) */}
          {overdueList.length > 0 && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => toggleSection('overdue')}
                className="w-full flex items-center justify-between px-1 py-1 text-xs font-bold text-[var(--bad)] cursor-pointer min-h-[36px]"
              >
                <span className="flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span className="uppercase tracking-wider">Overdue</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--bad)]/15 text-[11px] font-mono">
                    {overdueList.length}
                  </span>
                </span>
                {collapsedSections.overdue ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>

              {!collapsedSections.overdue && (
                <div className="flex flex-col gap-2.5 w-full">
                  {overdueList.map((item) => (
                    <TaskCard
                      key={item.id}
                      item={item}
                      onClick={() => setSelectedTaskForDetails(item)}
                      onToggle={() => handleToggleUnified(item)}
                      onSnooze={() => handleSnoozeUnified(item)}
                      onDelete={() => handleDeleteUnified(item)}
                      onOpenSubject={onOpenSubjectHub}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 2. TODAY */}
          {todayList.length > 0 && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => toggleSection('today')}
                className="w-full flex items-center justify-between px-1 py-1 text-xs font-bold text-[var(--ink)] cursor-pointer min-h-[36px]"
              >
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[var(--primary)]" />
                  <span className="uppercase tracking-wider">Today</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--card2)] text-[var(--mut)] text-[11px] font-mono">
                    {todayList.length}
                  </span>
                </span>
                {collapsedSections.today ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>

              {!collapsedSections.today && (
                <div className="flex flex-col gap-2.5 w-full">
                  {todayList.map((item) => (
                    <TaskCard
                      key={item.id}
                      item={item}
                      onClick={() => setSelectedTaskForDetails(item)}
                      onToggle={() => handleToggleUnified(item)}
                      onSnooze={() => handleSnoozeUnified(item)}
                      onDelete={() => handleDeleteUnified(item)}
                      onOpenSubject={onOpenSubjectHub}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 3. THIS WEEK */}
          {thisWeekList.length > 0 && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => toggleSection('thisWeek')}
                className="w-full flex items-center justify-between px-1 py-1 text-xs font-bold text-[var(--ink)] cursor-pointer min-h-[36px]"
              >
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[var(--mut)]" />
                  <span className="uppercase tracking-wider">This Week</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--card2)] text-[var(--mut)] text-[11px] font-mono">
                    {thisWeekList.length}
                  </span>
                </span>
                {collapsedSections.thisWeek ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>

              {!collapsedSections.thisWeek && (
                <div className="flex flex-col gap-2.5 w-full">
                  {thisWeekList.map((item) => (
                    <TaskCard
                      key={item.id}
                      item={item}
                      onClick={() => setSelectedTaskForDetails(item)}
                      onToggle={() => handleToggleUnified(item)}
                      onSnooze={() => handleSnoozeUnified(item)}
                      onDelete={() => handleDeleteUnified(item)}
                      onOpenSubject={onOpenSubjectHub}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 4. LATER */}
          {laterList.length > 0 && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => toggleSection('later')}
                className="w-full flex items-center justify-between px-1 py-1 text-xs font-bold text-[var(--mut)] cursor-pointer min-h-[36px]"
              >
                <span className="flex items-center gap-1.5">
                  <CalendarIcon className="w-3.5 h-3.5 text-[var(--mut)]" />
                  <span className="uppercase tracking-wider">Later</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--card2)] text-[var(--mut)] text-[11px] font-mono">
                    {laterList.length}
                  </span>
                </span>
                {collapsedSections.later ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>

              {!collapsedSections.later && (
                <div className="flex flex-col gap-2.5 w-full">
                  {laterList.map((item) => (
                    <TaskCard
                      key={item.id}
                      item={item}
                      onClick={() => setSelectedTaskForDetails(item)}
                      onToggle={() => handleToggleUnified(item)}
                      onSnooze={() => handleSnoozeUnified(item)}
                      onDelete={() => handleDeleteUnified(item)}
                      onOpenSubject={onOpenSubjectHub}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 5. DONE (Collapsed by default) */}
          {doneList.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => toggleSection('done')}
                className="w-full flex items-center justify-between px-1 py-1 text-xs font-semibold text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer min-h-[36px]"
              >
                <span className="flex items-center gap-1.5">
                  <CheckSquare className="w-3.5 h-3.5 text-[var(--ok)]" />
                  <span>Done</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--card2)] text-[var(--mut)] text-[11px] font-mono">
                    {doneList.length}
                  </span>
                </span>
                {collapsedSections.done ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>

              {!collapsedSections.done && (
                <div className="flex flex-col gap-2.5 w-full">
                  {doneList.map((item) => (
                    <TaskCard
                      key={item.id}
                      item={item}
                      onClick={() => setSelectedTaskForDetails(item)}
                      onToggle={() => handleToggleUnified(item)}
                      onSnooze={() => handleSnoozeUnified(item)}
                      onDelete={() => handleDeleteUnified(item)}
                      onOpenSubject={onOpenSubjectHub}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ═════════════════ SUB-TAB: EXAMS ═════════════════ */}
      {subTab === 'exams' && (
        <div className="space-y-4">
          {sortedExams.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-center space-y-3">
              <CalendarIcon className="w-10 h-10 text-[var(--mut)] mx-auto opacity-40" />
              <div>
                <h3 className="font-bold text-sm text-[var(--ink)]">No exams scheduled</h3>
                <p className="text-xs text-[var(--mut)] mt-0.5">
                  Add midterms, lab exams, or finals to prepare early.
                </p>
              </div>
              <button
                onClick={() => setIsExamModalOpen(true)}
                className="button primary px-4 py-2 rounded-xl text-xs font-semibold shadow-sm inline-flex items-center space-x-1.5 cursor-pointer min-h-[44px]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Schedule Exam</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3 w-full">
              {sortedExams.map((e) => {
                const diffDays = e.examDate
                  ? Math.ceil((new Date(e.examDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
                  : null;

                return (
                  <div
                    key={e.id}
                    className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 pr-2 flex-1">
                        <span className="font-mono text-xs font-semibold text-[var(--primary)] bg-[var(--primary)]/10 px-2 py-0.5 rounded-md inline-block mb-1">
                          {e.courseCode}
                        </span>
                        <h3 className="font-bold text-sm text-[var(--ink)] truncate">{e.title}</h3>
                      </div>

                      {diffDays !== null && (
                        <span
                          className={`text-xs font-semibold px-2.5 py-1 rounded-full shrink-0 font-mono ${
                            diffDays <= 2
                              ? 'bg-[var(--bad)]/15 text-[var(--bad)]'
                              : diffDays <= 7
                              ? 'bg-[var(--warn)]/15 text-[var(--warn)]'
                              : 'bg-[var(--card2)] text-[var(--mut)]'
                          }`}
                        >
                          {diffDays === 0 ? 'Today' : diffDays === 1 ? 'Tomorrow' : `In ${diffDays} days`}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1 text-xs text-[var(--mut)]">
                      <div className="flex items-center space-x-2">
                        <CalendarIcon className="w-3.5 h-3.5 text-[var(--primary)]" />
                        <span>{e.examDate ? new Date(e.examDate).toLocaleDateString() : 'Date TBA'}</span>
                        {e.room && <span>· {e.room}</span>}
                      </div>

                      {e.syllabusCovered && (
                        <div className="flex items-start space-x-2 pt-0.5">
                          <BookOpen className="w-3.5 h-3.5 text-[var(--primary)] shrink-0 mt-0.5" />
                          <span className="line-clamp-2 text-[11px]">{e.syllabusCovered}</span>
                        </div>
                      )}
                    </div>

                    {/* Phase 4 Requirement 5: Exam Actions with "Generate study plan" button */}
                    <div className="flex items-center justify-between pt-2 border-t border-[var(--line)] flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleGenerateStudyPlan(e)}
                        className="button primary text-xs py-1.5 px-3 min-h-[44px] rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Generate Study Plan</span>
                      </button>

                      <div className="flex items-center gap-1">
                        {onOpenSubjectHub && (
                          <button
                            onClick={() => onOpenSubjectHub(e.courseCode)}
                            className="text-[11px] text-[var(--primary)] font-medium hover:underline cursor-pointer min-h-[44px] px-1 flex items-center"
                          >
                            Subject Hub →
                          </button>
                        )}
                        <button
                          onClick={() => {
                            triggerHaptic('short');
                            if (window.confirm(`Delete exam "${e.title}"?`)) {
                              onDeleteExam(e.id);
                            }
                          }}
                          className="p-2 rounded-lg text-[var(--mut)] hover:text-[var(--bad)] transition-colors cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
                          title="Delete exam"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═════════════════ SUB-TAB: CALENDAR ═════════════════ */}
      {subTab === 'calendar' && (
        <AcademicCalendarView
          classes={classes}
          assignments={assignments}
          exams={exams}
          studyTasks={studyTasks}
          calendarEvents={calendarEvents}
          onAddCalendarEvent={onAddCalendarEvent || (() => {})}
          onDeleteCalendarEvent={onDeleteCalendarEvent || (() => {})}
          onNavigate={onNavigate || (() => {})}
          onBack={() => setSubTab('tasks')}
          hideHeader={true}
          isAddModalOpen={isCalendarModalOpen}
          onAddModalClose={() => setIsCalendarModalOpen(false)}
        />
      )}

      {/* Phase 4 Requirement 3: 5-Second Undo Toast */}
      {undoToast && (
        <div className="fixed bottom-20 left-4 right-4 max-w-md mx-auto z-50 bg-[var(--ink)] text-[var(--bg)] p-3 rounded-2xl shadow-xl flex items-center justify-between animate-slide-up border border-[var(--line)]">
          <div className="flex items-center gap-2 text-xs min-w-0 pr-2">
            <RotateCcw className="w-4 h-4 text-[var(--primary)] shrink-0" />
            <span className="font-medium truncate">{undoToast.message}</span>
            <span className="text-[10px] font-mono opacity-60">({undoCountdown}s)</span>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('short');
              undoToast.undo();
              setUndoToast(null);
            }}
            className="px-3 py-1.5 rounded-xl bg-[var(--primary)] text-white font-bold text-xs cursor-pointer min-h-[36px] shrink-0 active:scale-95 transition-all"
          >
            Undo
          </button>
        </div>
      )}

      {/* Phase 4 Requirement 6: "Add task" Bottom Sheet Modal */}
      {isTaskBottomSheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          {/* Backdrop */}
          <div
            onClick={() => setIsTaskBottomSheetOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
          />

          {/* Bottom Sheet Box */}
          <div className="w-full max-w-lg bg-[var(--card)] rounded-t-3xl sm:rounded-2xl border-t sm:border border-[var(--line)] p-5 max-h-[88vh] overflow-y-auto space-y-4 shadow-2xl relative z-10 animate-slide-up">
            {/* Drag Handle Bar */}
            <div className="w-12 h-1 rounded-full bg-[var(--line2)] mx-auto -mt-1 mb-2 sm:hidden" />

            <div className="flex items-center justify-between pb-1 border-b border-[var(--line)]">
              <div>
                <h2 className="text-base font-bold text-[var(--ink)]">Add Task</h2>
                <p className="text-[11px] text-[var(--mut)]">Keep your coursework on track</p>
              </div>
              <button
                type="button"
                onClick={() => setIsTaskBottomSheetOpen(false)}
                className="w-8 h-8 rounded-full bg-[var(--card2)] text-[var(--mut)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-3.5 text-xs">
              {/* Task Kind Switcher */}
              <div className="flex p-1 rounded-xl bg-[var(--card2)] border border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => setTaskKind('assignment')}
                  className={`flex-1 py-1.5 rounded-lg font-semibold text-xs transition-all ${
                    taskKind === 'assignment' ? 'bg-[var(--card)] text-[var(--ink)] shadow-xs' : 'text-[var(--mut)]'
                  }`}
                >
                  Assignment / Homework
                </button>
                <button
                  type="button"
                  onClick={() => setTaskKind('study')}
                  className={`flex-1 py-1.5 rounded-lg font-semibold text-xs transition-all ${
                    taskKind === 'study' ? 'bg-[var(--card)] text-[var(--ink)] shadow-xs' : 'text-[var(--mut)]'
                  }`}
                >
                  Study / Revision Goal
                </button>
              </div>

              {/* Title */}
              <EduInput
                label="Task Title *"
                placeholder="e.g. Lab Report 3 or Revise Module 2"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                required
              />

              {/* Subject & Due Date */}
              <div className="grid grid-cols-2 gap-2.5">
                {availableCourses.length > 0 ? (
                  <EduSelect
                    label="Subject"
                    value={taskCourseCode}
                    onChange={(val) => setTaskCourseCode(String(val))}
                    options={availableCourses}
                  />
                ) : (
                  <EduInput
                    label="Subject Code"
                    placeholder="e.g. CS 201"
                    value={taskCourseCode}
                    onChange={(e) => setTaskCourseCode(e.target.value)}
                  />
                )}

                <EduInput
                  label="Due Date *"
                  type="date"
                  value={taskDueDate}
                  onChange={(e) => setTaskDueDate(e.target.value)}
                  required
                />
              </div>

              {/* Priority Chips */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink)] block">Priority</label>
                <div className="flex flex-wrap gap-2">
                  {(['normal', 'high', 'urgent', 'low'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setTaskPriority(p)}
                      className={`chip text-xs py-1.5 px-3 min-h-[38px] capitalize ${taskPriority === p ? 'on' : ''}`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              {/* Estimated Effort Chips */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink)] block">Estimated Effort</label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: '30m', label: '30 min' },
                    { id: '1h', label: '1 hour' },
                    { id: '2h', label: '2 hours' },
                    { id: '3h+', label: '3+ hours' },
                  ].map((eff) => (
                    <button
                      key={eff.id}
                      type="button"
                      onClick={() => setTaskEffort(eff.id as any)}
                      className={`chip text-xs py-1.5 px-3 min-h-[38px] flex items-center gap-1.5 ${taskEffort === eff.id ? 'on' : ''}`}
                    >
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>{eff.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Reminder Chips */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[var(--ink)] block">Reminder</label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'day_before', label: '1 day before' },
                    { id: 'day_of_9am', label: 'Day of (9 AM)' },
                    { id: '2h_before', label: '2 hours before' },
                    { id: 'none', label: 'None' },
                  ].map((rem) => (
                    <button
                      key={rem.id}
                      type="button"
                      onClick={() => setTaskReminder(rem.id as any)}
                      className={`chip text-xs py-1.5 px-3 min-h-[38px] ${taskReminder === rem.id ? 'on' : ''}`}
                    >
                      <Bell className="w-3 h-3 inline mr-1" />
                      {rem.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Notes */}
              <EduTextArea
                label="Notes (Optional)"
                placeholder="Requirements, links, or deliverables..."
                value={taskNotes}
                onChange={(e) => setTaskNotes(e.target.value)}
                rows={2}
              />

              {/* Submit */}
              <button
                type="submit"
                className="button primary w-full py-3 rounded-xl text-xs font-semibold shadow-sm active:scale-95 transition-all cursor-pointer min-h-[48px]"
              >
                Add Task
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Exam Modal */}
      {isExamModalOpen && (
        <EduModal
          isOpen={isExamModalOpen}
          onClose={() => setIsExamModalOpen(false)}
          title="Schedule Exam"
          subtitle="Add an upcoming test or final"
          icon={<CalendarIcon className="w-4 h-4 text-[var(--primary)]" />}
        >
          <form onSubmit={handleCreateExam} className="space-y-3.5 text-xs">
            <EduInput
              label="Exam Title *"
              placeholder="e.g. Midterm 1 or End Semester"
              value={examTitle}
              onChange={(e) => setExamTitle(e.target.value)}
              required
            />

            <div className="grid grid-cols-2 gap-2.5">
              {availableCourses.length > 0 ? (
                <EduSelect
                  label="Subject"
                  value={examCourseCode}
                  onChange={(val) => setExamCourseCode(String(val))}
                  options={availableCourses}
                />
              ) : (
                <EduInput
                  label="Course Code"
                  placeholder="e.g. CS 201"
                  value={examCourseCode}
                  onChange={(e) => setExamCourseCode(e.target.value)}
                />
              )}

              <EduInput
                label="Date *"
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                required
              />
            </div>

            <EduInput
              label="Exam Room / Hall"
              placeholder="e.g. Hall B-201"
              value={examRoom}
              onChange={(e) => setExamRoom(e.target.value)}
            />

            <EduTextArea
              label="Syllabus / Units Covered"
              placeholder="e.g. Modules 1 to 3, Formulas, K-Maps"
              value={examSyllabus}
              onChange={(e) => setExamSyllabus(e.target.value)}
              rows={2}
            />

            <button
              type="submit"
              className="button primary w-full py-2.5 rounded-xl text-xs font-semibold shadow-sm active:scale-95 transition-all cursor-pointer min-h-[48px]"
            >
              Save Exam
            </button>
          </form>
        </EduModal>
      )}

      {/* Task Details Modal */}
      {selectedTaskForDetails && (
        <EduModal
          isOpen={!!selectedTaskForDetails}
          onClose={() => setSelectedTaskForDetails(null)}
          title={selectedTaskForDetails.title}
          subtitle={`${selectedTaskForDetails.courseCode} • ${selectedTaskForDetails.kind === 'assignment' ? 'Assignment' : 'Study Task'}`}
          icon={<CheckSquare className="w-4 h-4 text-[var(--primary)]" />}
        >
          <div className="space-y-4 text-xs font-sans">
            <div className="flex items-center justify-between p-3 rounded-2xl bg-[var(--card2)] border border-[var(--line)]">
              <div>
                <span className="text-[10px] text-[var(--mut)] uppercase tracking-wider block font-semibold">Status</span>
                <span className={`font-semibold text-xs ${selectedTaskForDetails.completed ? 'text-[var(--ok)]' : 'text-[var(--ink)]'}`}>
                  {selectedTaskForDetails.completed ? 'Completed' : 'Pending'}
                </span>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-[var(--mut)] uppercase tracking-wider block font-semibold">Priority</span>
                <span className={`font-semibold text-xs capitalize ${
                  selectedTaskForDetails.priority === 'urgent' ? 'text-[var(--bad)]' :
                  selectedTaskForDetails.priority === 'high' ? 'text-[var(--warn)]' : 'text-[var(--primary)]'
                }`}>
                  {selectedTaskForDetails.priority}
                </span>
              </div>
            </div>

            {selectedTaskForDetails.dueDate && (
              <div className="flex items-center space-x-2 text-[var(--mut)]">
                <Clock className="w-4 h-4 text-[var(--primary)]" />
                <span>Due Date: <strong className="text-[var(--ink)]">{new Date(selectedTaskForDetails.dueDate).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</strong></span>
              </div>
            )}

            <div className="flex items-center space-x-2 text-[var(--mut)]">
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>Effort: <strong className="text-[var(--ink)]">{selectedTaskForDetails.effortText}</strong></span>
              </span>
            </div>

            {selectedTaskForDetails.aiStartBy && (
              <div className="p-2.5 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] text-xs font-medium flex items-center gap-2 border border-[var(--primary)]/20">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>AI Recommendation: {selectedTaskForDetails.aiStartBy}</span>
              </div>
            )}

            {selectedTaskForDetails.notes && (
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-[var(--mut)]">Notes / Deliverables:</span>
                <p className="p-3 rounded-xl bg-[var(--card2)] text-[var(--ink)] whitespace-pre-wrap leading-relaxed border border-[var(--line)]">
                  {selectedTaskForDetails.notes}
                </p>
              </div>
            )}

            <div className="flex items-center gap-2 pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => {
                  handleToggleUnified(selectedTaskForDetails);
                  setSelectedTaskForDetails(null);
                }}
                className="button primary flex-1 py-2 text-xs font-semibold rounded-xl min-h-[44px]"
              >
                {selectedTaskForDetails.completed ? 'Mark Incomplete' : 'Mark Complete'}
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSnoozeUnified(selectedTaskForDetails);
                  setSelectedTaskForDetails(null);
                }}
                className="button secondary py-2 px-3 text-xs font-semibold rounded-xl min-h-[44px]"
              >
                Snooze +1d
              </button>
            </div>
          </div>
        </EduModal>
      )}
    </div>
  );
};

// Reusable Task Card Component with Swipe Gestures and Non-Gesture Alternatives
const TaskCard: React.FC<{
  item: UnifiedTask;
  onClick?: () => void;
  onToggle: () => void;
  onSnooze: () => void;
  onDelete: () => void;
  onOpenSubject?: (code: string) => void;
}> = ({ item, onClick, onToggle, onSnooze, onDelete, onOpenSubject }) => {
  const [swipeOffset, setSwipeOffset] = useState(0);
  const touchStartX = useRef(0);
  const touchStartY = useRef(0);
  const isSwiping = useRef(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    isSwiping.current = true;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isSwiping.current) return;
    const diffX = e.touches[0].clientX - touchStartX.current;
    const diffY = e.touches[0].clientY - touchStartY.current;

    // Only respond to horizontal gestures
    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 8) {
      const clamped = Math.max(-90, Math.min(90, diffX));
      setSwipeOffset(clamped);
    }
  };

  const handleTouchEnd = () => {
    if (!isSwiping.current) return;
    if (swipeOffset > 50) {
      // Swiped right -> complete
      triggerHaptic('short');
      onToggle();
    } else if (swipeOffset < -50) {
      // Swiped left -> snooze
      triggerHaptic('short');
      onSnooze();
    }
    setSwipeOffset(0);
    isSwiping.current = false;
  };

  // Color tag mapping for subjects
  const getSubjectColor = (code: string) => {
    let hash = 0;
    for (let i = 0; i < code.length; i++) hash = code.charCodeAt(i) + ((hash << 5) - hash);
    const hues = [220, 260, 160, 30, 340, 190];
    const hue = hues[Math.abs(hash) % hues.length];
    return `hsl(${hue}, 65%, 45%)`;
  };

  return (
    <div className="relative overflow-hidden rounded-2xl w-full">
      {/* Background Action Reveal Under Swipe */}
      <div className="absolute inset-0 flex items-center justify-between px-4 rounded-2xl pointer-events-none select-none bg-[var(--card2)]">
        {/* Swipe Right Reveal: Complete */}
        <div
          className={`flex items-center gap-1.5 text-xs font-bold text-[var(--ok)] transition-opacity ${
            swipeOffset > 20 ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <Check className="w-5 h-5 stroke-[2.5]" />
          <span>Complete</span>
        </div>

        {/* Swipe Left Reveal: Snooze */}
        <div
          className={`flex items-center gap-1.5 text-xs font-bold text-[var(--warn)] transition-opacity ${
            swipeOffset < -20 ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <span>Snooze (+1d)</span>
          <Clock className="w-5 h-5" />
        </div>
      </div>

      {/* Main Card Content that slides */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={onClick}
        style={{
          transform: `translateX(${swipeOffset}px)`,
          transition: swipeOffset === 0 ? 'transform 0.2s ease-out' : 'none',
        }}
        className={`p-3.5 rounded-2xl border transition-colors cursor-pointer w-full relative z-10 ${
          item.completed
            ? 'bg-[var(--card2)]/50 border-[var(--line)]/60 opacity-65'
            : 'bg-[var(--card)] border-[var(--line)] shadow-xs hover:border-[var(--primary)]/40'
        }`}
      >
        <div className="flex items-start gap-3 w-full">
          {/* 1. Accessible Checkbox (Non-gesture alternative) */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggle();
            }}
            className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 transition-all cursor-pointer min-h-[44px] min-w-[44px] -m-2 p-2 ${
              item.completed
                ? 'text-[var(--ok)]'
                : 'text-transparent hover:text-[var(--mut)]'
            }`}
            aria-label={item.completed ? 'Mark uncompleted' : 'Mark completed'}
          >
            <div
              className={`w-5 h-5 rounded-lg border flex items-center justify-center ${
                item.completed
                  ? 'bg-[var(--ok)] border-[var(--ok)] text-white'
                  : 'border-[var(--line2)] hover:border-[var(--primary)]'
              }`}
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            </div>
          </button>

          {/* 2. Card Content */}
          <div className="flex-1 min-w-0 space-y-1.5">
            {/* Tag Row: Subject color tag, Priority tag, Effort */}
            <div className="flex items-center gap-2 flex-wrap">
              <span
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenSubject && onOpenSubject(item.courseCode);
                }}
                className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase cursor-pointer"
                style={{
                  backgroundColor: `color-mix(in srgb, ${getSubjectColor(item.courseCode)} 15%, transparent)`,
                  color: getSubjectColor(item.courseCode),
                }}
              >
                {item.courseCode}
              </span>

              {/* Priority Tag */}
              {item.priority === 'urgent' ? (
                <span className="tag danger text-[10px]">Urgent</span>
              ) : item.priority === 'high' ? (
                <span className="tag warning text-[10px]">High</span>
              ) : item.priority === 'medium' ? (
                <span className="tag warning text-[10px]">Medium</span>
              ) : (
                <span className="tag neutral text-[10px]">Normal</span>
              )}

              {/* Estimated Effort */}
              <span className="text-[10px] text-[var(--mut)] font-medium flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-400" />
                <span>{item.effortText}</span>
              </span>

              {item.completed && (
                <span className="tag success text-[10px]">Done</span>
              )}
            </div>

            {/* Title */}
            <h3
              className={`text-xs font-bold leading-snug line-clamp-2 ${
                item.completed ? 'line-through text-[var(--mut)]' : 'text-[var(--ink)]'
              }`}
            >
              {item.title}
            </h3>

            {/* Due Date */}
            {item.dueDate && (
              <p className="text-[11px] text-[var(--mut)] flex items-center gap-1">
                <Clock className="w-3 h-3 text-[var(--mut)]" />
                <span>Due {new Date(item.dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
              </p>
            )}

            {/* AI "Start by" suggestion on urgent / overdue tasks */}
            {item.aiStartBy && !item.completed && (
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] text-[10px] font-semibold border border-[var(--primary)]/20 mt-1">
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>{item.aiStartBy}</span>
              </div>
            )}
          </div>

          {/* 3. Non-gesture Action Buttons: Snooze (+1d) & Delete */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSnooze();
              }}
              className="p-1.5 text-[var(--mut)] hover:text-[var(--warn)] rounded-lg hover:bg-[var(--card2)] transition-colors cursor-pointer min-h-[44px] min-w-[36px] flex items-center justify-center"
              title="Snooze 1 day"
              aria-label="Snooze 1 day"
            >
              <Clock className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="p-1.5 text-[var(--mut)] hover:text-[var(--bad)] rounded-lg hover:bg-[var(--bad)]/10 transition-colors cursor-pointer min-h-[44px] min-w-[36px] flex items-center justify-center"
              title="Delete task"
              aria-label="Delete task"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
