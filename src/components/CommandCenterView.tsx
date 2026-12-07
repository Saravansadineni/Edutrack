import React, { useMemo } from 'react';
import { 
  ClassItem, Assignment, ExamItem, AttendanceSubject, 
  StudyTask, StudySession, Mark, TabType 
} from '../types';
import { 
  Calendar, CheckSquare, BookOpen, Clock, 
  Sparkles, ArrowRight, BarChart3, 
  PlusCircle, MessageSquare, Layers, MapPin, AlertCircle
} from 'lucide-react';

interface CommandCenterViewProps {
  classes: ClassItem[];
  assignments: Assignment[];
  exams: ExamItem[];
  attendanceSubjects: AttendanceSubject[];
  studyTasks: StudyTask[];
  studySessions: StudySession[];
  marks: Mark[];
  userName?: string;
  onNavigate: (tab: TabType) => void;
  onOpenSubjectHub: (courseCode: string) => void;
  onSelectClassDetails: (cls: ClassItem) => void;
}

export const CommandCenterView: React.FC<CommandCenterViewProps> = ({
  classes,
  assignments,
  exams,
  attendanceSubjects,
  studyTasks,
  studySessions,
  marks,
  userName = '',
  onNavigate,
  onOpenSubjectHub,
  onSelectClassDetails
}) => {
  const now = new Date();
  const currentHour = now.getHours();
  
  // Greeting logic
  const greeting = useMemo(() => {
    if (currentHour < 12) return 'Good morning';
    if (currentHour < 17) return 'Good afternoon';
    return 'Good evening';
  }, [currentHour]);

  // Current Date string
  const dateString = useMemo(() => {
    return now.toLocaleDateString(undefined, { 
      weekday: 'long', 
      month: 'short', 
      day: 'numeric' 
    });
  }, [now]);

  // Next upcoming class today
  const nextClass = useMemo(() => {
    const todayDayOfWeek = now.getDay();
    const currentTimeStr = now.toTimeString().slice(0, 5); // HH:MM
    
    const todaysClasses = classes
      .filter(c => c.dayOfWeek === todayDayOfWeek)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    return todaysClasses.find(c => c.endTime >= currentTimeStr) || null;
  }, [classes, now]);

  // Assignments counts
  const assignmentStats = useMemo(() => {
    const pending = assignments.filter(a => !a.completed);
    const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString();
    const dueSoon = pending.filter(a => a.dueDate <= in48Hours);
    const overdue = pending.filter(a => a.dueDate < now.toISOString());

    return {
      pendingCount: pending.length,
      dueSoonCount: dueSoon.length,
      overdueCount: overdue.length
    };
  }, [assignments, now]);

  // Next Upcoming Exam
  const upcomingExam = useMemo(() => {
    const futureExams = exams
      .filter(e => new Date(e.examDate) >= now)
      .sort((a, b) => new Date(a.examDate).getTime() - new Date(b.examDate).getTime());

    if (futureExams.length === 0) return null;

    const exam = futureExams[0];
    const diffTime = Math.abs(new Date(exam.examDate).getTime() - now.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    return { ...exam, daysRemaining: diffDays };
  }, [exams, now]);

  // Study Progress
  const studyStats = useMemo(() => {
    const todayDateStr = now.toISOString().slice(0, 10);
    const todaySessions = studySessions.filter(s => s.startTime.startsWith(todayDateStr));
    const totalMinutes = todaySessions.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
    const pendingTasks = studyTasks.filter(t => t.status !== 'completed');

    return {
      minutesToday: totalMinutes,
      pendingTasksCount: pendingTasks.length
    };
  }, [studySessions, studyTasks, now]);

  // Top Attendance Subjects
  const topAttendance = useMemo(() => {
    return attendanceSubjects.slice(0, 5).map(s => {
      const percentage = s.total > 0 ? Math.round((s.attended / s.total) * 100) : 100;
      return { ...s, percentage };
    });
  }, [attendanceSubjects]);

  // Recent 3 marks
  const recentMarks = useMemo(() => {
    return [...marks]
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .slice(0, 3);
  }, [marks]);

  return (
    <div className="flex flex-col gap-4 pb-12 font-sans">
      {/* Top Greeting Header */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-xl font-bold text-neu-text">
            {userName ? (
              <>{greeting}, <span className="text-neu-accent">{userName}</span></>
            ) : (
              greeting
            )}
          </h1>
          <p className="text-xs text-neu-muted mt-0.5">{dateString}</p>
        </div>
        <button 
          onClick={() => onNavigate('search')}
          className="p-2 rounded-xl bg-neu-surface border border-neu-divider shadow-neu-btn text-neu-muted hover:text-neu-accent cursor-pointer active:scale-95 transition-all"
        >
          <Sparkles className="w-4 h-4" />
        </button>
      </div>

      {/* Next Class Hero Card */}
      <div className="card p-4 border border-klas/30 bg-gradient-to-br from-neu-surface to-neu-surface shadow-neu-raised">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-neu-accent" />
            <span className="text-[11px] font-semibold tracking-wider uppercase text-neu-accent">Next Class</span>
          </div>
          {nextClass && (
            <span className="pill ok text-xs font-mono">
              {nextClass.startTime} – {nextClass.endTime}
            </span>
          )}
        </div>

        {nextClass ? (
          <div 
            className="cursor-pointer group"
            onClick={() => onSelectClassDetails(nextClass)}
          >
            <h3 className="text-base font-bold text-neu-text group-hover:text-neu-accent transition-colors truncate">
              {nextClass.title}
            </h3>
            <div className="flex items-center gap-3 mt-1.5 text-xs text-neu-muted">
              <span className="font-mono text-neu-accent">{nextClass.code || 'Course'}</span>
              {nextClass.room && (
                <span className="flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> {nextClass.room}
                </span>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs text-neu-muted py-1">No more classes scheduled for today.</p>
        )}
      </div>

      {/* Quick Actions Grid */}
      <div>
        <span className="text-xs font-semibold uppercase tracking-wider text-neu-muted px-1 block mb-2">
          Quick Actions
        </span>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {[
            { label: '+ Task', icon: <CheckSquare className="w-4 h-4 text-amber-400" />, tab: 'tasks' as TabType },
            { label: 'Attendance', icon: <BarChart3 className="w-4 h-4 text-neu-success" />, tab: 'attendance' as TabType },
            { label: 'Notes', icon: <BookOpen className="w-4 h-4 text-neu-accent" />, tab: 'notes' as TabType },
            { label: 'Focus Timer', icon: <Clock className="w-4 h-4 text-purple-400" />, tab: 'focus' as TabType },
            { label: 'Study', icon: <MessageSquare className="w-4 h-4 text-cyan-400" />, tab: 'doubt' as TabType },
            { label: 'Calendar', icon: <Calendar className="w-4 h-4 text-pink-400" />, tab: 'calendar' as TabType },
          ].map((action, i) => (
            <button
              key={i}
              onClick={() => onNavigate(action.tab)}
              className="p-3 rounded-2xl bg-neu-surface border border-neu-divider shadow-neu-btn flex flex-col items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer"
            >
              {action.icon}
              <span className="text-xs font-medium text-neu-text">{action.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Overview Cards: Assignments & Exams */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Assignments Card */}
        <div 
          className="card p-3.5 flex flex-col justify-between cursor-pointer hover:border-neu-accent/40 transition-all"
          onClick={() => onNavigate('tasks')}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neu-muted uppercase">Assignments</span>
            <CheckSquare className="w-4 h-4 text-amber-400" />
          </div>
          <div className="my-2">
            <p className="text-2xl font-bold text-neu-text">{assignmentStats.pendingCount}</p>
            <p className="text-[11px] text-neu-muted">
              {assignmentStats.dueSoonCount > 0 ? (
                <span className="text-amber-400">{assignmentStats.dueSoonCount} due soon</span>
              ) : 'All caught up'}
            </p>
          </div>
          <div className="flex items-center gap-1 text-[11px] text-neu-accent font-medium">
            <span>View all</span>
            <ArrowRight className="w-3 h-3" />
          </div>
        </div>

        {/* Exams Card */}
        <div 
          className="card p-3.5 flex flex-col justify-between cursor-pointer hover:border-neu-accent/40 transition-all"
          onClick={() => onNavigate('exams')}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neu-muted uppercase">Exams</span>
            <Calendar className="w-4 h-4 text-neu-error" />
          </div>
          <div className="my-2">
            {upcomingExam ? (
              <>
                <p className="text-2xl font-bold text-neu-error">{upcomingExam.daysRemaining}d</p>
                <p className="text-[11px] text-neu-text truncate">{upcomingExam.title}</p>
              </>
            ) : (
              <>
                <p className="text-2xl font-bold text-neu-text">0</p>
                <p className="text-[11px] text-neu-muted">No exams scheduled</p>
              </>
            )}
          </div>
          <div className="flex items-center gap-1 text-[11px] text-neu-accent font-medium">
            <span>Planner</span>
            <ArrowRight className="w-3 h-3" />
          </div>
        </div>
      </div>

      {/* Study & Focus Snapshot */}
      <div 
        className="card p-3.5 flex items-center justify-between cursor-pointer hover:border-neu-accent/40 transition-all"
        onClick={() => onNavigate('study')}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-400/15 text-purple-400 flex items-center justify-center">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-neu-text">
              {studyStats.minutesToday > 0 ? `${studyStats.minutesToday} mins studied today` : 'No study logged today'}
            </p>
            <p className="text-xs text-neu-muted">{studyStats.pendingTasksCount} study tasks pending</p>
          </div>
        </div>
        <ArrowRight className="w-4 h-4 text-neu-muted" />
      </div>

      {/* Attendance Summary */}
      {topAttendance.length > 0 && (
        <div className="card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-neu-muted">Attendance Health</span>
            <button 
              onClick={() => onNavigate('attendance')} 
              className="text-xs text-neu-accent font-medium hover:underline cursor-pointer"
            >
              Details
            </button>
          </div>
          <div className="space-y-2.5">
            {topAttendance.map(s => (
              <div 
                key={s.id}
                onClick={() => onOpenSubjectHub(s.courseCode)}
                className="cursor-pointer group"
              >
                <div className="flex justify-between items-center text-xs mb-1">
                  <span className="font-semibold text-neu-text group-hover:text-neu-accent transition-colors truncate max-w-[200px]">
                    {s.courseName || s.courseCode}
                  </span>
                  <span className={`font-mono font-bold ${
                    s.percentage >= (s.requiredPercentage || 75) ? 'text-neu-success' : 'text-neu-error'
                  }`}>
                    {s.percentage}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-neu-secondary overflow-hidden shadow-neu-inset">
                  <div 
                    className={`h-full rounded-full transition-all duration-500 ${
                      s.percentage >= (s.requiredPercentage || 75) ? 'bg-neu-success' : 'bg-neu-error'
                    }`}
                    style={{ width: `${s.percentage}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Marks */}
      {recentMarks.length > 0 && (
        <div className="card p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-neu-muted">Recent Marks</span>
            <button 
              onClick={() => onNavigate('marks')} 
              className="text-xs text-neu-accent font-medium hover:underline cursor-pointer"
            >
              All Marks
            </button>
          </div>
          <div className="space-y-2">
            {recentMarks.map(m => (
              <div key={m.id} className="flex justify-between items-center p-2 rounded-xl bg-neu-bg border border-neu-divider">
                <div>
                  <p className="text-xs font-semibold text-neu-text">{m.assessmentName}</p>
                  <p className="text-[10px] text-neu-muted font-mono">{m.courseCode}</p>
                </div>
                <span className="text-xs font-bold text-neu-text font-mono">
                  {m.marksObtained}/{m.totalMarks}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
