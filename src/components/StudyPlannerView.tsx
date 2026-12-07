import React, { useState, useMemo } from 'react';
import { 
  StudyTask, ClassItem, ExamItem, Assignment, SyllabusSubject, StudySession, TabType, StudyTaskPriority, StudyTaskStatus 
} from '../types';
import { 
  CheckCircle2, Clock, Plus, ChevronDown, ChevronUp, 
  BookOpen, Sparkles, Filter, 
  Play, Check, SkipForward, ArrowLeft, Trash2
} from 'lucide-react';
import { EduModal } from './ui/EduModal';
import { EduInput } from './ui/EduInput';
import { EduSelect } from './ui/EduSelect';

interface StudyPlannerViewProps {
  studyTasks: StudyTask[];
  classes: ClassItem[];
  exams: ExamItem[];
  assignments: Assignment[];
  syllabus: SyllabusSubject[];
  studySessions: StudySession[];
  onAddStudyTask: (task: Omit<StudyTask, 'id'>) => void;
  onUpdateStudyTask: (task: StudyTask) => void;
  onDeleteStudyTask: (id: string) => void;
  onNavigate: (tab: TabType) => void;
  onBack: () => void;
}

export const StudyPlannerView: React.FC<StudyPlannerViewProps> = ({
  studyTasks,
  classes,
  exams,
  assignments,
  studySessions,
  onAddStudyTask,
  onUpdateStudyTask,
  onDeleteStudyTask,
  onNavigate,
  onBack
}) => {
  const [filter, setFilter] = useState<string>('All');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  
  // New Task State
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskCourseCode, setNewTaskCourseCode] = useState('');
  const [newTaskTopic, setNewTaskTopic] = useState('');
  const [newTaskMinutes, setNewTaskMinutes] = useState(45);
  const [newTaskPriority, setNewTaskPriority] = useState<StudyTaskPriority>('medium');
  const [newTaskDueDate, setNewTaskDueDate] = useState('');
  const [newTaskExamId, setNewTaskExamId] = useState('');
  const [newTaskNotes, setNewTaskNotes] = useState('');

  const uniqueSubjects = useMemo(() => {
    const subjects = new Set<string>();
    classes.forEach(c => subjects.add(c.code || c.title));
    exams.forEach(e => subjects.add(e.courseCode));
    assignments.forEach(a => subjects.add(a.courseCode));
    return Array.from(subjects);
  }, [classes, exams, assignments]);

  const todayDate = new Date();
  
  // Stats
  const completedToday = studyTasks.filter(t => 
    t.status === 'completed' && 
    t.dueDate && new Date(t.dueDate).toDateString() === todayDate.toDateString()
  ).length;

  const totalTimeStudiedToday = studySessions
    .filter(s => new Date(s.startTime).toDateString() === todayDate.toDateString())
    .reduce((total, s) => total + (s.durationMinutes || 0), 0);

  // Filters
  const filteredTasks = useMemo(() => {
    return studyTasks.filter(task => {
      if (filter === 'All') return true;
      if (filter === 'Today') {
        return task.dueDate && new Date(task.dueDate).toDateString() === todayDate.toDateString();
      }
      if (filter === 'This Week') {
        if (!task.dueDate) return false;
        const taskDate = new Date(task.dueDate);
        const diff = taskDate.getTime() - todayDate.getTime();
        return diff >= 0 && diff <= 7 * 24 * 60 * 60 * 1000;
      }
      return task.courseCode === filter;
    });
  }, [studyTasks, filter, todayDate]);

  const groupedTasks: Record<string, StudyTask[]> = {
    'Not Started': filteredTasks.filter(t => t.status === 'not_started'),
    'In Progress': filteredTasks.filter(t => t.status === 'in_progress'),
    'Completed': filteredTasks.filter(t => t.status === 'completed'),
    'Skipped': filteredTasks.filter(t => t.status === 'skipped'),
  };

  // Timetable Awareness
  const availableSlots = useMemo(() => {
    const todayDayOfWeek = todayDate.getDay();
    const todaysClasses = classes
      .filter(c => c.dayOfWeek === todayDayOfWeek)
      .sort((a, b) => {
        const timeA = a.startTime.split(':').map(Number);
        const timeB = b.startTime.split(':').map(Number);
        return (timeA[0] * 60 + timeA[1]) - (timeB[0] * 60 + timeB[1]);
      });

    const slots: { start: string; end: string; duration: number }[] = [];
    let lastEndTime = 8 * 60; // 8:00 AM
    
    todaysClasses.forEach(cls => {
      const clsStart = cls.startTime.split(':').map(Number);
      const clsStartMins = clsStart[0] * 60 + clsStart[1];
      
      if (clsStartMins - lastEndTime >= 30) {
        slots.push({
          start: `${Math.floor(lastEndTime / 60).toString().padStart(2, '0')}:${(lastEndTime % 60).toString().padStart(2, '0')}`,
          end: cls.startTime,
          duration: clsStartMins - lastEndTime
        });
      }
      const clsEnd = cls.endTime.split(':').map(Number);
      lastEndTime = Math.max(lastEndTime, clsEnd[0] * 60 + clsEnd[1]);
    });

    // Gap after last class until 6 PM
    if (18 * 60 - lastEndTime >= 30) {
      slots.push({
        start: `${Math.floor(lastEndTime / 60).toString().padStart(2, '0')}:${(lastEndTime % 60).toString().padStart(2, '0')}`,
        end: '18:00',
        duration: 18 * 60 - lastEndTime
      });
    }

    return slots;
  }, [classes, todayDate]);

  // AI Suggestions
  const suggestedTasks = useMemo(() => {
    const suggestions: Omit<StudyTask, 'id'>[] = [];
    const in14Days = new Date();
    in14Days.setDate(in14Days.getDate() + 14);

    exams.forEach(exam => {
      const examDate = new Date(exam.examDate);
      if (examDate >= todayDate && examDate <= in14Days) {
        suggestions.push({
          title: `Prepare for ${exam.title || exam.courseCode} Exam`,
          courseCode: exam.courseCode,
          courseName: exam.courseCode,
          relatedExamId: exam.id,
          priority: 'high',
          status: 'not_started',
          estimatedMinutes: 60,
          notes: `Suggested preparation for exam on ${examDate.toLocaleDateString()}`,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      }
    });

    assignments.forEach(assignment => {
      const dueDate = new Date(assignment.dueDate);
      if (!assignment.completed && dueDate >= todayDate && dueDate <= in14Days) {
        suggestions.push({
          title: `Work on ${assignment.title || 'Assignment'}`,
          courseCode: assignment.courseCode,
          courseName: assignment.courseCode,
          relatedAssignmentId: assignment.id,
          priority: 'medium',
          status: 'not_started',
          estimatedMinutes: 45,
          notes: `Pending assignment due ${dueDate.toLocaleDateString()}`,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
      }
    });

    return suggestions;
  }, [exams, assignments, todayDate]);

  const handleSaveTask = () => {
    if (!newTaskTitle.trim()) return;
    
    const matchedClass = classes.find(c => (c.code || c.title) === newTaskCourseCode);
    const courseName = matchedClass ? matchedClass.title : newTaskCourseCode;

    onAddStudyTask({
      title: newTaskTitle.trim(),
      courseCode: newTaskCourseCode,
      courseName,
      topic: newTaskTopic.trim() || undefined,
      estimatedMinutes: newTaskMinutes,
      priority: newTaskPriority,
      status: 'not_started',
      dueDate: newTaskDueDate || undefined,
      relatedExamId: newTaskExamId || undefined,
      notes: newTaskNotes.trim() || undefined,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    
    setIsAddModalOpen(false);
    setNewTaskTitle('');
    setNewTaskCourseCode('');
    setNewTaskTopic('');
    setNewTaskMinutes(45);
    setNewTaskPriority('medium');
    setNewTaskDueDate('');
    setNewTaskExamId('');
    setNewTaskNotes('');
  };

  const getPriorityBadge = (priority: StudyTaskPriority) => {
    switch (priority) {
      case 'high': return <span className="pill bad text-xs">High</span>;
      case 'medium': return <span className="pill warn text-xs">Medium</span>;
      case 'low': return <span className="pill ok text-xs">Low</span>;
    }
  };

  const formatMinsToHours = (mins: number) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h > 0 ? `${h}h ${m > 0 ? `${m}m` : ''}` : `${m}m`;
  };

  const pendingHighPriority = studyTasks.filter(t => t.priority === 'high' && t.status !== 'completed');
  const highestPriorityTask = pendingHighPriority.length > 0 ? pendingHighPriority[0] : studyTasks.filter(t => t.status !== 'completed')[0];

  return (
    <div className="flex flex-col gap-4 pb-12 font-sans">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-2 -ml-2 rounded-xl text-neu-muted hover:text-neu-text hover:bg-neu-surface transition-colors cursor-pointer">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-neu-text">Study Planner</h1>
            <p className="text-xs text-neu-muted">Plan and track your study sessions</p>
          </div>
        </div>
        <button
          onClick={() => setIsAddModalOpen(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-klas text-neu-bg rounded-xl text-xs font-semibold shadow-neu-btn active:scale-95 transition-all cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Task</span>
        </button>
      </div>

      {/* Stats Bar */}
      <div className="grid grid-cols-3 gap-2">
        <div className="card p-3 text-center">
          <p className="text-lg font-bold text-neu-text">{studyTasks.length}</p>
          <p className="text-xs text-neu-muted">Total Tasks</p>
        </div>
        <div className="card p-3 text-center">
          <p className="text-lg font-bold text-neu-success">{completedToday}</p>
          <p className="text-xs text-neu-muted">Done Today</p>
        </div>
        <div className="card p-3 text-center">
          <p className="text-lg font-bold text-neu-accent">{formatMinsToHours(totalTimeStudiedToday)}</p>
          <p className="text-xs text-neu-muted">Time Studied</p>
        </div>
      </div>

      {/* Timetable Awareness & Suggestions Grid */}
      {(availableSlots.length > 0 || suggestedTasks.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Timetable Awareness Card */}
          {availableSlots.length > 0 && (
            <div className="card p-4 border border-klas/30 bg-gradient-to-br from-neu-surface to-neu-surface mb-0">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles className="w-4 h-4 text-neu-accent" />
                <span className="text-xs font-semibold uppercase tracking-wider text-neu-accent">Timetable Free Slots Today</span>
              </div>
              <div className="space-y-2">
                {availableSlots.map((slot, i) => (
                  <div key={i} className="flex items-center justify-between p-2.5 rounded-xl bg-neu-bg border border-neu-divider">
                    <div>
                      <span className="text-xs font-mono text-neu-muted">{slot.start} – {slot.end}</span>
                      <p className="text-xs font-semibold text-neu-text">{slot.duration} min available</p>
                    </div>
                    {highestPriorityTask && i === 0 && (
                      <span className="pill ok text-xs truncate max-w-[140px]">
                        Suggest: {highestPriorityTask.title}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AI Suggested Tasks */}
          {suggestedTasks.length > 0 && (
            <div className="card p-4 mb-0">
              <div className="flex items-center gap-2 mb-3">
                <Sparkles className="w-4 h-4 text-neu-accent" />
                <span className="text-xs font-semibold uppercase tracking-wider text-neu-muted">Suggested Tasks ({suggestedTasks.length})</span>
              </div>
              <div className="space-y-2">
                {suggestedTasks.map((sug, i) => (
                  <div key={i} className="flex items-center justify-between p-3 rounded-xl bg-neu-bg border border-neu-divider">
                    <div className="min-w-0 flex-1 mr-2">
                      <p className="text-xs font-semibold text-neu-text truncate">{sug.title}</p>
                      <p className="text-[11px] text-neu-muted">{sug.courseCode} · {sug.estimatedMinutes}m</p>
                    </div>
                    <button
                      onClick={() => onAddStudyTask(sug)}
                      className="px-2.5 py-1 bg-klas-soft text-neu-accent rounded-lg text-xs font-semibold shrink-0 active:scale-95 cursor-pointer"
                    >
                      + Add
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Filter Chips */}
      <div className="chips">
        {['All', 'Today', 'This Week', ...uniqueSubjects].map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`chip ${filter === f ? 'on' : ''}`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Task Groups */}
      <div className="space-y-4">
        {Object.entries(groupedTasks).map(([groupName, tasks]) => {
          if (tasks.length === 0) return null;
          return (
            <div key={groupName} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-neu-muted">
                  {groupName} ({tasks.length})
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {tasks.map(task => {
                  const isExpanded = expandedTaskId === task.id;
                  return (
                    <div key={task.id} className="card p-0 overflow-hidden mb-0">
                    <div 
                      className="p-3.5 flex items-start gap-3 cursor-pointer"
                      onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                    >
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateStudyTask({
                            ...task,
                            status: task.status === 'completed' ? 'not_started' : 'completed',
                            updatedAt: Date.now()
                          });
                        }}
                        className={`check mt-0.5 ${task.status === 'completed' ? 'on' : ''}`}
                      >
                        {task.status === 'completed' && <Check className="w-3.5 h-3.5 text-white" />}
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className={`text-sm font-semibold truncate ${task.status === 'completed' ? 'line-through text-neu-muted' : 'text-neu-text'}`}>
                            {task.title}
                          </p>
                          {getPriorityBadge(task.priority)}
                        </div>
                        <div className="flex items-center gap-2 mt-1 text-xs text-neu-muted">
                          {task.courseCode && <span className="font-mono text-neu-accent">{task.courseCode}</span>}
                          {task.topic && <span>· {task.topic}</span>}
                          <span>· {task.estimatedMinutes}m</span>
                          {task.dueDate && <span>· Due {new Date(task.dueDate).toLocaleDateString()}</span>}
                        </div>
                      </div>
                      {isExpanded ? <ChevronUp className="w-4 h-4 text-neu-muted" /> : <ChevronDown className="w-4 h-4 text-neu-muted" />}
                    </div>

                    {isExpanded && (
                      <div className="p-3.5 bg-neu-secondary/50 border-t border-neu-divider space-y-3">
                        {task.notes && (
                          <div className="flex items-start gap-2 text-xs text-neu-muted">
                            <BookOpen className="w-4 h-4 text-neu-accent shrink-0 mt-0.5" />
                            <p>{task.notes}</p>
                          </div>
                        )}
                        <div className="flex gap-2">
                          {task.status !== 'in_progress' && (
                            <button
                              onClick={() => onUpdateStudyTask({ ...task, status: 'in_progress', updatedAt: Date.now() })}
                              className="flex-1 py-1.5 flex items-center justify-center gap-1.5 bg-klas-soft text-neu-accent rounded-xl text-xs font-medium cursor-pointer"
                            >
                              <Play className="w-3.5 h-3.5" /> Start
                            </button>
                          )}
                          {task.status !== 'completed' && (
                            <button
                              onClick={() => onUpdateStudyTask({ ...task, status: 'completed', updatedAt: Date.now() })}
                              className="flex-1 py-1.5 flex items-center justify-center gap-1.5 bg-neu-success/15 text-neu-success rounded-xl text-xs font-medium cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> Complete
                            </button>
                          )}
                          {task.status !== 'skipped' && (
                            <button
                              onClick={() => onUpdateStudyTask({ ...task, status: 'skipped', updatedAt: Date.now() })}
                              className="flex-1 py-1.5 flex items-center justify-center gap-1.5 bg-neu-surface text-neu-muted rounded-xl text-xs font-medium cursor-pointer"
                            >
                              <SkipForward className="w-3.5 h-3.5" /> Skip
                            </button>
                          )}
                          <button
                            onClick={() => onDeleteStudyTask(task.id)}
                            className="p-1.5 rounded-xl bg-neu-error/15 text-neu-error cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              </div>
            </div>
          );
        })}

        {filteredTasks.length === 0 && (
          <div className="card p-8 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-neu-muted mx-auto opacity-30" />
            <p className="text-sm text-neu-muted">No study tasks found</p>
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="px-4 py-2 bg-klas text-neu-bg rounded-xl text-xs font-semibold cursor-pointer"
            >
              + Create Task
            </button>
          </div>
        )}
      </div>

      {/* Add Task Modal */}
      {isAddModalOpen && (
        <EduModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          title="Add Study Task"
        >
          <div className="space-y-4 p-1">
            <EduInput
              label="Task Title"
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              placeholder="e.g. Read Module 2 K-Maps"
            />
            
            <div className="grid grid-cols-2 gap-3">
              <EduSelect
                label="Subject"
                value={newTaskCourseCode}
                onChange={(val) => setNewTaskCourseCode(val)}
                options={uniqueSubjects.map(s => ({ label: s, value: s }))}
                placeholder="Select Subject"
              />
              
              <EduSelect
                label="Priority"
                value={newTaskPriority}
                onChange={(val) => setNewTaskPriority(val as StudyTaskPriority)}
                options={[
                  { label: 'High', value: 'high' },
                  { label: 'Medium', value: 'medium' },
                  { label: 'Low', value: 'low' }
                ]}
              />
            </div>

            <EduInput
              label="Topic (Optional)"
              value={newTaskTopic}
              onChange={(e) => setNewTaskTopic(e.target.value)}
              placeholder="e.g. Boolean Minimization"
            />

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-neu-muted">
                Estimated: {formatMinsToHours(newTaskMinutes)}
              </label>
              <input 
                type="range" 
                min="15" 
                max="240" 
                step="15"
                value={newTaskMinutes}
                onChange={(e) => setNewTaskMinutes(parseInt(e.target.value))}
                className="w-full accent-neu-accent"
              />
            </div>

            <EduInput
              label="Due Date"
              type="date"
              value={newTaskDueDate}
              onChange={(e) => setNewTaskDueDate(e.target.value)}
            />

            {exams.length > 0 && (
              <EduSelect
                label="Related Exam (Optional)"
                value={newTaskExamId}
                onChange={(val) => setNewTaskExamId(val)}
                options={exams.map(e => ({ label: `${e.courseCode} - ${e.title}`, value: e.id }))}
                placeholder="None"
              />
            )}

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-neu-muted">Notes (Optional)</label>
              <textarea 
                className="w-full bg-neu-secondary border border-neu-divider rounded-xl px-3.5 py-2.5 text-xs text-neu-text focus:outline-none focus:border-neu-accent min-h-[60px]"
                value={newTaskNotes}
                onChange={(e) => setNewTaskNotes(e.target.value)}
                placeholder="Key concepts to focus on..."
              />
            </div>

            <div className="pt-2 flex gap-3">
              <button 
                onClick={() => setIsAddModalOpen(false)}
                className="flex-1 py-2.5 bg-neu-surface border border-neu-divider rounded-xl text-xs font-medium text-neu-muted cursor-pointer"
              >
                Cancel
              </button>
              <button 
                onClick={handleSaveTask}
                disabled={!newTaskTitle.trim()}
                className="flex-1 py-2.5 bg-klas text-neu-bg rounded-xl text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Save Task
              </button>
            </div>
          </div>
        </EduModal>
      )}
    </div>
  );
};
