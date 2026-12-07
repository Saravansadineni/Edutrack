import React, { useState } from 'react';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  User,
  CheckSquare,
  FileText,
  HelpCircle,
  FileCode2,
  Mail,
  Sparkles,
  TrendingUp,
  ShieldCheck,
  ShieldAlert,
  ArrowRight,
  ExternalLink,
  UploadCloud,
} from 'lucide-react';
import {
  ClassItem,
  Assignment,
  ExamItem,
  ClassNote,
  QuestionPaper,
  BankQuestion,
  RevisionCard,
  AttendanceSubject,
  Mark,
  StudyTask,
  SyllabusSubject,
} from '../types';
import { calculateAttendanceStats } from '../services/attendanceService';
import { triggerHaptic } from '../services/soundService';
import { EduModal } from './ui/EduModal';

interface SubjectHubModalProps {
  courseCode: string | null;
  isOpen: boolean;
  onClose: () => void;
  classes: ClassItem[];
  assignments: Assignment[];
  exams: ExamItem[];
  notes: ClassNote[];
  questionPapers: QuestionPaper[];
  bankQuestions: BankQuestion[];
  revisionCards: RevisionCard[];
  attendanceSubjects: AttendanceSubject[];
  syllabus?: SyllabusSubject[];
  marks?: Mark[];
  studyTasks?: StudyTask[];
  onOpenEmailDrafter: (courseCode: string, facultyName?: string) => void;
  onOpenDoubtAssistant: (contextTopic?: string) => void;
  onOpenUploadSyllabus?: (courseCode: string) => void;
  onNavigateToTab: (tab: any) => void;
  onMarkPresent: (subject: AttendanceSubject) => void;
  onMarkAbsent: (subject: AttendanceSubject) => void;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const SubjectHubModal: React.FC<SubjectHubModalProps> = ({
  courseCode,
  isOpen,
  onClose,
  classes,
  assignments,
  exams,
  notes,
  questionPapers,
  bankQuestions,
  revisionCards,
  attendanceSubjects,
  syllabus = [],
  marks = [],
  studyTasks = [],
  onOpenEmailDrafter,
  onOpenDoubtAssistant,
  onOpenUploadSyllabus,
  onNavigateToTab,
  onMarkPresent,
  onMarkAbsent,
}) => {
  if (!courseCode || !isOpen) return null;

  const codeClean = courseCode.trim().toUpperCase();

  const subjectSyllabus = (syllabus || []).find(
    (s) => (s.courseCode || '').trim().toUpperCase() === codeClean
  );

  // Find all related resources
  const subjectClasses = classes.filter(
    (c) => (c.code || '').trim().toUpperCase() === codeClean || (c.title || '').toLowerCase().includes(courseCode.toLowerCase())
  );
  const primaryTitle = subjectClasses[0]?.title || courseCode;
  const primaryInstructor = subjectClasses.find((c) => c.instructor)?.instructor;

  const subjectAttendance = attendanceSubjects.find(
    (s) => (s.courseCode || '').trim().toUpperCase() === codeClean
  );

  const subjectAssignments = assignments.filter(
    (a) => (a.courseCode || '').trim().toUpperCase() === codeClean
  );
  const subjectExams = exams.filter(
    (e) => (e.courseCode || '').trim().toUpperCase() === codeClean
  );
  const subjectNotes = notes.filter(
    (n) => (n.courseCode || '').trim().toUpperCase() === codeClean
  );
  const subjectPapers = questionPapers.filter(
    (p) => (p.courseCode || '').trim().toUpperCase() === codeClean
  );
  const subjectBankQuestions = bankQuestions.filter(
    (q) => (q.courseCode || '').trim().toUpperCase() === codeClean
  );
  const subjectRevisionCards = revisionCards.filter(
    (r) => (r.courseCode || '').trim().toUpperCase() === codeClean
  );
  const subjectMarks = marks.filter(
    (m) => (m.courseCode || '').trim().toUpperCase() === codeClean
  );
  const subjectStudyTasks = studyTasks.filter(
    (t) => (t.courseCode || '').trim().toUpperCase() === codeClean
  );

  const attStats = subjectAttendance
    ? calculateAttendanceStats(
        subjectAttendance.attended,
        subjectAttendance.total,
        subjectAttendance.requiredPercentage
      )
    : null;

  return (
    <EduModal
      isOpen={isOpen}
      onClose={onClose}
      title={`${codeClean} — Subject Hub`}
      subtitle={primaryTitle}
      icon={<BookOpen className="w-4 h-4 text-[#8EA6C4]" />}
      maxWidth="lg"
    >
      <div className="space-y-4 font-sans text-xs max-h-[75vh] overflow-y-auto pr-1">
        {/* Quick Action Bar: Email Faculty & Ask Doubt */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              onClose();
              onOpenEmailDrafter(codeClean, primaryInstructor);
            }}
            className="flex-1 min-w-[140px] py-2 px-3 rounded-[16px] bg-[#1D2128] hover:bg-[#252A33] text-[#8EA6C4] hover:text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn active:shadow-neu-inset flex items-center justify-center space-x-1.5 transition-all font-medium"
          >
            <Mail className="w-3.5 h-3.5 text-[#8EA6C4]" />
            <span>Draft Faculty Email</span>
          </button>

          <button
            onClick={() => {
              onClose();
              onOpenDoubtAssistant(codeClean);
            }}
            className="flex-1 min-w-[140px] py-2 px-3 rounded-[16px] bg-[#8EA6C4] hover:bg-[#9DB4D1] text-[#15171C] font-semibold shadow-neu-accent flex items-center justify-center space-x-1.5 transition-all"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Ask Doubt with AI</span>
          </button>
        </div>

        {/* 1. Attendance Overview Card */}
        {attStats && subjectAttendance && (
          <div className="p-3.5 rounded-[20px] bg-[#171A20] border border-white/[0.05] shadow-neu-inset space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#F5F7FA] flex items-center space-x-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#86A88D]" />
                <span>Attendance Standing</span>
              </span>
              <span
                className={`font-mono font-bold text-sm ${
                  attStats.isSafe ? 'text-[#86A88D]' : 'text-[#D97979]'
                }`}
              >
                {attStats.percentage}% ({attStats.attended}/{attStats.total})
              </span>
            </div>

            <div className="w-full h-2 rounded-full bg-[#15171C] border border-white/[0.05] overflow-hidden shadow-neu-inset">
              <div
                className={`h-full rounded-full ${attStats.isSafe ? 'bg-[#86A88D]' : 'bg-[#D97979]'}`}
                style={{ width: `${Math.min(100, attStats.percentage)}%` }}
              />
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#98A2B3]">
              <span>
                {attStats.isSafe
                  ? `Safe to miss ${attStats.safeToMiss} classes`
                  : `Need to attend next ${attStats.needToAttend} classes`}
              </span>
              <div className="flex items-center space-x-1">
                <button
                  onClick={() => onMarkPresent(subjectAttendance)}
                  className="px-2 py-0.5 rounded bg-[#1D2128] text-[#86A88D] border border-[#86A88D]/30"
                >
                  +Present
                </button>
                <button
                  onClick={() => onMarkAbsent(subjectAttendance)}
                  className="px-2 py-0.5 rounded bg-[#1D2128] text-[#D97979] border border-[#D97979]/30"
                >
                  +Absent
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2. Timetable Schedule Slots */}
        <div className="space-y-2">
          <h4 className="text-[11px] uppercase tracking-wider font-semibold text-[#8EA6C4] flex items-center space-x-1.5">
            <Calendar className="w-3.5 h-3.5" />
            <span>Weekly Class Sessions ({subjectClasses.length})</span>
          </h4>

          {subjectClasses.length === 0 ? (
            <p className="text-[#98A2B3] italic text-xs">No recurring weekly sessions recorded.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {subjectClasses.map((cls) => (
                <div
                  key={cls.id}
                  className="p-2.5 rounded-[16px] bg-[#171A20] border border-white/[0.04] shadow-neu-inset space-y-1"
                >
                  <div className="flex items-center justify-between font-mono font-medium text-[#F5F7FA]">
                    <span>{DAYS[cls.dayOfWeek]}</span>
                    <span>{cls.startTime} – {cls.endTime}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#98A2B3]">
                    <span className="flex items-center space-x-1">
                      <MapPin className="w-3 h-3 text-[#8EA6C4]" />
                      <span>{cls.room || 'Room TBD'}</span>
                    </span>
                    {cls.instructor && (
                      <span className="flex items-center space-x-1">
                        <User className="w-3 h-3 text-[#8EA6C4]" />
                        <span>{cls.instructor}</span>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 3. Assignments & Exams */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] uppercase tracking-wider font-semibold text-[#8EA6C4] flex items-center space-x-1.5">
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Assignments & Exams ({subjectAssignments.length + subjectExams.length})</span>
            </h4>
            <button
              onClick={() => {
                onClose();
                onNavigateToTab('tasks');
              }}
              className="text-[11px] text-[#8EA6C4] hover:underline"
            >
              View in Tasks →
            </button>
          </div>

          <div className="space-y-1.5">
            {subjectAssignments.length === 0 && subjectExams.length === 0 && (
              <p className="text-[#98A2B3] italic text-xs">No assignments or exams recorded for this course.</p>
            )}

            {subjectAssignments.map((a) => (
              <div
                key={a.id}
                className="p-2.5 rounded-[16px] bg-[#171A20] border border-white/[0.04] shadow-neu-inset flex items-center justify-between"
              >
                <div className="flex items-center space-x-2">
                  <span className={`w-2 h-2 rounded-full ${a.completed ? 'bg-[#86A88D]' : 'bg-[#D97979]'}`} />
                  <span className={`text-xs ${a.completed ? 'line-through text-[#98A2B3]' : 'text-[#F5F7FA]'}`}>
                    {a.title}
                  </span>
                </div>
                <span className="text-[10px] uppercase font-semibold text-[#8EA6C4]">
                  {a.priority}
                </span>
              </div>
            ))}

            {subjectExams.map((e) => (
              <div
                key={e.id}
                className="p-2.5 rounded-[16px] bg-[#171A20] border border-amber-500/20 shadow-neu-inset flex items-center justify-between"
              >
                <span className="text-xs text-[#F5F7FA] font-medium flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Exam: {e.title}</span>
                </span>
                <span className="text-[10px] font-mono text-amber-300">
                  {e.examDate ? new Date(e.examDate).toLocaleDateString() : 'Date TBD'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* 4. Curriculum & Syllabus (Requirement 6 & 10) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] uppercase tracking-wider font-semibold text-[#8EA6C4] flex items-center space-x-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Curriculum & Syllabus ({subjectSyllabus?.modules?.length || 0} Modules)</span>
            </h4>
            {onOpenUploadSyllabus && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenUploadSyllabus(codeClean);
                }}
                className="text-[11px] text-[#8EA6C4] hover:text-[#F5F7FA] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <UploadCloud className="w-3 h-3" />
                <span>{subjectSyllabus ? 'Update Syllabus' : 'Upload Syllabus'}</span>
              </button>
            )}
          </div>

          {!subjectSyllabus || !subjectSyllabus.modules || subjectSyllabus.modules.length === 0 ? (
            <div className="p-4 rounded-[16px] bg-[#171A20] border border-white/[0.04] text-center space-y-2">
              <p className="text-[#98A2B3] text-xs">No syllabus uploaded for {codeClean} yet.</p>
              {onOpenUploadSyllabus && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenUploadSyllabus(codeClean);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-[var(--acc)] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>Upload Syllabus</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {subjectSyllabus.modules.map((mod, idx) => {
                const modNumberMatch = mod.title.match(/(?:module|unit|mod|ch)[\s_.-]*([0-9ivx]+)/i);
                const modFiles = [...subjectNotes, ...subjectPapers].filter((f) => {
                  if (!f.module) return false;
                  if (f.module.toLowerCase() === mod.title.toLowerCase()) return true;
                  if (modNumberMatch && f.module.toLowerCase().includes(modNumberMatch[1].toLowerCase())) return true;
                  return false;
                });

                return (
                  <div
                    key={mod.id || idx}
                    className="p-3 rounded-[16px] bg-[#171A20] border border-white/[0.04] shadow-neu-inset space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-[#F5F7FA]">{mod.title}</span>
                      <span className="text-[10px] text-[#8EA6C4] font-mono">
                        {mod.topics?.length || 0} topics {modFiles.length > 0 && `• ${modFiles.length} files`}
                      </span>
                    </div>

                    {/* Topics Checklist */}
                    <div className="space-y-1 pl-1">
                      {(mod.topics || []).map((topic, tIdx) => (
                        <div key={tIdx} className="flex items-center gap-2 text-xs text-[#98A2B3]">
                          <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                          <span className="truncate">{topic}</span>
                        </div>
                      ))}
                    </div>

                    {/* Attached Files under this Module (Requirement 9: Subject -> Module -> Category -> File) */}
                    {modFiles.length > 0 && (
                      <div className="pt-2 mt-2 border-t border-white/[0.04] space-y-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#8EA6C4] block">
                          Module Files ({modFiles.length})
                        </span>
                        <div className="space-y-1">
                          {modFiles.map((file) => (
                            <div
                              key={file.id}
                              className="p-2 rounded-xl bg-[#1D2128] border border-white/[0.03] flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0 flex-1 flex items-center gap-1.5">
                                <FileText className="w-3 h-3 text-[#8EA6C4] shrink-0" />
                                <span className="text-xs text-[#F5F7FA] font-medium truncate">
                                  {file.title}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#252A33] text-[#8EA6C4]">
                                  {file.category || 'Study Material'}
                                </span>
                                {file.topic && (
                                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400">
                                    {file.topic}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 5. Notes & Question Papers */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] uppercase tracking-wider font-semibold text-[#8EA6C4] flex items-center space-x-1.5">
              <FileText className="w-3.5 h-3.5" />
              <span>Notes & Papers ({subjectNotes.length} notes • {subjectPapers.length} papers)</span>
            </h4>
            <button
              onClick={() => {
                onClose();
                onNavigateToTab('notes');
              }}
              className="text-[11px] text-[#8EA6C4] hover:underline"
            >
              Open in Notes →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {subjectNotes.map((n) => (
              <div
                key={n.id}
                className="p-2.5 rounded-[16px] bg-[#171A20] border border-white/[0.04] shadow-neu-inset space-y-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="font-semibold text-xs text-[#F5F7FA] truncate flex-1">{n.title}</p>
                  {n.module && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#252A33] text-[#8EA6C4] shrink-0 font-medium">
                      {n.module}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] text-[#8EA6C4] px-1.5 py-0.2 rounded bg-white/[0.04]">
                    {n.category || 'Note'}
                  </span>
                  {n.topic && (
                    <span className="text-[9px] text-emerald-400 px-1.5 py-0.2 rounded bg-emerald-500/10">
                      {n.topic}
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-[#98A2B3] truncate">{n.content || (n.fileName ? `File: ${n.fileName}` : 'Empty note')}</p>
              </div>
            ))}

            {subjectPapers.map((p) => (
              <div
                key={p.id}
                className="p-2.5 rounded-[16px] bg-[#171A20] border border-white/[0.04] shadow-neu-inset space-y-1"
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="font-semibold text-xs text-[#F5F7FA] truncate flex-1">{p.title}</p>
                  {p.module && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#252A33] text-[#8EA6C4] shrink-0 font-medium">
                      {p.module}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] text-[#8EA6C4] px-1.5 py-0.2 rounded bg-white/[0.04]">
                    {p.examType.toUpperCase()} • {p.year}
                  </span>
                  {p.topic && (
                    <span className="text-[9px] text-emerald-400 px-1.5 py-0.2 rounded bg-emerald-500/10">
                      {p.topic}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 5. Revision, Question Bank, Marks & Study Tasks Links */}
        <div className="space-y-2">
          <h4 className="text-[11px] uppercase tracking-wider font-semibold text-[#8EA6C4] flex items-center space-x-1.5">
            <FileCode2 className="w-3.5 h-3.5" />
            <span>Academic Resources</span>
          </h4>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => {
                onClose();
                onNavigateToTab('revision');
              }}
              className="p-2.5 rounded-[16px] bg-[#171A20] hover:bg-[#252A33] border border-white/[0.05] shadow-neu-btn text-left"
            >
              <span className="font-semibold text-xs text-[#F5F7FA] block">Formula Cards</span>
              <span className="text-[10px] text-[#86A88D]">{subjectRevisionCards.length} cards</span>
            </button>

            <button
              onClick={() => {
                onClose();
                onNavigateToTab('questions');
              }}
              className="p-2.5 rounded-[16px] bg-[#171A20] hover:bg-[#252A33] border border-white/[0.05] shadow-neu-btn text-left"
            >
              <span className="font-semibold text-xs text-[#F5F7FA] block">Question Bank</span>
              <span className="text-[10px] text-[#8EA6C4]">{subjectBankQuestions.length} questions</span>
            </button>

            <button
              onClick={() => {
                onClose();
                onNavigateToTab('marks');
              }}
              className="p-2.5 rounded-[16px] bg-[#171A20] hover:bg-[#252A33] border border-white/[0.05] shadow-neu-btn text-left"
            >
              <span className="font-semibold text-xs text-[#F5F7FA] block">Marks & Grades</span>
              <span className="text-[10px] text-[#8EA6C4]">{subjectMarks.length} records</span>
            </button>

            <button
              onClick={() => {
                onClose();
                onNavigateToTab('study');
              }}
              className="p-2.5 rounded-[16px] bg-[#171A20] hover:bg-[#252A33] border border-white/[0.05] shadow-neu-btn text-left"
            >
              <span className="font-semibold text-xs text-[#F5F7FA] block">Study Planner</span>
              <span className="text-[10px] text-[#86A88D]">{subjectStudyTasks.length} tasks</span>
            </button>
          </div>
        </div>
      </div>
    </EduModal>
  );
};
