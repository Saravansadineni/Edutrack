import React, { useState, useMemo, useEffect } from 'react';
import {
  Calendar,
  Plus,
  Check,
  X,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Edit3,
  Trash2,
  Clock,
  SlidersHorizontal,
} from 'lucide-react';
import {
  ClassItem,
  AttendanceSubject,
  EmailPurpose,
  Group,
  Member,
} from '../types';
import { triggerHaptic } from '../services/soundService';
import {
  calculateAttendanceStats,
  recordAttendanceEntry,
  deleteAttendanceEntry,
} from '../services/attendanceService';
import { GroupsView } from './GroupsView';
import { EduModal } from './ui/EduModal';
import { EduInput } from './ui/EduInput';

export type ClassesSegment = 'attendance' | 'timetable' | 'groups';

interface ClassesViewProps {
  classes: ClassItem[];
  attendanceSubjects: AttendanceSubject[];
  groups?: Group[];
  initialSegment?: ClassesSegment;
  onOpenAddClass: () => void;
  onSelectClassDetails: (classItem: ClassItem) => void;
  onUpdateSubject: (subject: AttendanceSubject) => void;
  onAddSubject: (subject: AttendanceSubject) => void;
  onDeleteSubject: (id: string) => void;
  onCreateGroup?: (name: string, includeMe: boolean) => void;
  onDeleteGroup?: (groupId: string) => void;
  onRemoveGroupMember?: (groupId: string, memberId: string) => void;
  onAddSelfToGroup?: (groupId: string, me: Member) => void;
  onOpenShareCard?: () => void;
  onOpenImportCard?: () => void;
  onNavigateToImport?: () => void;
  onOpenEmailDrafter?: (
    courseCode?: string,
    facultyName?: string,
    purpose?: EmailPurpose,
    details?: string
  ) => void;
  onOpenSubjectHub?: (courseCode: string) => void;
  onBack?: () => void;
}

const DAYS_MON_SUN = [
  { id: 1, short: 'Mon', name: 'Monday' },
  { id: 2, short: 'Tue', name: 'Tuesday' },
  { id: 3, short: 'Wed', name: 'Wednesday' },
  { id: 4, short: 'Thu', name: 'Thursday' },
  { id: 5, short: 'Fri', name: 'Friday' },
  { id: 6, short: 'Sat', name: 'Saturday' },
  { id: 0, short: 'Sun', name: 'Sunday' },
];

