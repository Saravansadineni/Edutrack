import React, { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  Check,
  AlertTriangle,
  Users,
  Calendar,
  ChevronRight,
  Plus,
} from 'lucide-react';
import {
  ClassItem,
  Assignment,
  ExamItem,
  AlarmSettings,
  TabType,
  AttendanceSubject,
  StudySession,
  StudyTask,
} from '../types';
import { triggerHaptic } from '../services/soundService';
import { calculateAttendanceStats } from '../services/attendanceService';

interface HomeViewProps {
  classes: ClassItem[];
  assignments: Assignment[];
  exams?: ExamItem[];
  attendanceSubjects?: AttendanceSubject[];
  studySessions?: StudySession[];
  studyTasks?: StudyTask[];
  settings: AlarmSettings;
  onOpenSettings: () => void;
  onNavigate: (
    tab: TabType,
    options?: { subTab?: string; courseCode?: string; question?: string }
  ) => void;
  onToggleAssignment: (id: string) => void;
  onSelectClassDetails: (classItem: ClassItem) => void;
  onOpenAddClass: () => void;
  onOpenWorkloadModal?: () => void;
  onOpenEmailDrafter?: (courseCode?: string, facultyName?: string) => void;
  onOpenSubjectHub?: (courseCode: string) => void;
  onMarkPresentSubject?: (subject: AttendanceSubject) => void;
  freeGroupNow?: { groupName: string; until: string; minutesLeft: number } | null;
  onOpenGroups?: () => void;
}

