import React, { useMemo } from 'react';
import { ArrowLeft, BookOpen, Clock, BarChart3, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  ClassItem,
  Assignment,
  ExamItem,
  AttendanceSubject,
  SyllabusSubject,
  BankQuestion,
  RevisionCard,
  StudySession,
  Mark,
  TabType,
} from '../types';
import { triggerHaptic } from '../services/soundService';

interface SemesterProgressViewProps {
  classes: ClassItem[];
  assignments: Assignment[];
  exams: ExamItem[];
  attendanceSubjects: AttendanceSubject[];
  syllabus: SyllabusSubject[];
  bankQuestions: BankQuestion[];
  revisionCards: RevisionCard[];
  studySessions: StudySession[];
  marks: Mark[];
  onNavigate: (tab: TabType) => void;
  onOpenSubjectHub: (courseCode: string) => void;
  onBack: () => void;
}

const ProgressBar = ({ label, current, total, color }: { label: string; current: number; total: number; color?: string }) => {
  const pct = total > 0 ? Math.round((current / total) * 100) : 0;
  return (
    <div className="mb-4">
      <div className="flex justify-between text-sm mb-1">
        <span className="text-neu-text font-medium">{label}</span>
        <span className="text-neu-muted">{current}/{total}</span>
      </div>
      <div className="h-2 rounded-full bg-neu-secondary overflow-hidden shadow-neu-inset">
        <div className={`h-full rounded-full transition-all duration-500 ${color || 'bg-neu-accent'}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
};

export const SemesterProgressView: React.FC<SemesterProgressViewProps> = ({
  classes,
  assignments,
  exams,
  attendanceSubjects,
  syllabus,
  bankQuestions,
  studySessions,
  marks,
  onNavigate,
  onOpenSubjectHub,
  onBack
}) => {
  const handleBack = () => {
    triggerHaptic('short');
    onBack();
  };

  const handleSubjectClick = (courseCode: string) => {
    triggerHaptic('short');
    onOpenSubjectHub(courseCode);
  };

  // Derive unique subjects from classes
  const subjectsMap = useMemo(() => {
    const map = new Map<string, string>(); // courseCode -> subjectName
    classes.forEach(c => {
      const code = c.code || c.title;
      if (!map.has(code)) {
        map.set(code, c.title);
      }
    });
    return map;
  }, [classes]);

  const uniqueSubjects = Array.from(subjectsMap.entries()).map(([courseCode, subject]) => ({ courseCode, subject }));

  // Global metrics
  const totalSubjectsCount = uniqueSubjects.length;

  const overallAttendance = useMemo(() => {
    if (attendanceSubjects.length === 0) return 0;
    const totalPresent = attendanceSubjects.reduce((sum, subj) => sum + (subj.attended || 0), 0);
    const totalConducted = attendanceSubjects.reduce((sum, subj) => sum + (subj.total || 0), 0);
    return totalConducted > 0 ? Math.round((totalPresent / totalConducted) * 100) : 0;
  }, [attendanceSubjects]);

  const totalStudyTime = useMemo(() => {
    return studySessions.reduce((sum, session) => sum + (session.durationMinutes || 0), 0);
  }, [studySessions]);

  const formatStudyTime = (minutes: number) => {
    const hrs = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hrs}h ${mins}m`;
  };

  // Classes Progress
  const classesProgress = useMemo(() => {
    const now = new Date();
    const currentDayIndex = now.getDay(); // 0 (Sun) to 6 (Sat)
    // Convert currentDayIndex (Sun=0, Mon=1) to string 'Monday' etc.
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const currentDayName = days[currentDayIndex];
    const currentTimeStr = now.toTimeString().slice(0, 5); // HH:MM

    let completed = 0;
    const total = classes.length;

    classes.forEach(c => {
      const classDayIndex = c.dayOfWeek;
      if (classDayIndex < currentDayIndex) {
        completed++;
      } else if (classDayIndex === currentDayIndex && c.endTime < currentTimeStr) {
        completed++;
      }
    });
    return { completed, total };
  }, [classes]);

  // Assignments Progress
  const assignmentsProgress = useMemo(() => {
    const total = assignments.length;
    const completed = assignments.filter(a => a.completed).length;
    return { completed, total };
  }, [assignments]);

  // Syllabus Progress
  const syllabusProgress = useMemo(() => {
    let total = 0;
    let completed = 0;
    syllabus.forEach(sub => {
      sub.modules.forEach(mod => {
        total++;
        if (mod.completed) completed++;
      });
    });
    return { completed, total };
  }, [syllabus]);

  // Exams Progress
  const examsProgress = useMemo(() => {
    const total = exams.length;
    const now = new Date().toISOString();
    const completed = exams.filter(e => e.examDate < now).length;
    return { completed, total };
  }, [exams]);

  // Subject Stats
  const subjectStats = useMemo(() => {
    return uniqueSubjects.map(({ courseCode, subject }) => {
      const att = attendanceSubjects.find(a => a.courseCode === courseCode);
      const attPct = att && att.total > 0 ? Math.round((att.attended / att.total) * 100) : null;

      const subSyllabus = syllabus.find(s => s.courseCode === courseCode);
      let modsTotal = 0;
      let modsCompleted = 0;
      if (subSyllabus) {
        modsTotal = subSyllabus.modules.length;
        modsCompleted = subSyllabus.modules.filter(m => m.completed).length;
      }

      const subAssignments = assignments.filter(a => a.courseCode === courseCode);
      const assignTotal = subAssignments.length;
      const assignCompleted = subAssignments.filter(a => a.completed).length;

      const pyqCount = bankQuestions.filter(q => q.courseCode === courseCode).length;

      const studyTime = studySessions
        .filter(s => s.courseCode === courseCode)
        .reduce((sum, s) => sum + (s.durationMinutes || 0), 0);

      const latestMark = marks
        .filter(m => m.courseCode === courseCode)
        .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())[0];

      return {
        courseCode,
        subject,
        attPct,
        modsTotal,
        modsCompleted,
        assignTotal,
        assignCompleted,
        pyqCount,
        studyTime,
        latestMark
      };
    }).sort((a, b) => {
      // Sort: needs attention first (lowest att %, most pending assignments)
      const aAtt = a.attPct ?? 100;
      const bAtt = b.attPct ?? 100;
      if (aAtt !== bAtt) return aAtt - bAtt;

      const aPendingAssign = a.assignTotal - a.assignCompleted;
      const bPendingAssign = b.assignTotal - b.assignCompleted;
      return bPendingAssign - aPendingAssign;
    });
  }, [uniqueSubjects, attendanceSubjects, syllabus, assignments, bankQuestions, studySessions, marks]);

  if (uniqueSubjects.length === 0) {
    return (
      <div className="p-6 flex flex-col items-center justify-center min-h-[50vh] text-center">
        <button onClick={handleBack} className="self-start mb-6 p-2 rounded-xl bg-neu-surface shadow-neu-btn">
          <ArrowLeft size={20} className="text-neu-text" />
        </button>
        <BarChart3 size={56} className="text-neu-muted mb-4 opacity-40" />
        <h2 className="text-lg font-bold mb-2 text-neu-text">No Classes Found</h2>
        <p className="text-neu-muted text-xs sm:text-sm max-w-xs mb-6">
          Add classes to your timetable to see semester progress.
        </p>
        <button
          onClick={() => onNavigate('timetable')}
          className="px-5 py-2.5 bg-klas text-neu-bg rounded-xl text-xs sm:text-sm font-semibold shadow-neu-btn active:scale-95 transition-all"
        >
          Go to Timetable
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <button onClick={handleBack} className="p-2 rounded-xl bg-neu-surface shadow-neu-btn active:shadow-neu-inset transition-all cursor-pointer">
            <ArrowLeft size={18} className="text-neu-text" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-neu-text">Semester Progress</h1>
            <p className="text-xs text-neu-muted">Comprehensive academic trajectory</p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <div className="card p-3 sm:p-4 flex flex-col items-center justify-center text-center">
            <BookOpen size={18} className="text-neu-accent mb-1.5" />
            <div className="text-xl sm:text-2xl font-bold text-neu-text">{totalSubjectsCount}</div>
            <div className="text-[11px] sm:text-xs text-neu-muted">Subjects</div>
          </div>
          <div className="card p-3 sm:p-4 flex flex-col items-center justify-center text-center">
            <CheckCircle2 size={18} className="text-neu-success mb-1.5" />
            <div className="text-xl sm:text-2xl font-bold text-neu-text">{overallAttendance}%</div>
            <div className="text-[11px] sm:text-xs text-neu-muted">Attendance</div>
          </div>
          <div className="card p-3 sm:p-4 flex flex-col items-center justify-center text-center">
            <Clock size={18} className="text-neu-accent mb-1.5" />
            <div className="text-base sm:text-xl font-bold text-neu-text truncate max-w-full">{formatStudyTime(totalStudyTime)}</div>
            <div className="text-[11px] sm:text-xs text-neu-muted">Study Time</div>
          </div>
        </div>
      </div>

      <div className="space-y-6">
        {/* Progress Bars Section */}
        <section>
          <h2 className="text-sm font-semibold text-neu-muted uppercase tracking-wider mb-3">Overall Progress</h2>
          <div className="card p-4 sm:p-5">
            <ProgressBar label="Classes This Week" current={classesProgress.completed} total={classesProgress.total} />
            <ProgressBar label="Assignments" current={assignmentsProgress.completed} total={assignmentsProgress.total} />
            <ProgressBar label="Syllabus Modules" current={syllabusProgress.completed} total={syllabusProgress.total} />
            <ProgressBar label="Exams" current={examsProgress.completed} total={examsProgress.total} />
          </div>
        </section>

        {/* Per-Subject Cards */}
        <section>
          <h2 className="text-sm font-semibold text-neu-muted uppercase tracking-wider mb-3">Subject Breakdown</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 items-start">
            {subjectStats.map((stat) => (
              <div
                key={stat.courseCode}
                onClick={() => handleSubjectClick(stat.courseCode)}
                className="card p-4 sm:p-5 active:scale-[0.99] transition-all cursor-pointer"
              >
                <div className="flex justify-between items-start mb-3 gap-2">
                  <div className="min-w-0">
                    <h3 className="font-bold text-base text-neu-text truncate">{stat.subject}</h3>
                    <span className="text-[11px] font-medium px-2 py-0.5 bg-neu-secondary text-neu-muted rounded-md mt-1 inline-block">
                      {stat.courseCode}
                    </span>
                  </div>
                  {stat.attPct !== null && (
                    <div className={`shrink-0 px-2 py-1 rounded-md text-xs font-bold ${stat.attPct < 75 ? 'text-neu-error bg-neu-error/10' : 'text-neu-success bg-neu-success/10'}`}>
                      {stat.attPct}% Att
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs mt-3">
                  <div className="flex justify-between items-center bg-neu-secondary/40 rounded-lg p-2">
                    <span className="text-neu-muted">Syllabus</span>
                    <span className="font-medium text-neu-text">{stat.modsCompleted}/{stat.modsTotal}</span>
                  </div>
                  <div className="flex justify-between items-center bg-neu-secondary/40 rounded-lg p-2">
                    <span className="text-neu-muted">Tasks</span>
                    <span className="font-medium text-neu-text">{stat.assignCompleted}/{stat.assignTotal}</span>
                  </div>
                  <div className="flex justify-between items-center bg-neu-secondary/40 rounded-lg p-2">
                    <span className="text-neu-muted">Study</span>
                    <span className="font-medium text-neu-text">{formatStudyTime(stat.studyTime)}</span>
                  </div>
                  <div className="flex justify-between items-center bg-neu-secondary/40 rounded-lg p-2">
                    <span className="text-neu-muted">PYQs</span>
                    <span className="font-medium text-neu-text">{stat.pyqCount}</span>
                  </div>
                </div>

                {stat.latestMark && (
                  <div className="mt-3 p-2.5 bg-neu-secondary/30 rounded-xl flex justify-between items-center border border-neu-divider/30 text-xs">
                    <span className="text-neu-muted flex items-center gap-1.5 truncate">
                      <AlertCircle size={13} className="text-neu-accent shrink-0" />
                      <span className="truncate">Latest ({stat.latestMark.assessmentName}):</span>
                    </span>
                    <span className="font-bold text-neu-text shrink-0">{stat.latestMark.marksObtained}/{stat.latestMark.totalMarks}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
