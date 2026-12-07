import React, { useState, useMemo } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  Check,
  X,
  Ban,
  ExternalLink,
  ArrowLeft,
  TrendingUp,
  Mail,
  Clock,
  Calendar,
} from 'lucide-react';
import { AttendanceSubject, ClassItem, EmailPurpose } from '../types';
import {
  calculateAttendanceStats,
  recordAttendanceEntry,
  deleteAttendanceEntry,
} from '../services/attendanceService';
import { triggerHaptic } from '../services/soundService';
import { EduModal } from './ui/EduModal';
import { EduInput } from './ui/EduInput';

interface AttendanceViewProps {
  subjects: AttendanceSubject[];
  classes: ClassItem[];
  onUpdateSubject: (subject: AttendanceSubject) => void;
  onAddSubject: (subject: AttendanceSubject) => void;
  onDeleteSubject: (id: string) => void;
  onOpenSubjectHub?: (courseCode: string) => void;
  onOpenEmailDrafter?: (courseCode?: string, facultyName?: string, purpose?: EmailPurpose, details?: string) => void;
  onBack?: () => void;
}

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  subjects,
  classes,
  onUpdateSubject,
  onAddSubject,
  onDeleteSubject,
  onOpenSubjectHub,
  onOpenEmailDrafter,
  onBack,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'at_risk' | 'safe'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedHistorySubjectId, setExpandedHistorySubjectId] = useState<string | null>(null);

  // Today's classes and date
  const todayDayName = useMemo(() => new Date().toLocaleDateString('en-US', { weekday: 'long' }), []);
  const todayDateStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const currentDayOfWeek = useMemo(() => new Date().getDay(), []);
  const todayClasses = useMemo(() => {
    return classes.filter((c) => c.dayOfWeek === currentDayOfWeek);
  }, [classes, currentDayOfWeek]);

  // Interactive "Can I skip?" Calculator state
  const [skipCount, setSkipCount] = useState<number>(2);
  const [selectedSkipSubjectId, setSelectedSkipSubjectId] = useState<string>(() => {
    return subjects[0]?.id || '';
  });

  // Modal states
  const [editingSubject, setEditingSubject] = useState<AttendanceSubject | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // New subject form
  const [newCourseCode, setNewCourseCode] = useState('');
  const [newCourseName, setNewCourseName] = useState('');
  const [newRequiredPct, setNewRequiredPct] = useState(75);
  const [newAttended, setNewAttended] = useState(0);
  const [newTotal, setNewTotal] = useState(0);

  // Edit subject form
  const [editCourseCode, setEditCourseCode] = useState('');
  const [editCourseName, setEditCourseName] = useState('');
  const [editAttended, setEditAttended] = useState(0);
  const [editTotal, setEditTotal] = useState(0);
  const [editRequiredPct, setEditRequiredPct] = useState(75);

  // Mark present (with duplicate protection AC-1.2)
  const handleMarkPresent = (sub: AttendanceSubject) => {
    triggerHaptic('short');
    const updated = recordAttendanceEntry(sub, 'present');
    onUpdateSubject(updated);
  };

  // Mark absent (with duplicate protection AC-1.2)
  const handleMarkAbsent = (sub: AttendanceSubject) => {
    triggerHaptic('short');
    const updated = recordAttendanceEntry(sub, 'absent');
    onUpdateSubject(updated);
  };

  // Mark cancelled (AC-1.2: does not penalize attendance)
  const handleMarkCancelled = (sub: AttendanceSubject) => {
    triggerHaptic('short');
    const updated = recordAttendanceEntry(sub, 'cancelled');
    onUpdateSubject(updated);
  };

  // Open edit modal
  const handleOpenEdit = (sub: AttendanceSubject) => {
    setEditingSubject(sub);
    setEditCourseCode(sub.courseCode);
    setEditCourseName(sub.courseName);
    setEditAttended(sub.attended);
    setEditTotal(sub.total);
    setEditRequiredPct(sub.requiredPercentage || 75);
  };

  // Save edit
  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSubject) return;

    const validatedAttended = Math.max(0, Math.floor(Number(editAttended) || 0));
    const validatedTotal = Math.max(validatedAttended, Math.floor(Number(editTotal) || 0));
    const validatedReq = Math.max(0, Math.min(100, Number(editRequiredPct) ?? 75));

    onUpdateSubject({
      ...editingSubject,
      courseCode: (editCourseCode || editingSubject.courseCode).trim().toUpperCase(),
      courseName: (editCourseName || editingSubject.courseName).trim(),
      attended: validatedAttended,
      total: validatedTotal,
      requiredPercentage: validatedReq,
    });

    setEditingSubject(null);
  };

  // Create new subject
  const handleCreateSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseCode && !newCourseName) return;

    const code = (newCourseCode || newCourseName).trim().toUpperCase();
    const validatedAttended = Math.max(0, Math.floor(Number(newAttended) || 0));
    const validatedTotal = Math.max(validatedAttended, Math.floor(Number(newTotal) || 0));

    const newSub: AttendanceSubject = {
      id: 'att-' + Date.now(),
      courseCode: code,
      courseName: newCourseName || code,
      requiredPercentage: Math.max(0, Math.min(100, Number(newRequiredPct) || 75)),
      attended: validatedAttended,
      total: validatedTotal,
      history: [],
    };

    onAddSubject(newSub);
    setIsAddModalOpen(false);
    setNewCourseCode('');
    setNewCourseName('');
    setNewAttended(0);
    setNewTotal(0);
  };

  // Filter subjects
  const filteredSubjects = subjects.filter((s) => {
    const matchesSearch =
      s.courseCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.courseName.toLowerCase().includes(searchQuery.toLowerCase());

    const stats = calculateAttendanceStats(s.attended, s.total, s.requiredPercentage);
    if (filterMode === 'at_risk') return matchesSearch && !stats.isSafe;
    if (filterMode === 'safe') return matchesSearch && stats.isSafe;
    return matchesSearch;
  });

  // Active subject for "Can I skip?" calculator
  const activeSkipSubject =
    subjects.find((s) => s.id === selectedSkipSubjectId) || subjects[0] || null;

  const projectedStats = React.useMemo(() => {
    if (!activeSkipSubject) return null;
    const req = activeSkipSubject.requiredPercentage || 75;
    const projectedTotal = activeSkipSubject.total + skipCount;
    const projectedPct =
      projectedTotal > 0 ? Math.round((activeSkipSubject.attended / projectedTotal) * 100) : 100;
    const isSafe = projectedPct >= req;
    return {
      projectedPct,
      isSafe,
      diff: projectedPct - (activeSkipSubject.total > 0 ? Math.round((activeSkipSubject.attended / activeSkipSubject.total) * 100) : 100),
    };
  }, [activeSkipSubject, skipCount]);

  return (
    <section className="screen on" id="attend">
      {/* 1. STICKY HEADER & QUICK ACTIONS */}
      <div className="sticky top-0 z-20 bg-[var(--bg)]/95 backdrop-blur-md pt-1 pb-2.5 -mx-4 px-4 border-b border-[var(--line)]/60 mb-3">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h1>Attendance</h1>
            <p className="sub">Target 75% in every course · {subjects.length} courses</p>
          </div>
          {onBack && (
            <button
              onClick={onBack}
              className="chip min-h-[48px] px-3.5"
              aria-label="Back"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          )}
        </div>

        {/* 2. Quick Action Chips (flex-wrap) */}
        <div className="flex flex-wrap gap-2 w-full">
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="chip min-h-[44px]"
            title="Add a new subject to track"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Subject</span>
          </button>

          <button
            onClick={() => setFilterMode('all')}
            className={`chip min-h-[44px] ${filterMode === 'all' ? 'on' : ''}`}
          >
            <span>All ({subjects.length})</span>
          </button>

          <button
            onClick={() => setFilterMode('at_risk')}
            className={`chip min-h-[44px] ${filterMode === 'at_risk' ? 'on' : ''}`}
          >
            <span>At Risk</span>
          </button>

          <button
            onClick={() => setFilterMode('safe')}
            className={`chip min-h-[44px] ${filterMode === 'safe' ? 'on' : ''}`}
          >
            <span>Safe</span>
          </button>
        </div>
      </div>

      {/* Today's Schedule Quick-Mark Section (Multi-session support) */}
      {todayClasses.length > 0 && (
        <div className="mb-4 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-1.5 text-[var(--ink)]">
              <Calendar className="w-4 h-4 text-[var(--acc)]" />
              <span>Today's Sessions ({todayDayName})</span>
            </h2>
            <span className="text-[11px] text-[var(--mut)]">
              {todayClasses.length} {todayClasses.length === 1 ? 'class' : 'classes'} scheduled
            </span>
          </div>

          <div className="space-y-2">
            {todayClasses.map((cls) => {
              const matchedSub = subjects.find(
                (s) => s.courseCode.trim().toUpperCase() === (cls.code || cls.title).trim().toUpperCase()
              );
              const sessionSlot = `${cls.startTime} - ${cls.endTime}`;
              const recordedEntry = matchedSub?.history?.find(
                (h) => h.date === todayDateStr && (h.classId === cls.id || h.sessionSlot === sessionSlot)
              );

              return (
                <div
                  key={cls.id}
                  className="card p-3 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  style={{ background: 'var(--surface-sunken)' }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm truncate">{cls.title}</span>
                      <span className="pill font-mono text-[10px]">{cls.code || 'CLASS'}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-[var(--mut)] mt-0.5">
                      <span className="flex items-center gap-1 font-mono">
                        <Clock className="w-3 h-3" />
                        {sessionSlot}
                      </span>
                      {cls.room && <span>• {cls.room}</span>}
                      {cls.classType && <span>• {cls.classType}</span>}
                    </div>
                  </div>

                  {/* Actions for this specific session */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {recordedEntry ? (
                      <div className="flex items-center gap-2">
                        <span
                          className={`pill ${
                            recordedEntry.status === 'present'
                              ? 'ok'
                              : recordedEntry.status === 'absent'
                              ? 'bad'
                              : 'mut'
                          }`}
                        >
                          {recordedEntry.status === 'present'
                            ? 'Marked Present'
                            : recordedEntry.status === 'absent'
                            ? 'Marked Missed'
                            : 'Marked Cancelled'}
                        </span>
                        <button
                          onClick={() => {
                            if (!matchedSub) return;
                            const updated = deleteAttendanceEntry(matchedSub, recordedEntry.id);
                            onUpdateSubject(updated);
                          }}
                          className="chip text-[11px] py-1 px-2 text-[var(--mut)] hover:text-[var(--bad)]"
                          title="Undo / Change session status"
                        >
                          Undo
                        </button>
                      </div>
                    ) : (
                      matchedSub && (
                        <>
                          <button
                            onClick={() => {
                              triggerHaptic('short');
                              const updated = recordAttendanceEntry(
                                matchedSub,
                                'present',
                                todayDateStr,
                                undefined,
                                cls.id,
                                sessionSlot
                              );
                              onUpdateSubject(updated);
                            }}
                            className="chip text-[11px] py-1 px-2.5"
                            title="Mark present for this session"
                          >
                            <Check className="w-3 h-3 text-[var(--ok)]" />
                            <span>Present</span>
                          </button>

                          <button
                            onClick={() => {
                              triggerHaptic('short');
                              const updated = recordAttendanceEntry(
                                matchedSub,
                                'absent',
                                todayDateStr,
                                undefined,
                                cls.id,
                                sessionSlot
                              );
                              onUpdateSubject(updated);
                            }}
                            className="chip text-[11px] py-1 px-2.5"
                            title="Mark missed for this session"
                          >
                            <X className="w-3 h-3 text-[var(--bad)]" />
                            <span>Missed</span>
                          </button>

                          <button
                            onClick={() => {
                              triggerHaptic('short');
                              const updated = recordAttendanceEntry(
                                matchedSub,
                                'cancelled',
                                todayDateStr,
                                'Class cancelled / Free period',
                                cls.id,
                                sessionSlot
                              );
                              onUpdateSubject(updated);
                            }}
                            className="chip text-[11px] py-1 px-2"
                            title="Class cancelled"
                          >
                            <Ban className="w-3 h-3 text-[var(--mut)]" />
                          </button>
                        </>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Subject Cards List */}
      {filteredSubjects.length === 0 ? (
        <div className="card">
          <div className="m">
            {subjects.length === 0
              ? 'No subjects added yet. Tap "Add Subject" above to track attendance.'
              : 'No subjects match this filter.'}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 w-full">
          {filteredSubjects.map((sub) => {
            const stats = calculateAttendanceStats(sub.attended, sub.total, sub.requiredPercentage);
            const req = sub.requiredPercentage || 75;
            
            // Status colors: >= 80% green, 75-79% amber, < 75% red (Figma spec)
            let statusColor = 'var(--success)'; // #1F9D6B
            let statusBg = 'var(--success-soft)';
            let statusText = 'Safe';
            let tagClass = 'tag success';

            if (stats.percentage < req) {
              statusColor = 'var(--danger)'; // #D6385A
              statusBg = 'var(--danger-soft)';
              statusText = 'Critical';
              tagClass = 'tag danger';
            } else if (stats.percentage < 80) {
              statusColor = 'var(--warning)'; // #E08A00
              statusBg = 'var(--warning-soft)';
              statusText = 'Warning';
              tagClass = 'tag warning';
            }

            return (
              <div key={sub.id} className="card mb-0">
              <div className="flex items-start justify-between gap-3 mb-2">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-base text-[var(--ink)] truncate">
                    {sub.courseName}{' '}
                    <span className="text-xs font-mono font-normal text-[var(--mut)]">({sub.courseCode})</span>
                  </div>
                  <div className="text-xs text-[var(--mut)] mt-0.5">
                    {sub.attended} of {sub.total} classes attended
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-2xl font-bold font-mono tracking-tight" style={{ color: statusColor }}>
                    {stats.percentage}%
                  </div>
                  <span className={`${tagClass} text-[10px] mt-0.5`}>
                    {statusText}
                  </span>
                </div>
              </div>

              {/* Progress Bar with 75% target marker */}
              <div className="relative w-full h-2 rounded-full bg-[var(--soft)] my-2">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, stats.percentage)}%`,
                    backgroundColor: statusColor,
                  }}
                />
                {/* 75% target line indicator */}
                <div
                  className="absolute top-[-2px] bottom-[-2px] w-[2px] bg-[var(--ink)] opacity-40 rounded-full z-10"
                  style={{ left: `${req}%` }}
                  title={`${req}% Target`}
                />
              </div>

              {/* Advice Line */}
              <div className="text-xs mt-2 text-[var(--mut)]">
                {stats.isSafe ? (
                  stats.safeToMiss > 0 ? (
                    <span>You can miss <strong className="text-[var(--ink)]">{stats.safeToMiss}</strong> more {stats.safeToMiss === 1 ? 'class' : 'classes'} safely.</span>
                  ) : (
                    <span>On target! Cannot miss any upcoming classes.</span>
                  )
                ) : (
                  <span className="font-semibold text-[var(--danger)]">
                    Attend the next {stats.needToAttend} {stats.needToAttend === 1 ? 'class' : 'classes'} in a row to reach {req}%.
                  </span>
                )}
              </div>

              {/* Action Buttons Row */}
              <div className="flex flex-wrap items-center gap-1.5 pt-3 mt-2 border-t border-[var(--line)]">
                <button
                  onClick={() => handleMarkPresent(sub)}
                  className="chip text-[11px] py-1 px-2.5"
                  title="Mark class attended (+1)"
                >
                  <Check className="w-3 h-3 text-[var(--ok)]" />
                  <span>Present</span>
                </button>

                <button
                  onClick={() => handleMarkAbsent(sub)}
                  className="chip text-[11px] py-1 px-2.5"
                  title="Mark class missed (+1 missed)"
                >
                  <X className="w-3 h-3 text-[var(--bad)]" />
                  <span>Missed</span>
                </button>

                <button
                  onClick={() => handleMarkCancelled(sub)}
                  className="chip text-[11px] py-1 px-2.5"
                  title="Class cancelled / holiday (does not penalize attendance)"
                >
                  <Ban className="w-3 h-3 text-[var(--mut)]" />
                  <span>Cancelled</span>
                </button>

                <button
                  onClick={() => setExpandedHistorySubjectId(expandedHistorySubjectId === sub.id ? null : sub.id)}
                  className={`chip text-[11px] py-1 px-2.5 ${expandedHistorySubjectId === sub.id ? 'on' : ''}`}
                  title="View attendance history and recorded sessions"
                >
                  <Clock className="w-3 h-3" />
                  <span>History ({sub.history?.length || 0})</span>
                </button>

                {onOpenEmailDrafter && !stats.isSafe && (
                  <button
                    onClick={() =>
                      onOpenEmailDrafter(
                        sub.courseCode,
                        sub.instructor,
                        'attendance_issue',
                        `My current attendance in ${sub.courseName} (${sub.courseCode}) is ${stats.percentage}%, which is below the required ${sub.requiredPercentage}%. I am writing to respectfully request academic guidance or attendance review.`
                      )
                    }
                    className="chip text-[11px] py-1 px-2.5 text-[var(--bad)] border-[var(--bad)]/30 hover:bg-[var(--bad)]/10"
                    title="Draft Excuse / Guidance Email"
                  >
                    <Mail className="w-3 h-3 text-[var(--bad)]" />
                    <span>Excuse Email</span>
                  </button>
                )}

                <button
                  onClick={() => handleOpenEdit(sub)}
                  className="chip text-[11px] py-1 px-2.5"
                  title="Edit attendance counts"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>Edit</span>
                </button>

                {onOpenSubjectHub && (
                  <button
                    onClick={() => onOpenSubjectHub(sub.courseCode)}
                    className="chip text-[11px] py-1 px-2.5"
                    title="Open Subject Hub 360°"
                  >
                    <ExternalLink className="w-3 h-3 text-[var(--acc)]" />
                    <span>Hub</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    if (window.confirm(`Delete ${sub.courseName}?`)) {
                      onDeleteSubject(sub.id);
                    }
                  }}
                  className="chip text-[11px] py-1 px-2 text-[var(--bad)] ml-auto"
                  title="Delete subject"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>

              {/* Expandable History Drawer */}
              {expandedHistorySubjectId === sub.id && (
                <div className="mt-3 pt-3 border-t border-[var(--line)] space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--mut)]">
                    <span>Recorded Attendance Sessions</span>
                    <button
                      onClick={() => setExpandedHistorySubjectId(null)}
                      className="text-[11px] hover:text-[var(--ink)]"
                    >
                      Hide
                    </button>
                  </div>
                  {(!sub.history || sub.history.length === 0) ? (
                    <p className="text-xs text-[var(--mut)] italic py-1">No attendance records logged yet.</p>
                  ) : (
                    <div className="flex flex-col gap-1.5 w-full">
                      {sub.history.map((h) => (
                        <div
                          key={h.id}
                          className="flex items-center justify-between text-xs p-2 rounded-xl bg-[var(--surface-sunken)] border border-[var(--line)]"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`pill font-semibold text-[10px] ${
                                h.status === 'present' ? 'ok' : h.status === 'absent' ? 'bad' : 'mut'
                              }`}
                            >
                              {h.status === 'present' ? 'Present' : h.status === 'absent' ? 'Absent' : 'Cancelled'}
                            </span>
                            <span className="font-mono text-[var(--ink)]">{h.date}</span>
                            {h.time && <span className="text-[var(--mut)] font-mono text-[10px]">{h.time}</span>}
                            {h.sessionSlot && (
                              <span className="text-[var(--acc)] font-mono text-[10px]">
                                [{h.sessionSlot}]
                              </span>
                            )}
                            {h.note && (
                              <span className="text-[var(--mut)] truncate max-w-[120px] text-[10px]">
                                • {h.note}
                              </span>
                            )}
                          </div>
                          <button
                            onClick={() => {
                              const updated = deleteAttendanceEntry(sub, h.id);
                              onUpdateSubject(updated);
                            }}
                            className="text-[var(--mut)] hover:text-[var(--bad)] p-1 transition-colors"
                            title="Delete this attendance record"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Interactive "Can I skip?" Calculator */}
      {subjects.length > 0 && activeSkipSubject && projectedStats && (
        <div className="mt-6">
          <h2>Can I skip?</h2>

          {/* Subject selector if more than 1 subject */}
          {subjects.length > 1 && (
            <div className="chips mb-2">
              {subjects.map((s) => (
                <button
                  key={s.id}
                  onClick={() => setSelectedSkipSubjectId(s.id)}
                  className={`chip ${s.id === activeSkipSubject.id ? 'on' : ''}`}
                >
                  <span>{s.courseCode}</span>
                </button>
              ))}
            </div>
          )}

          {/* Stepper & Result Cards Single Vertical Column */}
          <div className="flex flex-col gap-3 w-full">
            {/* Stepper Card */}
            <div className="card calc mb-0 w-full">
              <div className="min-w-0 flex-1">
                <div className="m truncate">Skip classes in {activeSkipSubject.courseName}</div>
                <div className="big" id="skipn">
                  {skipCount}
                </div>
              </div>
              <div className="step shrink-0">
                <button
                  onClick={() => {
                    triggerHaptic('short');
                    setSkipCount((prev) => Math.max(0, prev - 1));
                  }}
                  className="w-12 h-12 min-h-[48px] min-w-[48px] text-xl font-bold rounded-2xl flex items-center justify-center cursor-pointer"
                  aria-label="Fewer"
                >
                  −
                </button>
                <button
                  onClick={() => {
                    triggerHaptic('short');
                    setSkipCount((prev) => prev + 1);
                  }}
                  className="w-12 h-12 min-h-[48px] min-w-[48px] text-xl font-bold rounded-2xl flex items-center justify-center cursor-pointer"
                  aria-label="More"
                >
                  +
                </button>
              </div>
            </div>

            {/* Result Card */}
            <div className="card mb-0">
              <div className="m">{activeSkipSubject.courseName} would drop to</div>
              <div
                className="t"
                style={{
                  fontSize: '24px',
                  margin: '2px 0',
                  color: projectedStats.isSafe ? 'var(--ink)' : 'var(--bad)',
                }}
              >
                {projectedStats.projectedPct}%
              </div>
              <div
                className="m"
                style={{
                  color: projectedStats.isSafe ? 'var(--ok)' : 'var(--bad)',
                  fontWeight: 600,
                }}
              >
                {projectedStats.isSafe
                  ? 'Still safe (at or above target).'
                  : `Below ${activeSkipSubject.requiredPercentage || 75}% target. Not safe.`}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Subject Modal */}
      {editingSubject && (
        <EduModal
          isOpen={true}
          onClose={() => setEditingSubject(null)}
          title="Edit Subject Attendance"
          subtitle="Adjust class counts and target percentage"
          maxWidth="sm"
        >
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <EduInput
              label="Course Code *"
              value={editCourseCode}
              onChange={(e) => setEditCourseCode(e.target.value.toUpperCase())}
              required
            />
            <EduInput
              label="Course Name"
              value={editCourseName}
              onChange={(e) => setEditCourseName(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-2">
              <EduInput
                label="Attended Classes"
                type="number"
                min={0}
                value={editAttended}
                onChange={(e) => setEditAttended(parseInt(e.target.value) || 0)}
              />
              <EduInput
                label="Total Classes"
                type="number"
                min={0}
                value={editTotal}
                onChange={(e) => setEditTotal(parseInt(e.target.value) || 0)}
              />
            </div>
            <EduInput
              label="Required Target Percentage (0–100%)"
              type="number"
              min={0}
              max={100}
              value={editRequiredPct}
              onChange={(e) => setEditRequiredPct(parseInt(e.target.value) || 75)}
            />
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingSubject(null)}
                className="chip"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="chip on"
              >
                Save Changes
              </button>
            </div>
          </form>
        </EduModal>
      )}

      {/* Add Subject Modal */}
      {isAddModalOpen && (
        <EduModal
          isOpen={true}
          onClose={() => setIsAddModalOpen(false)}
          title="Add New Subject"
          subtitle="Set course details and required attendance"
          maxWidth="sm"
        >
          <form onSubmit={handleCreateSubject} className="space-y-3">
            <EduInput
              label="Course Code *"
              placeholder="e.g. CSE2001 or MAT101"
              value={newCourseCode}
              onChange={(e) => setNewCourseCode(e.target.value.toUpperCase())}
              required
            />
            <EduInput
              label="Course Name"
              placeholder="e.g. Data Structures"
              value={newCourseName}
              onChange={(e) => setNewCourseName(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-2">
              <EduInput
                label="Initial Attended"
                type="number"
                min={0}
                value={newAttended}
                onChange={(e) => setNewAttended(parseInt(e.target.value) || 0)}
              />
              <EduInput
                label="Initial Total"
                type="number"
                min={0}
                value={newTotal}
                onChange={(e) => setNewTotal(parseInt(e.target.value) || 0)}
              />
            </div>
            <EduInput
              label="Target Percentage (0–100%)"
              type="number"
              min={0}
              max={100}
              value={newRequiredPct}
              onChange={(e) => setNewRequiredPct(parseInt(e.target.value) || 75)}
            />
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="chip"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="chip on"
              >
                Add Subject
              </button>
            </div>
          </form>
        </EduModal>
      )}
    </section>
  );
};