const toMins = (hhmm?: string): number => {
  if (!hhmm || !hhmm.includes(':')) return 0;
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export const HomeView: React.FC<HomeViewProps> = ({
  classes,
  assignments,
  exams = [],
  attendanceSubjects = [],
  onNavigate,
  onToggleAssignment,
  onSelectClassDetails,
  onOpenAddClass,
  onMarkPresentSubject,
  freeGroupNow = null,
  onOpenGroups,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [justMarkedHero, setJustMarkedHero] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(id);
  }, []);

  const todayDay = now.getDay();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const todayDateStr = now.toISOString().slice(0, 10);

  const todayClasses = useMemo(
    () =>
      classes
        .filter((c) => c.dayOfWeek === todayDay)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [classes, todayDay]
  );

  const { liveClass, nextClass, laterClasses, liveMinsLeft, nextMinsUntil } =
    useMemo(() => {
      let live: ClassItem | null = null;
      let next: ClassItem | null = null;
      const later: ClassItem[] = [];

      for (const cls of todayClasses) {
        const s = toMins(cls.startTime);
        const e = toMins(cls.endTime);
        if (!live && currentMinutes >= s && currentMinutes < e) {
          live = cls;
        } else if (s > currentMinutes) {
          if (!next) {
            next = cls;
          } else {
            later.push(cls);
          }
        }
      }

      const minsLeft = live ? Math.max(1, toMins(live.endTime) - currentMinutes) : 0;
      const minsUntil = next ? Math.max(1, toMins(next.startTime) - currentMinutes) : 0;

      return {
        liveClass: live,
        nextClass: next,
        laterClasses: later,
        liveMinsLeft: minsLeft,
        nextMinsUntil: minsUntil,
      };
    }, [todayClasses, currentMinutes]);

  const heroClass = liveClass || nextClass;

  const heroSubject = useMemo(() => {
    if (!heroClass) return null;
    const codeLower = (heroClass.code || '').trim().toLowerCase();
    const titleLower = (heroClass.title || '').trim().toLowerCase();
    return (
      attendanceSubjects.find(
        (s) =>
          (codeLower && s.courseCode.trim().toLowerCase() === codeLower) ||
          (titleLower && (s.courseName || '').trim().toLowerCase() === titleLower)
      ) || null
    );
  }, [heroClass, attendanceSubjects]);

  const isHeroMarkedToday = useMemo(() => {
    if (!heroSubject || !heroClass) return false;
    const slotKey = `${heroClass.startTime} - ${heroClass.endTime}`;
    return (heroSubject.history || []).some(
      (h) =>
        h.date === todayDateStr &&
        (h.classId === heroClass.id || h.sessionSlot === slotKey || h.status === 'present')
    );
  }, [heroSubject, heroClass, todayDateStr]);

  const handleMarkPresentHero = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerHaptic('success');
    setJustMarkedHero(true);
    setTimeout(() => setJustMarkedHero(false), 1800);
    if (heroSubject && onMarkPresentSubject) {
      onMarkPresentSubject(heroSubject);
    } else {
      onNavigate('classes');
    }
  };

  // Subtitle summary
  const remainingCount = (liveClass ? 1 : 0) + (nextClass ? 1 : 0) + laterClasses.length;
  const openTasks = useMemo(
    () =>
      assignments
        .filter((a) => !a.completed)
        .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999')),
    [assignments]
  );

  // Don't miss items: low attendance (< target) + urgent assignments/exams due within 48h
  const dontMissItems = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'attendance' | 'deadline';
      title: string;
      meta: string;
      onClick: () => void;
    }> = [];

    for (const sub of attendanceSubjects) {
      const stats = calculateAttendanceStats(sub.attended, sub.total, sub.requiredPercentage);
      if (!stats.isSafe) {
        items.push({
          id: `att-${sub.id}`,
          kind: 'attendance',
          title: `${sub.courseCode} · Attend the next ${stats.needToAttend}`,
          meta: `${stats.percentage}% (${sub.attended}/${sub.total}) · Goal ${stats.requiredPercentage}%`,
          onClick: () => onNavigate('classes'),
        });
      }
    }

    const nowMs = now.getTime();
    const twoDaysMs = 48 * 60 * 60 * 1000;
    for (const a of openTasks) {
      if (!a.dueDate) continue;
      const diff = new Date(a.dueDate).getTime() - nowMs;
      if (diff <= twoDaysMs) {
        const isOverdue = diff < 0;
        items.push({
          id: `asg-${a.id}`,
          kind: 'deadline',
          title: a.title,
          meta: `${a.courseCode || 'Task'} · ${isOverdue ? 'Overdue' : 'Due soon'}`,
          onClick: () => onNavigate('tasks', { subTab: 'tasks' }),
        });
      }
    }

    for (const ex of exams) {
      if (!ex.examDate) continue;
      const diff = new Date(ex.examDate).getTime() - nowMs;
      if (diff >= -4 * 3600 * 1000 && diff <= twoDaysMs) {
        items.push({
          id: `ex-${ex.id}`,
          kind: 'deadline',
          title: `${ex.title} (${ex.courseCode})`,
          meta: `Exam soon · ${ex.room || 'Hall TBA'}`,
          onClick: () => onNavigate('tasks', { subTab: 'exams' }),
        });
      }
    }

    return items.slice(0, 4);
  }, [attendanceSubjects, openTasks, exams, now, onNavigate]);

  const displayedTasks = openTasks.slice(0, 3);

  return (
    <div className="flex-1 w-full max-w-xl mx-auto px-4 py-4 space-y-6 pb-28 font-sans overflow-x-hidden">
      {/* Screen Header */}
      <div className="space-y-1">
        <h1 className="text-[28px] leading-[34px] font-bold tracking-tight text-[var(--ink)]">
          Today
        </h1>
        <p className="text-[13px] leading-[18px] text-[var(--mut)] font-mono">
          {remainingCount > 0
            ? `${remainingCount} ${remainingCount === 1 ? 'class' : 'classes'} left`
            : todayClasses.length > 0
            ? 'All classes finished today'
            : 'No classes today'}
          {openTasks.length > 0 ? ` · ${openTasks.length} open tasks` : ''}
        </p>
      </div>

      {/* ONE HERO CARD */}
      {heroClass ? (
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            triggerHaptic('short');
            onSelectClassDetails(heroClass);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') onSelectClassDetails(heroClass);
          }}
          className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--acc)] space-y-3 cursor-pointer transition-colors duration-200"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--accsoft)] text-[var(--accT)] text-[12px] font-medium">
              <Clock className="w-3.5 h-3.5" />
              <span>
                {liveClass
                  ? `In class now, ${liveMinsLeft} min left`
                  : `Next in ${nextMinsUntil} min`}
              </span>
            </span>
            <span className="font-mono text-[12px] text-[var(--mut)] truncate">
              {heroClass.code || 'COURSE'} · {heroClass.room || 'Room TBA'}
            </span>
          </div>

          <div className="space-y-0.5">
            <h2 className="text-[16px] leading-[22px] font-semibold text-[var(--ink)] truncate">
              {heroClass.title}
            </h2>
            <p className="text-[13px] text-[var(--mut)] font-mono">
              {heroClass.startTime}–{heroClass.endTime}
              {heroClass.instructor ? ` · ${heroClass.instructor}` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={handleMarkPresentHero}
            className={`w-full min-h-[48px] px-4 rounded-xl text-[14px] font-semibold flex items-center justify-center gap-2 transition-all duration-200 cursor-pointer active:scale-[0.99] ${
              isHeroMarkedToday || justMarkedHero
                ? 'bg-[var(--okbg)] text-[var(--ok)]'
                : 'bg-[var(--acc)] text-white'
            }`}
          >
            <Check className="w-4 h-4 stroke-[2.5]" />
            <span>
              {isHeroMarkedToday || justMarkedHero ? 'Marked present' : 'Mark present'}
            </span>
          </button>
        </div>
      ) : (
        <div className="p-5 rounded-2xl bg-[var(--card)] border border-[var(--line)] space-y-3">
          <div className="space-y-1">
            <h2 className="text-[16px] font-semibold text-[var(--ink)]">
              {todayClasses.length === 0 ? 'No classes today' : 'All done for today'}
            </h2>
            <p className="text-[14px] text-[var(--mut)]">
              {todayClasses.length === 0
                ? 'Your schedule is clear today.'
                : 'No remaining classes on your timetable today.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('short');
              if (classes.length === 0) onOpenAddClass();
              else onNavigate('classes');
            }}
            className="min-h-[48px] px-4 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-[14px] font-semibold text-[var(--ink)] inline-flex items-center gap-2 cursor-pointer"
          >
            {classes.length === 0 ? (
              <>
                <Plus className="w-4 h-4 text-[var(--accT)]" />
                <span>Add your first class</span>
              </>
            ) : (
              <>
                <Calendar className="w-4 h-4 text-[var(--accT)]" />
                <span>Open timetable</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Subtle Group Free-Now Indicator */}
      {freeGroupNow && (
        <button
          type="button"
          onClick={() => {
            triggerHaptic('short');
            if (onOpenGroups) onOpenGroups();
            else onNavigate('classes');
          }}
          className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-[var(--okbg)] text-[var(--ok)] flex items-center justify-between gap-2 text-[13px] font-medium cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <Users className="w-4 h-4 shrink-0" />
            <span className="truncate">
              Everyone free now · {freeGroupNow.groupName} (until {freeGroupNow.until})
            </span>
          </span>
          <ChevronRight className="w-4 h-4 shrink-0" />
        </button>
      )}

      {/* DON'T MISS (Plain Divider List — no nested cards) */}
      {dontMissItems.length > 0 && (
        <section className="space-y-2" aria-label="Don't miss">
          <h3 className="text-[16px] font-semibold text-[var(--ink)]">
            Don&apos;t miss
          </h3>
          <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {dontMissItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  item.onClick();
                }}
                className="w-full min-h-[52px] py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[14px] font-medium text-[var(--ink)] truncate">
                    {item.title}
                  </p>
                  <p className="text-[12px] font-mono text-[var(--mut)] truncate">
                    {item.meta}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[12px] font-medium shrink-0 ${
                    item.kind === 'attendance'
                      ? 'bg-[var(--badbg)] text-[var(--bad)]'
                      : 'bg-[var(--warnbg)] text-[var(--warn)]'
                  }`}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{item.kind === 'attendance' ? 'Low' : 'Urgent'}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* LATER TODAY (Plain Divider List) */}
      {laterClasses.length > 0 && (
        <section className="space-y-2" aria-label="Later today">
          <h3 className="text-[16px] font-semibold text-[var(--ink)]">
            Later today
          </h3>
          <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {laterClasses.map((cls) => (
              <button
                key={cls.id}
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  onSelectClassDetails(cls);
                }}
                className="w-full min-h-[52px] py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[14px] font-medium text-[var(--ink)] truncate">
                    {cls.title}
                  </p>
                  <p className="text-[12px] font-mono text-[var(--mut)] truncate">
                    {cls.startTime}–{cls.endTime} · {cls.code || 'COURSE'} · {cls.room || 'Room TBA'}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-[var(--mut)] shrink-0" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* TASKS TO FINISH (Plain Divider List) */}
      {displayedTasks.length > 0 && (
        <section className="space-y-2" aria-label="Tasks to finish">
          <div className="flex items-center justify-between">
            <h3 className="text-[16px] font-semibold text-[var(--ink)]">
              Tasks to finish
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('tasks', { subTab: 'tasks' })}
              className="text-[13px] font-medium text-[var(--accT)] min-h-[40px] px-2 cursor-pointer"
            >
              See all
            </button>
          </div>
          <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {displayedTasks.map((task) => (
              <div
                key={task.id}
                className="min-h-[52px] py-2.5 flex items-center gap-3"
              >
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('success');
                    onToggleAssignment(task.id);
                  }}
                  aria-label={`Complete ${task.title}`}
                  className="w-12 h-12 -ml-2 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <span className="w-6 h-6 rounded-lg border-2 border-[var(--mut)] flex items-center justify-center" />
                </button>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-[14px] font-medium text-[var(--ink)] truncate">
                    {task.title}
                  </p>
                  <p className="text-[12px] font-mono text-[var(--mut)] truncate">
                    {task.courseCode || 'Task'}
                    {task.dueDate
                      ? ` · ${new Date(task.dueDate).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                        })}`
                      : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
