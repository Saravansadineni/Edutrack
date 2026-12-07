import React, { useState, useMemo } from 'react';
import { 
  ChevronLeft, ChevronRight, Plus, ArrowLeft, Calendar as CalendarIcon, 
  BookOpen, CheckSquare, Layers, Clock, MapPin, Trash2
} from 'lucide-react';
import { ClassItem, Assignment, ExamItem, StudyTask, CalendarEvent, TabType, CalendarEventType } from '../types';
import { EduModal } from './ui/EduModal';
import { EduInput } from './ui/EduInput';
import { EduSelect } from './ui/EduSelect';

interface AcademicCalendarViewProps {
  classes: ClassItem[];
  assignments: Assignment[];
  exams: ExamItem[];
  studyTasks: StudyTask[];
  calendarEvents: CalendarEvent[];
  onAddCalendarEvent: (event: Omit<CalendarEvent, 'id'>) => void;
  onDeleteCalendarEvent: (id: string) => void;
  onNavigate: (tab: TabType) => void;
  onBack?: () => void;
  hideHeader?: boolean;
  isAddModalOpen?: boolean;
  onAddModalClose?: () => void;
}

export const AcademicCalendarView: React.FC<AcademicCalendarViewProps> = ({
  classes,
  assignments,
  exams,
  studyTasks,
  calendarEvents,
  onAddCalendarEvent,
  onDeleteCalendarEvent,
  onBack,
  hideHeader = false,
  isAddModalOpen: externalAddModalOpen,
  onAddModalClose,
}) => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [filterType, setFilterType] = useState<string>('all');
  const [internalAddModalOpen, setInternalAddModalOpen] = useState(false);
  const isAddModalOpen = externalAddModalOpen !== undefined ? externalAddModalOpen : internalAddModalOpen;
  const setAddModalOpen = (open: boolean) => {
    setInternalAddModalOpen(open);
    if (!open && onAddModalClose) onAddModalClose();
  };

  // Add Event Form State
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<CalendarEventType>('custom');
  const [newDate, setNewDate] = useState(new Date().toISOString().split('T')[0]);
  const [newStartTime, setNewStartTime] = useState('');
  const [newEndTime, setNewEndTime] = useState('');
  const [newCourseCode, setNewCourseCode] = useState('');
  const [newDescription, setNewDescription] = useState('');

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  // Days in month
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfWeek = (new Date(year, month, 1).getDay() + 6) % 7; // Monday = 0

  const prevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const nextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const isToday = (day: number) => {
    const today = new Date();
    return today.getDate() === day && today.getMonth() === month && today.getFullYear() === year;
  };

  const isSelected = (day: number) => {
    return selectedDate.getDate() === day && selectedDate.getMonth() === month && selectedDate.getFullYear() === year;
  };

  // Helper to format YYYY-MM-DD
  const formatDateStr = (day: number) => {
    const m = (month + 1).toString().padStart(2, '0');
    const d = day.toString().padStart(2, '0');
    return `${year}-${m}-${d}`;
  };

  // Events for a specific day
  const getEventsForDay = (day: number) => {
    const dateStr = formatDateStr(day);
    const dayOfWeek = (new Date(year, month, day).getDay()); // 0=Sun

    const dayClasses = classes.filter(c => c.dayOfWeek === dayOfWeek);
    const dayAssignments = assignments.filter(a => a.dueDate && a.dueDate.startsWith(dateStr));
    const dayExams = exams.filter(e => e.examDate && e.examDate.startsWith(dateStr));
    const dayStudyTasks = studyTasks.filter(t => t.dueDate && t.dueDate.startsWith(dateStr));
    const dayCustom = calendarEvents.filter(e => e.date && e.date.startsWith(dateStr));

    return {
      classes: dayClasses,
      assignments: dayAssignments,
      exams: dayExams,
      studyTasks: dayStudyTasks,
      custom: dayCustom,
      hasClasses: dayClasses.length > 0,
      hasAssignments: dayAssignments.length > 0,
      hasExams: dayExams.length > 0,
      hasStudyTasks: dayStudyTasks.length > 0,
      hasCustom: dayCustom.length > 0,
    };
  };

  // Selected Day's aggregated items
  const selectedDayEvents = useMemo(() => {
    const day = selectedDate.getDate();
    const dateStr = `${selectedDate.getFullYear()}-${(selectedDate.getMonth() + 1).toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
    const dayOfWeek = selectedDate.getDay();

    const items: { id: string; type: string; title: string; subtitle: string; time?: string; room?: string }[] = [];

    if (filterType === 'all' || filterType === 'class') {
      classes.filter(c => c.dayOfWeek === dayOfWeek).forEach(c => {
        items.push({
          id: `cls-${c.id}`,
          type: 'class',
          title: c.title,
          subtitle: c.code || 'Class',
          time: `${c.startTime} - ${c.endTime}`,
          room: c.room
        });
      });
    }

    if (filterType === 'all' || filterType === 'assignment') {
      assignments.filter(a => a.dueDate && a.dueDate.startsWith(dateStr)).forEach(a => {
        items.push({
          id: `asg-${a.id}`,
          type: 'assignment',
          title: a.title,
          subtitle: `${a.courseCode} · ${a.priority} priority`,
          time: a.dueDate.includes('T') ? a.dueDate.split('T')[1].slice(0, 5) : undefined
        });
      });
    }

    if (filterType === 'all' || filterType === 'exam') {
      exams.filter(e => e.examDate && e.examDate.startsWith(dateStr)).forEach(e => {
        items.push({
          id: `ex-${e.id}`,
          type: 'exam',
          title: e.title,
          subtitle: `${e.courseCode} · Exam`,
          room: e.room,
          time: e.examDate.includes('T') ? e.examDate.split('T')[1].slice(0, 5) : undefined
        });
      });
    }

    if (filterType === 'all' || filterType === 'study') {
      studyTasks.filter(t => t.dueDate && t.dueDate.startsWith(dateStr)).forEach(t => {
        items.push({
          id: `st-${t.id}`,
          type: 'study',
          title: t.title,
          subtitle: `${t.courseCode} · ${t.estimatedMinutes}m · ${t.status}`
        });
      });
    }

    if (filterType === 'all' || filterType === 'custom') {
      calendarEvents.filter(e => e.date && e.date.startsWith(dateStr)).forEach(e => {
        items.push({
          id: `ce-${e.id}`,
          type: 'custom',
          title: e.title,
          subtitle: e.description || e.type,
          time: e.startTime ? `${e.startTime}${e.endTime ? ` - ${e.endTime}` : ''}` : undefined
        });
      });
    }

    return items;
  }, [selectedDate, classes, assignments, exams, studyTasks, calendarEvents, filterType]);

  const handleAddCustomEvent = () => {
    if (!newTitle.trim()) return;

    onAddCalendarEvent({
      title: newTitle.trim(),
      type: newType,
      date: newDate,
      startTime: newStartTime || undefined,
      endTime: newEndTime || undefined,
      courseCode: newCourseCode || undefined,
      description: newDescription.trim() || undefined,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });

    setAddModalOpen(false);
    setNewTitle('');
    setNewDescription('');
    setNewStartTime('');
    setNewEndTime('');
    setNewCourseCode('');
  };

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  return (
    <div className="flex flex-col gap-4 pb-12 font-sans">
      {/* Header (Hidden when embedded in unified TasksView) */}
      {!hideHeader && (
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            {onBack && (
              <button onClick={onBack} aria-label="Back" className="p-2 -ml-2 rounded-xl text-neu-muted hover:text-neu-text hover:bg-neu-surface transition-colors cursor-pointer">
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div>
              <h1 className="text-xl font-bold text-neu-text">Academic Calendar</h1>
              <p className="text-xs text-neu-muted">Classes, exams, deadlines & study schedule</p>
            </div>
          </div>
          <button
            onClick={() => {
              setNewDate(formatDateStr(selectedDate.getDate()));
              setAddModalOpen(true);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-klas text-neu-bg rounded-xl text-xs font-semibold shadow-neu-btn active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Event</span>
          </button>
        </div>
      )}

      {/* Responsive Calendar Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Left Column: Month Navigation & Calendar Grid */}
        <div className="md:col-span-7 space-y-3">
          {/* Month Navigation */}
          <div className="card p-3 flex items-center justify-between mb-0">
            <button onClick={prevMonth} className="p-1.5 rounded-lg text-neu-muted hover:text-neu-text cursor-pointer">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="text-sm font-bold text-neu-text">
              {monthNames[month]} {year}
            </span>
            <button onClick={nextMonth} className="p-1.5 rounded-lg text-neu-muted hover:text-neu-text cursor-pointer">
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          {/* Calendar Grid */}
          <div className="card p-3 mb-0">
            {/* Day Headers */}
            <div className="grid grid-cols-7 gap-1 text-center mb-2">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                <span key={i} className="text-xs font-semibold text-neu-muted py-1">
                  {d}
                </span>
              ))}
            </div>

            {/* Days */}
            <div className="grid grid-cols-7 gap-1">
              {/* Empty cells before month starts */}
              {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                <div key={`empty-${i}`} className="h-10" />
              ))}

              {/* Month Days */}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const day = i + 1;
                const ev = getEventsForDay(day);
                const today = isToday(day);
                const sel = isSelected(day);

                return (
                  <div
                    key={day}
                    onClick={() => setSelectedDate(new Date(year, month, day))}
                    className={`h-10 rounded-xl flex flex-col items-center justify-center p-0.5 relative transition-all cursor-pointer ${
                      sel
                        ? 'bg-klas-soft border border-neu-accent/50 text-neu-accent font-bold'
                        : today
                        ? 'bg-neu-secondary text-neu-text font-bold border border-neu-divider'
                        : 'text-neu-text hover:bg-neu-surface'
                    }`}
                  >
                    <span className="text-xs leading-none">{day}</span>
                    {/* Event Dots */}
                    <div className="flex gap-0.5 mt-1">
                      {ev.hasClasses && <span className="w-1 h-1 rounded-full bg-neu-accent" />}
                      {ev.hasAssignments && <span className="w-1 h-1 rounded-full bg-amber-400" />}
                      {ev.hasExams && <span className="w-1 h-1 rounded-full bg-neu-error" />}
                      {ev.hasStudyTasks && <span className="w-1 h-1 rounded-full bg-neu-success" />}
                      {ev.hasCustom && <span className="w-1 h-1 rounded-full bg-purple-400" />}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Filter Chips & Selected Day Schedule */}
        <div className="md:col-span-5 space-y-3">
          {/* Filter Chips */}
          <div className="chips">
            {[
              { label: 'All', value: 'all' },
              { label: 'Classes', value: 'class' },
              { label: 'Assignments', value: 'assignment' },
              { label: 'Exams', value: 'exam' },
              { label: 'Study Tasks', value: 'study' },
              { label: 'Events', value: 'custom' },
            ].map(f => (
              <button
                key={f.value}
                onClick={() => setFilterType(f.value)}
                className={`chip ${filterType === f.value ? 'on' : ''}`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Selected Day Schedule */}
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold uppercase tracking-wider text-neu-muted">
                {selectedDate.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })} ({selectedDayEvents.length})
              </span>
            </div>

            {selectedDayEvents.map(item => (
              <div key={item.id} className="card p-3 flex items-start justify-between mb-0">
                <div className="flex items-start gap-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                    item.type === 'class' ? 'bg-klas-soft text-neu-accent' :
                    item.type === 'assignment' ? 'bg-amber-400/15 text-amber-400' :
                    item.type === 'exam' ? 'bg-neu-error/15 text-neu-error' :
                    item.type === 'study' ? 'bg-neu-success/15 text-neu-success' :
                    'bg-purple-400/15 text-purple-400'
                  }`}>
                    {item.type === 'class' && <CalendarIcon className="w-4 h-4" />}
                    {item.type === 'assignment' && <CheckSquare className="w-4 h-4" />}
                    {item.type === 'exam' && <BookOpen className="w-4 h-4" />}
                    {item.type === 'study' && <Layers className="w-4 h-4" />}
                    {item.type === 'custom' && <Clock className="w-4 h-4" />}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-neu-text">{item.title}</p>
                    <p className="text-[11px] text-neu-muted">{item.subtitle}</p>
                    {item.room && (
                      <p className="text-[10px] text-neu-muted flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3" /> {item.room}
                      </p>
                    )}
                  </div>
                </div>
                {item.time && (
                  <span className="text-xs font-mono text-neu-accent font-medium">{item.time}</span>
                )}
              </div>
            ))}

            {selectedDayEvents.length === 0 && (
              <div className="card p-6 text-center text-neu-muted mb-0">
                <p className="text-xs">No scheduled events for this day</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add Custom Event Modal */}
      {isAddModalOpen && (
        <EduModal
          isOpen={isAddModalOpen}
          onClose={() => setAddModalOpen(false)}
          title="Add Calendar Event"
        >
          <div className="space-y-3 p-1">
            <EduInput
              label="Event Title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Workshop, Guest Lecture"
            />

            <EduSelect
              label="Event Type"
              value={newType}
              onChange={(val) => setNewType(val as CalendarEventType)}
              options={[
                { label: 'College Event', value: 'college_event' },
                { label: 'Deadline', value: 'deadline' },
                { label: 'Custom', value: 'custom' },
              ]}
            />

            <EduInput
              label="Date"
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
            />

            <div className="grid grid-cols-2 gap-3">
              <EduInput
                label="Start Time"
                type="time"
                value={newStartTime}
                onChange={(e) => setNewStartTime(e.target.value)}
              />
              <EduInput
                label="End Time"
                type="time"
                value={newEndTime}
                onChange={(e) => setNewEndTime(e.target.value)}
              />
            </div>

            <EduInput
              label="Description (Optional)"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Event notes..."
            />

            <div className="pt-2 flex gap-3">
              <button
                onClick={() => setAddModalOpen(false)}
                className="flex-1 py-2.5 bg-neu-surface border border-neu-divider rounded-xl text-xs font-medium text-neu-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleAddCustomEvent}
                disabled={!newTitle.trim()}
                className="flex-1 py-2.5 bg-klas text-neu-bg rounded-xl text-xs font-semibold disabled:opacity-40 cursor-pointer"
              >
                Save Event
              </button>
            </div>
          </div>
        </EduModal>
      )}
    </div>
  );
};
