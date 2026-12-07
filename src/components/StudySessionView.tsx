import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Play, Pause, Square, ChevronLeft, Clock, Calendar, BarChart2, CheckCircle, BookOpen } from 'lucide-react';
import { StudySession, StudyTask, ClassItem, TabType } from '../types';

interface StudySessionViewProps {
  studySessions: StudySession[];
  studyTasks: StudyTask[];
  classes: ClassItem[];
  onAddStudySession: (session: Omit<StudySession, 'id'>) => void;
  onUpdateStudyTask: (task: StudyTask) => void;
  onNavigate: (tab: TabType) => void;
  onBack: () => void;
}

export const StudySessionView: React.FC<StudySessionViewProps> = ({
  studySessions,
  studyTasks,
  classes,
  onAddStudySession,
  onUpdateStudyTask,
  onBack,
}) => {
  // Timer State
  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  
  // Input State
  const [selectedCourseCode, setSelectedCourseCode] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState('');
  
  // Session tracking
  const [sessionStartTime, setSessionStartTime] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Stop Timer / Cleanup
  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const startTimer = () => {
    if (!selectedCourseCode) {
      alert("Please select a subject to start the session.");
      return;
    }
    setIsRunning(true);
    setIsPaused(false);
    if (!sessionStartTime || elapsedSeconds === 0) {
      setSessionStartTime(new Date().toISOString());
      setElapsedSeconds(0);
    }
    
    intervalRef.current = setInterval(() => {
      setElapsedSeconds(prev => prev + 1);
    }, 1000);
  };

  const pauseTimer = () => {
    setIsPaused(true);
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  const resumeTimer = () => {
    setIsPaused(false);
    intervalRef.current = setInterval(() => {
      setElapsedSeconds(prev => prev + 1);
    }, 1000);
  };

  const stopTimer = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    
    if (sessionStartTime && elapsedSeconds > 0) {
      const durationMinutes = Math.round(elapsedSeconds / 60);
      const endTime = new Date().toISOString();
      
      const matchedClass = classes.find(c => (c.code || c.title) === selectedCourseCode);
      const courseName = matchedClass ? matchedClass.title : selectedCourseCode;

      onAddStudySession({
        courseCode: selectedCourseCode,
        courseName,
        topic: selectedTopic || 'General Study',
        startTime: sessionStartTime,
        endTime: endTime,
        durationMinutes,
        createdAt: Date.now(),
      });

      if (selectedTaskId) {
        const task = studyTasks.find(t => t.id === selectedTaskId);
        if (task) {
          const markCompleted = window.confirm('Mark linked task as completed?');
          onUpdateStudyTask({
            ...task,
            status: markCompleted ? 'completed' : 'in_progress',
          });
        }
      }
    }

    // Reset state
    setIsRunning(false);
    setIsPaused(false);
    setElapsedSeconds(0);
    setSessionStartTime(null);
    setSelectedTopic('');
    setSelectedTaskId('');
    // keep selectedCourseCode for convenience
  };

  // Data processing
  const uniqueCourses = useMemo(() => {
    const codes = new Set(classes.map(c => c.code || c.title));
    return Array.from(codes);
  }, [classes]);

  const activeTasks = useMemo(() => {
    return studyTasks.filter(t => t.status !== 'completed');
  }, [studyTasks]);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const todaySessions = useMemo(() => {
    return studySessions.filter(s => new Date(s.startTime) >= today).sort((a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime());
  }, [studySessions, today]);

  const todayTotalMinutes = todaySessions.reduce((acc, curr) => acc + curr.durationMinutes, 0);

  // Group by date for history
  const sessionHistory = useMemo(() => {
    const history: Record<string, StudySession[]> = {};
    studySessions.forEach(session => {
      const dateKey = new Date(session.startTime).toLocaleDateString();
      if (!history[dateKey]) history[dateKey] = [];
      history[dateKey].push(session);
    });
    
    return Object.entries(history).sort((a, b) => new Date(b[0]).getTime() - new Date(a[0]).getTime());
  }, [studySessions]);

  // Weekly stats
  const weeklyStats = useMemo(() => {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const stats = [0, 0, 0, 0, 0, 0, 0];
    
    const startOfWeek = new Date(today);
    const day = startOfWeek.getDay();
    const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1); 
    startOfWeek.setDate(diff);

    studySessions.forEach(session => {
      const sessionDate = new Date(session.startTime);
      if (sessionDate >= startOfWeek) {
        let d = sessionDate.getDay();
        d = d === 0 ? 6 : d - 1; // Mon = 0, Sun = 6
        stats[d] += session.durationMinutes;
      }
    });

    return { days, stats, max: Math.max(...stats, 1) }; // prevent div by zero
  }, [studySessions, today]);

  // Subject breakdown
  const subjectStats = useMemo(() => {
    const stats: Record<string, number> = {};
    studySessions.forEach(s => {
      stats[s.courseCode] = (stats[s.courseCode] || 0) + s.durationMinutes;
    });
    const total = Object.values(stats).reduce((a, b) => a + b, 0);
    return { stats, total: Math.max(total, 1) };
  }, [studySessions]);

  // Circular timer visual calculation
  const circleRadius = 90;
  const circleCircumference = 2 * Math.PI * circleRadius;
  // Let's assume a "full" pomodoro is 25 mins for visual progress, or it just spins
  // Actually, standard is to just have an infinite spinning glow, or fill up a 60 min dial
  const maxSecondsForDial = 60 * 60; // 1 hour full dial
  const strokeDashoffset = circleCircumference - ((elapsedSeconds % maxSecondsForDial) / maxSecondsForDial) * circleCircumference;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button onClick={onBack} className="p-2 rounded-xl bg-neu-surface shadow-neu-btn active:shadow-neu-inset transition-all text-neu-text shrink-0 cursor-pointer">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-xl font-bold text-neu-text">Study Timer</h1>
          <p className="text-xs text-neu-muted">Focus sessions and time tracker</p>
        </div>
      </div>

      <div className="space-y-6">
        
        {/* Timer Card */}
        <div className="bg-neu-surface rounded-neu shadow-neu-raised p-6 flex flex-col items-center relative overflow-hidden">
          {/* Background Glow when running */}
          {isRunning && !isPaused && (
            <div className="absolute inset-0 bg-klas-soft animate-pulse rounded-neu pointer-events-none transition-all duration-250"></div>
          )}

          <div className="w-full max-w-sm space-y-4 mb-8 z-10">
            <div>
              <label className="block text-sm text-neu-muted mb-1">Subject</label>
              <select
                value={selectedCourseCode}
                onChange={(e) => setSelectedCourseCode(e.target.value)}
                disabled={isRunning}
                className="w-full bg-neu-secondary text-neu-text border border-neu-divider rounded-2xl p-3 focus:outline-none focus:border-neu-accent transition-all duration-250 disabled:opacity-50"
              >
                <option value="">Select Subject</option>
                {uniqueCourses.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            
            <div>
              <label className="block text-sm text-neu-muted mb-1">Topic (Optional)</label>
              <input
                type="text"
                value={selectedTopic}
                onChange={(e) => setSelectedTopic(e.target.value)}
                disabled={isRunning}
                placeholder="What are you studying?"
                className="w-full bg-neu-secondary text-neu-text border border-neu-divider rounded-2xl p-3 focus:outline-none focus:border-neu-accent transition-all duration-250 disabled:opacity-50"
              />
            </div>

            <div>
              <label className="block text-sm text-neu-muted mb-1">Link Task (Optional)</label>
              <select
                value={selectedTaskId}
                onChange={(e) => setSelectedTaskId(e.target.value)}
                disabled={isRunning}
                className="w-full bg-neu-secondary text-neu-text border border-neu-divider rounded-2xl p-3 focus:outline-none focus:border-neu-accent transition-all duration-250 disabled:opacity-50"
              >
                <option value="">No task linked</option>
                {activeTasks.map(t => (
                  <option key={t.id} value={t.id}>{t.title} ({t.courseCode})</option>
                ))}
              </select>
            </div>
          </div>

          {/* Circular Timer Display */}
          <div className="relative w-56 h-56 flex items-center justify-center mb-8 z-10">
            <svg className="w-full h-full transform -rotate-90 absolute top-0 left-0">
              <circle
                cx="112"
                cy="112"
                r={circleRadius}
                fill="none"
                stroke="currentColor"
                className="text-neu-secondary"
                strokeWidth="12"
              />
              <circle
                cx="112"
                cy="112"
                r={circleRadius}
                fill="none"
                stroke="currentColor"
                className="text-neu-accent transition-all duration-1000 ease-linear"
                strokeWidth="12"
                strokeDasharray={circleCircumference}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
              />
            </svg>
            <div className="text-5xl font-bold tracking-wider z-10 font-mono text-neu-text">
              {formatTime(elapsedSeconds)}
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center space-x-6 z-10">
            {!isRunning ? (
              <button
                onClick={startTimer}
                className="bg-neu-accent text-neu-bg rounded-full p-5 shadow-neu-btn hover:scale-105 transition-all duration-250"
              >
                <Play className="w-8 h-8 ml-1" />
              </button>
            ) : (
              <>
                {isPaused ? (
                  <button
                    onClick={resumeTimer}
                    className="bg-neu-accent text-neu-bg rounded-full p-4 shadow-neu-btn hover:scale-105 transition-all duration-250"
                  >
                    <Play className="w-7 h-7 ml-1" />
                  </button>
                ) : (
                  <button
                    onClick={pauseTimer}
                    className="bg-neu-surface border-2 border-neu-accent text-neu-accent rounded-full p-4 shadow-neu-btn hover:scale-105 transition-all duration-250"
                  >
                    <Pause className="w-7 h-7" />
                  </button>
                )}
                
                <button
                  onClick={stopTimer}
                  className="bg-neu-surface border-2 border-neu-error text-neu-error rounded-full p-4 shadow-neu-btn hover:scale-105 transition-all duration-250"
                >
                  <Square className="w-7 h-7" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Dashboard Sections */}
        {studySessions.length === 0 ? (
          <div className="text-center p-8 bg-neu-surface rounded-neu shadow-neu-raised flex flex-col items-center justify-center">
            <Clock className="w-12 h-12 text-neu-muted mb-4 opacity-50" />
            <p className="text-neu-muted font-medium">No study sessions yet.</p>
            <p className="text-sm text-neu-muted mt-1">Start your first session!</p>
          </div>
        ) : (
          <div className="space-y-6">
            
            {/* Top Row: Today's Summary & Weekly Stats */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              {/* Today's Summary */}
              <div className="bg-neu-surface rounded-neu shadow-neu-raised p-6">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-lg font-bold flex items-center">
                    <CheckCircle className="w-5 h-5 mr-2 text-neu-success" />
                    Today
                  </h2>
                  <span className="bg-klas-soft text-neu-accent px-3 py-1 rounded-full text-sm font-semibold">
                    {Math.floor(todayTotalMinutes / 60)}h {todayTotalMinutes % 60}m
                  </span>
                </div>
                
                {todaySessions.length > 0 ? (
                  <div className="space-y-3">
                    {todaySessions.map((session, i) => (
                      <div key={i} className="flex items-center justify-between p-3 bg-neu-secondary rounded-2xl">
                        <div>
                          <div className="font-semibold text-sm">{session.courseCode}</div>
                          <div className="text-xs text-neu-muted truncate max-w-[150px]">{session.topic}</div>
                        </div>
                        <div className="text-sm font-mono bg-neu-surface px-2 py-1 rounded-md">
                          {session.durationMinutes}m
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-neu-muted italic">No sessions logged today.</p>
                )}
              </div>

              {/* Weekly Stats */}
              <div className="bg-neu-surface rounded-neu shadow-neu-raised p-6">
                <h2 className="text-lg font-bold mb-6 flex items-center">
                  <BarChart2 className="w-5 h-5 mr-2 text-neu-accent" />
                  This Week
                </h2>
                <div className="flex items-end justify-between h-32 mt-4 space-x-2">
                  {weeklyStats.days.map((day, idx) => {
                    const val = weeklyStats.stats[idx];
                    const heightPct = (val / weeklyStats.max) * 100;
                    return (
                      <div key={day} className="flex flex-col items-center flex-1">
                        <div className="w-full bg-neu-secondary rounded-t-md flex-1 relative flex items-end overflow-hidden">
                          <div 
                            className="w-full bg-neu-accent transition-all duration-500 rounded-t-md opacity-80" 
                            style={{ height: `${heightPct}%` }}
                          ></div>
                        </div>
                        <span className="text-[10px] text-neu-muted mt-2">{day}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Bottom Row: Subject Breakdown & History */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              {/* Subject Breakdown */}
              <div className="bg-neu-surface rounded-neu shadow-neu-raised p-6">
                <h2 className="text-lg font-bold mb-4 flex items-center">
                  <BookOpen className="w-5 h-5 mr-2 text-neu-accent" />
                  Subject Breakdown
                </h2>
                <div className="space-y-3">
                  {Object.entries(subjectStats.stats)
                    .sort((a, b) => b[1] - a[1])
                    .map(([course, minutes]) => {
                      const widthPct = (minutes / subjectStats.total) * 100;
                      return (
                        <div key={course}>
                          <div className="flex justify-between text-sm mb-1">
                            <span className="font-semibold">{course}</span>
                            <span className="text-neu-muted">{Math.round((minutes / 60) * 10) / 10}h</span>
                          </div>
                          <div className="w-full h-2 bg-neu-secondary rounded-full overflow-hidden">
                            <div 
                              className="h-full bg-neu-accent transition-all duration-500" 
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </div>
                      );
                  })}
                </div>
              </div>

              {/* History List */}
              <div className="bg-neu-surface rounded-neu shadow-neu-raised p-6">
              <h2 className="text-lg font-bold mb-4 flex items-center">
                <Calendar className="w-5 h-5 mr-2 text-neu-muted" />
                History
              </h2>
              <div className="space-y-6">
                {sessionHistory.map(([date, sessions]) => (
                  <div key={date}>
                    <h3 className="text-xs font-semibold text-neu-muted uppercase mb-2">{date}</h3>
                    <div className="space-y-2">
                      {sessions.map((session, i) => {
                        const start = new Date(session.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                        const end = new Date(session.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                        return (
                          <div key={i} className="flex items-center justify-between p-3 border border-neu-divider rounded-2xl">
                            <div>
                              <div className="font-medium text-sm text-neu-text">{session.courseCode}</div>
                              <div className="text-xs text-neu-muted mt-0.5">{session.topic}</div>
                              <div className="text-[10px] text-neu-muted mt-1">{start} - {end}</div>
                            </div>
                            <div className="text-sm font-semibold text-neu-accent bg-klas-soft px-3 py-1 rounded-full">
                              {session.durationMinutes}m
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