const toMins = (hhmm?: string): number => {
  if (!hhmm || !hhmm.includes(':')) return 0;
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export const ClassesView: React.FC<ClassesViewProps> = ({
  classes,
  attendanceSubjects,
  groups = [],
  initialSegment = 'attendance',
  onOpenAddClass,
  onSelectClassDetails,
  onUpdateSubject,
  onAddSubject,
  onDeleteSubject,
  onCreateGroup,
  onDeleteGroup,
  onRemoveGroupMember,
  onAddSelfToGroup,
  onOpenShareCard,
  onOpenImportCard,
}) => {
  const [activeSegment, setActiveSegment] = useState<ClassesSegment>(initialSegment);
  const todayDay = new Date().getDay();
  const [selectedDay, setSelectedDay] = useState<number>(todayDay);
  const [showFinishedToday, setShowFinishedToday] = useState<boolean>(false);

  // Sync external initialSegment when navigated directly (e.g. "Everyone free now" -> Groups)
  useEffect(() => {
    setActiveSegment(initialSegment);
  }, [initialSegment]);

  // Attendance filter & modals
  const [filterMode, setFilterMode] = useState<'all' | 'at_risk' | 'safe'>('all');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [showSkipCalc, setShowSkipCalc] = useState<boolean>(false);
  const [skipCount, setSkipCount] = useState<number>(2);
  const [selectedSkipSubjectId, setSelectedSkipSubjectId] = useState<string>(
    () => attendanceSubjects[0]?.id || ''
  );

  // Add / Edit Subject modal state
  const [isAddSubjectOpen, setIsAddSubjectOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<AttendanceSubject | null>(null);

  const [newCourseCode, setNewCourseCode] = useState('');
  const [newCourseName, setNewCourseName] = useState('');
  const [newClassType, setNewClassType] = useState<'theory' | 'lab'>('theory');
  const [newRequiredPct, setNewRequiredPct] = useState(75);
  const [newAttended, setNewAttended] = useState(0);
  const [newTotal, setNewTotal] = useState(0);

  const [editCourseCode, setEditCourseCode] = useState('');
  const [editCourseName, setEditCourseName] = useState('');
  const [editClassType, setEditClassType] = useState<'theory' | 'lab'>('theory');
  const [editAttended, setEditAttended] = useState(0);
  const [editTotal, setEditTotal] = useState(0);
  const [editRequiredPct, setEditRequiredPct] = useState(75);

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const todayDateStr = now.toISOString().slice(0, 10);

  // Week days with date numbers
  const weekDays = useMemo(() => {
    const dayOfWeek = now.getDay();
    const mondayOffset = (dayOfWeek + 6) % 7;
    const monday = new Date(now);
    monday.setDate(now.getDate() - mondayOffset);
    return DAYS_MON_SUN.map((item, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      return { ...item, dateNum: d.getDate(), isToday: item.id === todayDay };
    });
  }, [todayDay]);

  const dayClasses = useMemo(
    () =>
      classes
        .filter((c) => c.dayOfWeek === selectedDay)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [classes, selectedDay]
  );

  const { finishedToday, activeOrUpcomingToday } = useMemo(() => {
    if (selectedDay !== todayDay) {
      return { finishedToday: [] as ClassItem[], activeOrUpcomingToday: dayClasses };
    }
    const finished: ClassItem[] = [];
    const rest: ClassItem[] = [];
    for (const cls of dayClasses) {
      if (toMins(cls.endTime) <= currentMinutes) finished.push(cls);
      else rest.push(cls);
    }
    return { finishedToday: finished, activeOrUpcomingToday: rest };
  }, [dayClasses, selectedDay, todayDay, currentMinutes]);

  // Riskiest courses sorted first
  const sortedSubjects = useMemo(() => {
    const filtered = attendanceSubjects.filter((s) => {
      const stats = calculateAttendanceStats(s.attended, s.total, s.requiredPercentage);
      if (filterMode === 'at_risk') return !stats.isSafe;
      if (filterMode === 'safe') return stats.isSafe;
      return true;
    });
    return [...filtered].sort((a, b) => {
      const sa = calculateAttendanceStats(a.attended, a.total, a.requiredPercentage);
      const sb = calculateAttendanceStats(b.attended, b.total, b.requiredPercentage);
      if (sa.isSafe !== sb.isSafe) return sa.isSafe ? 1 : -1;
      return sa.percentage - sa.requiredPercentage - (sb.percentage - sb.requiredPercentage);
    });
  }, [attendanceSubjects, filterMode]);

  const activeSkipSubject = useMemo(
    () =>
      attendanceSubjects.find((s) => s.id === selectedSkipSubjectId) ||
      sortedSubjects[0] ||
      null,
    [attendanceSubjects, selectedSkipSubjectId, sortedSubjects]
  );

  const projectedSkip = useMemo(() => {
    if (!activeSkipSubject) return null;
    const req = activeSkipSubject.requiredPercentage || 75;
    const attended = Math.max(0, activeSkipSubject.attended || 0);
    const total = Math.max(0, activeSkipSubject.total || 0);
    const nextTotal = total + skipCount;
    const pct = nextTotal > 0 ? Math.round((attended / nextTotal) * 100) : 100;
    return { pct, isSafe: pct >= req };
  }, [activeSkipSubject, skipCount]);

  const handleHeaderAdd = () => {
    triggerHaptic('short');
    if (activeSegment === 'timetable') {
      onOpenAddClass();
    } else if (activeSegment === 'groups') {
      onOpenImportCard?.();
    } else {
      setIsAddSubjectOpen(true);
    }
  };

  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseCode.trim() && !newCourseName.trim()) return;
    const code = (newCourseCode || newCourseName).trim().toUpperCase();
    const att = Math.max(0, Math.floor(Number(newAttended) || 0));
    const tot = Math.max(att, Math.floor(Number(newTotal) || 0));
    onAddSubject({
      id: `att-${Date.now()}`,
      courseCode: code,
      courseName: newCourseName.trim() || code,
      classType: newClassType,
      requiredPercentage: Math.max(1, Math.min(100, Number(newRequiredPct) || 75)),
      attended: att,
      total: tot,
      history: [],
    });
    setIsAddSubjectOpen(false);
    setNewCourseCode('');
    setNewCourseName('');
    setNewAttended(0);
    setNewTotal(0);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSubject) return;
    const att = Math.max(0, Math.floor(Number(editAttended) || 0));
    const tot = Math.max(att, Math.floor(Number(editTotal) || 0));
    onUpdateSubject({
      ...editingSubject,
      courseCode: (editCourseCode || editingSubject.courseCode).trim().toUpperCase(),
      courseName: (editCourseName || editingSubject.courseName).trim(),
      classType: editClassType,
      attended: att,
      total: tot,
      requiredPercentage: Math.max(1, Math.min(100, Number(editRequiredPct) || 75)),
    });
    setEditingSubject(null);
  };

  const selectedDayObj = weekDays.find((d) => d.id === selectedDay) || weekDays[0];

  return (
    <div className="flex-1 w-full max-w-xl mx-auto px-4 py-4 space-y-5 pb-28 font-sans overflow-x-hidden">
      {/* Header: 28px Title + small Add button */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[28px] leading-[34px] font-bold tracking-tight text-[var(--ink)]">
            Attendance
          </h1>
          <p className="text-[12px] text-[var(--mut)] font-mono mt-0.5">
            {activeSegment === 'attendance'
              ? 'Sorted riskiest first · 75% target'
              : activeSegment === 'timetable'
              ? `${selectedDayObj.name} · ${dayClasses.length} ${dayClasses.length === 1 ? 'class' : 'classes'}`
              : `${groups.length} local ${groups.length === 1 ? 'group' : 'groups'} · No login needed`}
          </p>
        </div>

        <button
          type="button"
          onClick={handleHeaderAdd}
          className="min-h-[48px] px-3.5 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-[14px] font-medium text-[var(--ink)] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{activeSegment === 'groups' ? 'Import' : 'Add'}</span>
        </button>
      </div>

      {/* 3-Way Segmented Control: Attendance | Timetable | Groups */}
      <div
        role="tablist"
        aria-label="Attendance views"
        className="p-1 rounded-2xl bg-[var(--card2)] border border-[var(--line)] flex gap-1"
      >
        {(
          [
            { id: 'attendance', label: 'Attendance' },
            { id: 'timetable', label: 'Timetable' },
            { id: 'groups', label: 'Groups' },
          ] as Array<{ id: ClassesSegment; label: string }>
        ).map((seg) => {
          const isAct = activeSegment === seg.id;
          return (
            <button
              key={seg.id}
              type="button"
              role="tab"
              aria-selected={isAct}
              onClick={() => {
                triggerHaptic('short');
                setActiveSegment(seg.id);
              }}
              className={`flex-1 min-h-[44px] rounded-xl text-[14px] font-medium transition-colors duration-200 cursor-pointer ${
                isAct
                  ? 'bg-[var(--acc)] text-white font-semibold'
                  : 'text-[var(--mut)]'
              }`}
            >
              {seg.label}
            </button>
          );
        })}
      </div>

      {/* ─────────────────────────────────────────────────────────────────
          1. ATTENDANCE SEGMENT (Lead with the answer, riskiest first)
      ────────────────────────────────────────────────────────────────── */}
      {activeSegment === 'attendance' && (
        <section className="space-y-4" aria-label="Course attendance">
          {/* Wrapping Filter Chips + Skip Calculator toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'all', label: `All (${attendanceSubjects.length})` },
                  { id: 'at_risk', label: 'Low' },
                  { id: 'safe', label: 'Safe' },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('short');
                    setFilterMode(chip.id);
                  }}
                  className={`min-h-[40px] px-3 rounded-full text-[13px] font-medium transition-colors duration-150 cursor-pointer ${
                    filterMode === chip.id
                      ? 'bg-[var(--accsoft)] text-[var(--accT)] border border-[var(--acc)]'
                      : 'bg-[var(--card2)] text-[var(--mut)] border border-[var(--line)]'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {attendanceSubjects.length > 0 && (
              <button
                type="button"
                onClick={() => setShowSkipCalc(!showSkipCalc)}
                className="min-h-[40px] px-3 rounded-full bg-[var(--card2)] border border-[var(--line)] text-[12px] font-medium text-[var(--accT)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Skip check</span>
              </button>
            )}
          </div>

          {showSkipCalc && activeSkipSubject && projectedSkip && (
            <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <select
                  aria-label="Course for skip check"
                  value={activeSkipSubject.id}
                  onChange={(e) => setSelectedSkipSubjectId(e.target.value)}
                  className="min-h-[44px] px-3 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-[13px] text-[var(--ink)] flex-1 min-w-0"
                >
                  {attendanceSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.courseCode} · {s.courseName}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSkipCount((c) => Math.max(0, c - 1))}
                    className="w-11 h-11 rounded-xl bg-[var(--card2)] text-[var(--ink)] font-bold cursor-pointer"
                  >
                    −
                  </button>
                  <span className="w-10 text-center font-mono text-sm font-bold text-[var(--ink)]">
                    {skipCount}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSkipCount((c) => Math.min(20, c + 1))}
                    className="w-11 h-11 rounded-xl bg-[var(--card2)] text-[var(--ink)] font-bold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
              <p className="text-[13px] font-mono text-[var(--mut)]">
                If you miss next {skipCount}:{' '}
                <strong
                  className={
                    projectedSkip.isSafe ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                  }
                >
                  {projectedSkip.pct}% ({projectedSkip.isSafe ? 'Safe' : 'Below goal'})
                </strong>
              </p>
            </div>
          )}

          {sortedSubjects.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-center space-y-3">
              <p className="text-[16px] font-semibold text-[var(--ink)]">
                No subjects tracked yet
              </p>
              <p className="text-[14px] text-[var(--mut)]">
                Add a subject to see how many classes you can miss or need to attend.
              </p>
              <button
                type="button"
                onClick={() => setIsAddSubjectOpen(true)}
                className="min-h-[48px] px-5 rounded-xl bg-[var(--acc)] text-white text-[14px] font-semibold cursor-pointer"
              >
                Add subject
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {sortedSubjects.map((sub) => {
                const stats = calculateAttendanceStats(
                  sub.attended,
                  sub.total,
                  sub.requiredPercentage
                );
                const req = stats.requiredPercentage;
                const isWarn = !stats.isSafe && stats.percentage >= req - 8;
                const toneColor = stats.isSafe
                  ? 'var(--ok)'
                  : isWarn
                  ? 'var(--warn)'
                  : 'var(--bad)';
                const toneBg = stats.isSafe
                  ? 'var(--okbg)'
                  : isWarn
                  ? 'var(--warnbg)'
                  : 'var(--badbg)';

                const answerText = stats.isSafe
                  ? stats.safeToMiss > 0
                    ? `Safe: you can miss ${stats.safeToMiss}`
                    : `Right on ${req}% target`
                  : `Attend the next ${stats.needToAttend}`;

                const isHistOpen = expandedHistoryId === sub.id;

                return (
                  <div
                    key={sub.id}
                    className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] space-y-3"
                  >
                    {/* Top Metadata + Icon+Word Status Pill */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[12px] text-[var(--mut)] truncate">
                        {sub.courseCode} · {sub.courseName}
                      </span>
                      <span
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[12px] font-medium shrink-0"
                        style={{ backgroundColor: toneBg, color: toneColor }}
                      >
                        {stats.isSafe ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        <span>
                          {stats.isSafe ? 'Safe' : isWarn ? 'Getting low' : 'Below goal'}
                        </span>
                      </span>
                    </div>

                    {/* Lead With The Answer + Smaller Mono Percentage */}
                    <div className="flex items-baseline justify-between gap-3">
                      <h2
                        className="text-[16px] font-semibold leading-[22px]"
                        style={{ color: toneColor }}
                      >
                        {answerText}
                      </h2>
                      <span className="font-mono text-[12px] text-[var(--mut)] shrink-0">
                        {stats.percentage}% ({sub.attended}/{sub.total})
                      </span>
                    </div>

                    {/* Progress Bar with Visible 75% Marker */}
                    <div className="relative w-full h-2.5 rounded-full bg-[var(--card2)]">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${Math.min(100, stats.percentage)}%`,
                          backgroundColor: toneColor,
                        }}
                      />
                      <div
                        className="absolute -top-1 -bottom-1 w-[2px] bg-[var(--ink)] rounded-full"
                        style={{ left: `${req}%` }}
                        title={`${req}% goal`}
                      />
                    </div>

                    {/* Quick Mark Actions (>= 48px) */}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('success');
                          onUpdateSubject(
                            recordAttendanceEntry(sub, 'present', todayDateStr)
                          );
                        }}
                        className="flex-1 min-h-[48px] rounded-xl bg-[var(--accsoft)] text-[var(--accT)] text-[14px] font-semibold cursor-pointer active:scale-[0.99]"
                      >
                        Present
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('short');
                          onUpdateSubject(
                            recordAttendanceEntry(sub, 'absent', todayDateStr)
                          );
                        }}
                        className="flex-1 min-h-[48px] rounded-xl bg-[var(--card2)] text-[var(--mut)] text-[14px] font-medium cursor-pointer active:scale-[0.99]"
                      >
                        Absent
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSubject(sub);
                          setEditCourseCode(sub.courseCode);
                          setEditCourseName(sub.courseName);
                          setEditClassType(sub.classType || 'theory');
                          setEditAttended(sub.attended);
                          setEditTotal(sub.total);
                          setEditRequiredPct(sub.requiredPercentage || 75);
                        }}
                        aria-label={`Edit ${sub.courseCode}`}
                        className="w-12 h-12 min-h-[48px] rounded-xl bg-[var(--card2)] text-[var(--mut)] flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </div>

                    {/* History Toggle */}
                    {(sub.history?.length ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHistoryId(isHistOpen ? null : sub.id)
                        }
                        className="text-[12px] text-[var(--mut)] flex items-center gap-1 pt-1 cursor-pointer"
                      >
                        {isHistOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        <span>Recent entries ({sub.history!.length})</span>
                      </button>
                    )}

                    {isHistOpen && sub.history && (
                      <div className="divide-y divide-[var(--line)] border-t border-[var(--line)] pt-1">
                        {sub.history.slice(0, 4).map((entry) => (
                          <div
                            key={entry.id}
                            className="py-2 flex items-center justify-between text-[12px]"
                          >
                            <span className="font-mono text-[var(--mut)]">
                              {entry.date} · {entry.status}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSubject(deleteAttendanceEntry(sub, entry.id))
                              }
                              className="text-[var(--bad)] px-2 py-1 cursor-pointer"
                            >
                              Undo
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ─────────────────────────────────────────────────────────────────
          2. TIMETABLE SEGMENT (Highlight current, collapse finished)
      ────────────────────────────────────────────────────────────────── */}
      {activeSegment === 'timetable' && (
        <section className="space-y-4" aria-label="Weekly timetable">
          {/* Day Selector (Fits comfortably without horizontal overflow) */}
          <div className="grid grid-cols-7 gap-1.5">
            {weekDays.map((d) => {
              const isSel = selectedDay === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('short');
                    setSelectedDay(d.id);
                    setShowFinishedToday(false);
                  }}
                  aria-label={`${d.name} ${d.dateNum}`}
                  className={`min-h-[52px] rounded-xl flex flex-col items-center justify-center transition-colors duration-150 cursor-pointer ${
                    isSel
                      ? 'bg-[var(--acc)] text-white font-semibold'
                      : 'bg-[var(--card2)] text-[var(--mut)]'
                  }`}
                >
                  <span className="text-[11px]">{d.short}</span>
                  <span className="font-mono text-[12px] mt-0.5">{d.dateNum}</span>
                </button>
              );
            })}
          </div>

          {dayClasses.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-center space-y-3">
              <Calendar className="w-7 h-7 text-[var(--mut)] mx-auto" />
              <p className="text-[16px] font-semibold text-[var(--ink)]">
                No classes on {selectedDayObj.name}
              </p>
              <button
                type="button"
                onClick={onOpenAddClass}
                className="min-h-[48px] px-5 rounded-xl bg-[var(--acc)] text-white text-[14px] font-semibold cursor-pointer"
              >
                Add class
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Collapsed Finished Classes Today */}
              {finishedToday.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowFinishedToday((v) => !v)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[var(--card2)] border border-[var(--line)] flex items-center justify-between text-[13px] text-[var(--mut)] cursor-pointer"
                >
                  <span>
                    {finishedToday.length} earlier{' '}
                    {finishedToday.length === 1 ? 'class' : 'classes'} completed
                  </span>
                  {showFinishedToday ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
              )}

              {showFinishedToday && finishedToday.length > 0 && (
                <div className="divide-y divide-[var(--line)] border-t border-b border-[var(--line)] opacity-70">
                  {finishedToday.map((cls) => (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => onSelectClassDetails(cls)}
                      className="w-full py-2.5 text-left flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-[14px] text-[var(--ink)] truncate">
                        {cls.title}
                      </span>
                      <span className="font-mono text-[12px] text-[var(--mut)] shrink-0">
                        {cls.startTime}–{cls.endTime}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {/* Current & Upcoming Classes */}
              <div className="space-y-2.5">
                {activeOrUpcomingToday.map((cls) => {
                  const isLive =
                    selectedDay === todayDay &&
                    currentMinutes >= toMins(cls.startTime) &&
                    currentMinutes < toMins(cls.endTime);
                  const metaParts = [
                    `${cls.startTime}–${cls.endTime}`,
                    cls.code,
                    cls.instructor,
                    cls.room || 'Room TBA',
                    cls.slot,
                  ].filter(Boolean);

                  return (
                    <div
                      key={cls.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        triggerHaptic('short');
                        onSelectClassDetails(cls);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ')
                          onSelectClassDetails(cls);
                      }}
                      className={`p-4 rounded-2xl border cursor-pointer transition-colors duration-200 space-y-1.5 ${
                        isLive
                          ? 'bg-[var(--card)] border-[var(--acc)]'
                          : 'bg-[var(--card)] border-[var(--line)]'
                      }`}
                    >
                      {isLive && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--accsoft)] text-[var(--accT)] text-[12px] font-medium mb-1">
                          <Clock className="w-3 h-3" />
                          <span>In class now</span>
                        </span>
                      )}
                      <h3 className="text-[16px] font-semibold text-[var(--ink)] truncate">
                        {cls.title}
                      </h3>
                      <p className="font-mono text-[12px] text-[var(--mut)] truncate">
                        {metaParts.join(' · ')}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ─────────────────────────────────────────────────────────────────
          3. GROUPS SEGMENT
      ────────────────────────────────────────────────────────────────── */}
      {activeSegment === 'groups' && (
        <GroupsView
          groups={groups}
          classes={classes}
          onCreateGroup={onCreateGroup || (() => {})}
          onDeleteGroup={onDeleteGroup || (() => {})}
          onRemoveMember={onRemoveGroupMember || (() => {})}
          onAddSelfToGroup={onAddSelfToGroup || (() => {})}
          onOpenShareCard={onOpenShareCard || (() => {})}
          onOpenImportCard={onOpenImportCard || (() => {})}
        />
      )}

      {/* Add Subject Modal */}
      <EduModal
        isOpen={isAddSubjectOpen}
        onClose={() => setIsAddSubjectOpen(false)}
        title="Add subject"
        maxWidth="sm"
      >
        <form onSubmit={handleCreateSubject} className="space-y-3 text-xs">
          <EduInput
            label="Course code"
            placeholder="e.g. CS301"
            value={newCourseCode}
            onChange={(e) => setNewCourseCode(e.target.value)}
            required
          />
          <EduInput
            label="Course name"
            placeholder="e.g. Operating Systems"
            value={newCourseName}
            onChange={(e) => setNewCourseName(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <EduInput
              label="Attended"
              type="number"
              min={0}
              value={newAttended}
              onChange={(e) => setNewAttended(Number(e.target.value))}
            />
            <EduInput
              label="Total held"
              type="number"
              min={0}
              value={newTotal}
              onChange={(e) => setNewTotal(Number(e.target.value))}
            />
          </div>
          <EduInput
            label="Required %"
            type="number"
            min={1}
            max={100}
            value={newRequiredPct}
            onChange={(e) => setNewRequiredPct(Number(e.target.value))}
          />
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-[var(--acc)] text-white text-sm font-semibold cursor-pointer"
          >
            Save subject
          </button>
        </form>
      </EduModal>

      {/* Edit Subject Modal */}
      {editingSubject && (
        <EduModal
          isOpen={Boolean(editingSubject)}
          onClose={() => setEditingSubject(null)}
          title={`Edit ${editingSubject.courseCode}`}
          maxWidth="sm"
        >
          <form onSubmit={handleSaveEdit} className="space-y-3 text-xs">
            <EduInput
              label="Course code"
              value={editCourseCode}
              onChange={(e) => setEditCourseCode(e.target.value)}
              required
            />
            <EduInput
              label="Course name"
              value={editCourseName}
              onChange={(e) => setEditCourseName(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-2.5">
              <EduInput
                label="Attended"
                type="number"
                min={0}
                value={editAttended}
                onChange={(e) => setEditAttended(Number(e.target.value))}
              />
              <EduInput
                label="Total held"
                type="number"
                min={0}
                value={editTotal}
                onChange={(e) => setEditTotal(Number(e.target.value))}
              />
            </div>
            <EduInput
              label="Required %"
              type="number"
              min={1}
              max={100}
              value={editRequiredPct}
              onChange={(e) => setEditRequiredPct(Number(e.target.value))}
            />
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  onDeleteSubject(editingSubject.id);
                  setEditingSubject(null);
                }}
                className="min-h-[48px] px-4 rounded-xl bg-[var(--badbg)] text-[var(--bad)] text-sm font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[48px] rounded-xl bg-[var(--acc)] text-white text-sm font-semibold cursor-pointer"
              >
                Save changes
              </button>
            </div>
          </form>
        </EduModal>
      )}
    </div>
  );
};
