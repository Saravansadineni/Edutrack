/**
 * EduTrack AI Action Dispatcher
 * Directly mutates and updates the app's state (Timetable, Tasks/Daily Goals, Calendar)
 * when Google Gemini returns a function call.
 */

export interface ActionConfirmationCard {
  status: 'executed' | 'failed';
  actionName: string;
  summary: string;
  targetTab: 'tasks' | 'schedule' | 'calendar' | 'goals';
  buttonText: string;
  details?: Record<string, any>;
}

export interface ActionDispatcherResult {
  success: boolean;
  actionCard: ActionConfirmationCard;
  replyText: string;
}

export interface ActionCallbacks {
  onAddTask?: (task: any) => void;
  onAddClass?: (slot: any) => void;
  onUpdateClass?: (slot: any) => void;
  onToggleTask?: (taskId: string, completed: boolean) => void;
  onAddGoal?: (goal: any) => void;
  onNavigate?: (tab: string) => void;
}

/**
 * Normalizes day of week to 0-6 (0=Sun, 1=Mon, ..., 6=Sat)
 */
export function parseDayOfWeek(dayInput?: string | number): number {
  const now = new Date();
  const currentDay = now.getDay();

  if (typeof dayInput === 'number') {
    return Math.max(0, Math.min(6, dayInput));
  }

  if (!dayInput || typeof dayInput !== 'string') {
    return currentDay;
  }

  const clean = dayInput.trim().toLowerCase();

  if (clean === 'today' || clean === 'tonight') {
    return currentDay;
  }
  if (clean === 'tomorrow') {
    return (currentDay + 1) % 7;
  }
  if (clean.startsWith('sun')) return 0;
  if (clean.startsWith('mon')) return 1;
  if (clean.startsWith('tue')) return 2;
  if (clean.startsWith('wed')) return 3;
  if (clean.startsWith('thu')) return 4;
  if (clean.startsWith('fri')) return 5;
  if (clean.startsWith('sat')) return 6;

  const num = parseInt(clean, 10);
  if (!isNaN(num) && num >= 0 && num <= 6) return num;

  return currentDay;
}

/**
 * Normalizes time string to "HH:mm" (24-hour format)
 */
export function normalizeTimeString(timeInput?: string): string {
  if (!timeInput || typeof timeInput !== 'string') return '09:00';
  const clean = timeInput.trim();

  // Already 24h format "14:00"
  if (/^\d{1,2}:\d{2}$/.test(clean)) {
    const [h, m] = clean.split(':');
    return `${h.padStart(2, '0')}:${m}`;
  }

  // 12-hour format e.g. "2 PM", "2:00 PM", "12:30 pm"
  const match = clean.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (match) {
    let hours = parseInt(match[1], 10);
    const minutes = match[2] || '00';
    const meridian = match[3]?.toLowerCase();

    if (meridian === 'pm' && hours < 12) hours += 12;
    if (meridian === 'am' && hours === 12) hours = 0;

    return `${String(hours).padStart(2, '0')}:${minutes}`;
  }

  return clean;
}

/**
 * Calculates ISO due date from natural language strings like "Friday 5 PM" or "Tonight 8 PM"
 */
export function parseDueTextToISO(dueText?: string): string {
  const now = new Date();
  if (!dueText || typeof dueText !== 'string') {
    return new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  }

  const clean = dueText.toLowerCase();
  const target = new Date(now);

  if (clean.includes('tomorrow')) {
    target.setDate(target.getDate() + 1);
  } else if (clean.includes('friday') || clean.includes('fri')) {
    const diff = (5 - now.getDay() + 7) % 7 || 7;
    target.setDate(target.getDate() + diff);
  } else if (clean.includes('monday') || clean.includes('mon')) {
    const diff = (1 - now.getDay() + 7) % 7 || 7;
    target.setDate(target.getDate() + diff);
  } else if (clean.includes('tuesday') || clean.includes('tue')) {
    const diff = (2 - now.getDay() + 7) % 7 || 7;
    target.setDate(target.getDate() + diff);
  } else if (clean.includes('wednesday') || clean.includes('wed')) {
    const diff = (3 - now.getDay() + 7) % 7 || 7;
    target.setDate(target.getDate() + diff);
  } else if (clean.includes('thursday') || clean.includes('thu')) {
    const diff = (4 - now.getDay() + 7) % 7 || 7;
    target.setDate(target.getDate() + diff);
  } else if (clean.includes('saturday') || clean.includes('sat')) {
    const diff = (6 - now.getDay() + 7) % 7 || 7;
    target.setDate(target.getDate() + diff);
  } else if (clean.includes('sunday') || clean.includes('sun')) {
    const diff = (7 - now.getDay()) % 7 || 7;
    target.setDate(target.getDate() + diff);
  }

  // Parse hour if mentioned
  const timeMatch = dueText.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
  if (timeMatch) {
    let hours = parseInt(timeMatch[1], 10);
    const mins = parseInt(timeMatch[2] || '0', 10);
    const meridian = timeMatch[3].toLowerCase();
    if (meridian === 'pm' && hours < 12) hours += 12;
    if (meridian === 'am' && hours === 12) hours = 0;
    target.setHours(hours, mins, 0, 0);
  } else {
    target.setHours(17, 0, 0, 0); // Default to 5 PM
  }

  return target.toISOString();
}

/**
 * Main AI Action Dispatcher: Intercepts Gemini function calls, mutates localStorage,
 * updates React state via callbacks, and returns a rich In-Chat Action Confirmation Card.
 */
export function dispatchAIAction(
  functionCall: { name: string; args: Record<string, any> },
  callbacks?: ActionCallbacks
): ActionDispatcherResult {
  const { name, args = {} } = functionCall;

  // ═════════════════════════════════════════════════════════════════
  // 1. TOOL: createTask
  // ═════════════════════════════════════════════════════════════════
  if (name === 'createTask') {
    const title = args.title || 'New Academic Task';
    const course = (args.course || '').toUpperCase();
    const category = args.category || 'assignment';
    const duration = args.duration || '45m';
    const dueText = args.dueText || '';
    const isDailyGoal = Boolean(args.isDailyGoal || /tonight|today|daily/i.test(dueText));

    const isoDueDate = parseDueTextToISO(dueText);
    const taskId = 't-' + Date.now();

    // Active Task / Assignment structure
    const newTask = {
      id: taskId,
      title,
      courseCode: course,
      course,
      category,
      duration,
      dueText,
      dueDate: isoDueDate,
      priority: 'high',
      completed: false,
      notes: `Created via EduTrack AI (${duration || '45m'}${dueText ? ` · ${dueText}` : ''})`,
    };

    // 1. Update tasks / assignments in localStorage
    try {
      const savedTasks = localStorage.getItem('klas_assignments');
      const taskList = savedTasks ? JSON.parse(savedTasks) : [];
      const updatedTaskList = [newTask, ...taskList];
      localStorage.setItem('klas_assignments', JSON.stringify(updatedTaskList));
    } catch (e) {
      console.warn('[AI Action] Failed to update klas_assignments in localStorage:', e);
    }

    // 2. Also save to study tasks
    try {
      const savedStudy = localStorage.getItem('klas_study_tasks');
      const studyList = savedStudy ? JSON.parse(savedStudy) : [];
      const newStudyItem = {
        id: taskId,
        title,
        courseCode: course,
        courseName: course || 'Academic',
        estimatedMinutes: parseInt(duration, 10) || 45,
        dueDate: isoDueDate,
        priority: 'high',
        status: 'not_started',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      localStorage.setItem('klas_study_tasks', JSON.stringify([newStudyItem, ...studyList]));
    } catch (_) {}

    // 3. If daily goal or tonight study block, pin to Daily Goals
    if (isDailyGoal) {
      try {
        const savedGoals = localStorage.getItem('edutrack_goals');
        const goalsList = savedGoals ? JSON.parse(savedGoals) : [];
        const newGoal = {
          id: 'goal-' + Date.now(),
          title,
          category: 'study',
          target_count: 1,
          is_active: true,
          created_at: new Date().toISOString(),
          is_custom: true,
        };
        localStorage.setItem('edutrack_goals', JSON.stringify([newGoal, ...goalsList]));
        callbacks?.onAddGoal?.(newGoal);
      } catch (_) {}
    }

    // React state callback
    callbacks?.onAddTask?.(newTask);

    // Notify other components
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('edutrack:data_updated', { detail: { type: 'task', item: newTask } }));
    }

    const summary = `Added task: ${title}${dueText ? ` · Due ${dueText}` : ''}${duration ? ` (${duration})` : ''}`;

    return {
      success: true,
      actionCard: {
        status: 'executed',
        actionName: 'createTask',
        summary,
        targetTab: 'tasks',
        buttonText: 'View in Tasks →',
        details: newTask,
      },
      replyText: `I've added the task **${title}** to your active task list${dueText ? ` for ${dueText}` : ''}.`,
    };
  }

  // ═════════════════════════════════════════════════════════════════
  // 2. TOOL: addTimetableSlot
  // ═════════════════════════════════════════════════════════════════
  if (name === 'addTimetableSlot') {
    const courseCode = (args.courseCode || 'EXTRA').toUpperCase();
    const dayOfWeek = parseDayOfWeek(args.dayOfWeek);
    const startTime = normalizeTimeString(args.startTime);
    let endTime = args.endTime ? normalizeTimeString(args.endTime) : '';

    if (!endTime) {
      const [h, m] = startTime.split(':').map(Number);
      const endH = (h + 1) % 24;
      endTime = `${String(endH).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }

    const room = args.room || 'Classroom';
    const type = args.type === 'lab' || /lab/i.test(courseCode) ? 'lab' : 'theory';
    const oldStartTime = args.oldStartTime ? normalizeTimeString(args.oldStartTime) : null;

    let isReschedule = Boolean(oldStartTime);
    let affectedClass: any = null;

    try {
      const savedClasses = localStorage.getItem('klas_classes');
      let classList = savedClasses ? JSON.parse(savedClasses) : [];

      if (isReschedule) {
        // Reschedule existing class matching courseCode and oldStartTime
        classList = classList.map((cls: any) => {
          const matchCode = (cls.code || cls.title || '').toUpperCase() === courseCode;
          const matchTime = oldStartTime ? cls.startTime === oldStartTime : true;
          if (matchCode && matchTime) {
            affectedClass = {
              ...cls,
              startTime,
              endTime,
              room: args.room || cls.room,
              dayOfWeek: args.dayOfWeek ? dayOfWeek : cls.dayOfWeek,
            };
            return affectedClass;
          }
          return cls;
        });
      }

      if (!affectedClass) {
        // Add new slot
        const newSlot = {
          id: 'slot-' + Date.now(),
          dayOfWeek,
          title: courseCode,
          code: courseCode,
          startTime,
          endTime,
          room,
          classType: type,
          status: 'upcoming',
        };
        classList.push(newSlot);
        affectedClass = newSlot;
        callbacks?.onAddClass?.(newSlot);
      } else {
        callbacks?.onUpdateClass?.(affectedClass);
      }

      localStorage.setItem('klas_classes', JSON.stringify(classList));
    } catch (e) {
      console.warn('[AI Action] Failed to update klas_classes in localStorage:', e);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('edutrack:data_updated', { detail: { type: 'classes', item: affectedClass } }));
    }

    const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dayLabel = DAYS[dayOfWeek];
    const summary = isReschedule
      ? `Rescheduled ${courseCode}: ${dayLabel} ${startTime} – ${endTime} (Room ${room})`
      : `Added ${type === 'lab' ? 'Lab' : 'Class'}: ${courseCode} · ${dayLabel} ${startTime} – ${endTime} in ${room}`;

    return {
      success: true,
      actionCard: {
        status: 'executed',
        actionName: 'addTimetableSlot',
        summary,
        targetTab: 'schedule',
        buttonText: 'View in Timetable →',
        details: affectedClass,
      },
      replyText: isReschedule
        ? `I have updated your schedule: **${courseCode}** is now at **${startTime} – ${endTime}** in room **${room}**.`
        : `I've added the **${courseCode}** ${type} session to your timetable for **${dayLabel} from ${startTime} to ${endTime}** in room **${room}**.`,
    };
  }

  // ═════════════════════════════════════════════════════════════════
  // 3. TOOL: updateTaskStatus
  // ═════════════════════════════════════════════════════════════════
  if (name === 'updateTaskStatus') {
    const taskQuery = (args.taskQuery || '').trim().toLowerCase();
    const completed = args.completed !== false; // default true
    let matchedTask: any = null;

    try {
      const savedTasks = localStorage.getItem('klas_assignments');
      let taskList = savedTasks ? JSON.parse(savedTasks) : [];

      taskList = taskList.map((t: any) => {
        const titleMatch = (t.title || '').toLowerCase().includes(taskQuery);
        const codeMatch = (t.courseCode || '').toLowerCase().includes(taskQuery);
        if (!matchedTask && (titleMatch || codeMatch)) {
          matchedTask = { ...t, completed };
          return matchedTask;
        }
        return t;
      });

      if (matchedTask) {
        localStorage.setItem('klas_assignments', JSON.stringify(taskList));
        callbacks?.onToggleTask?.(matchedTask.id, completed);
      }
    } catch (e) {
      console.warn('[AI Action] Failed to update task status in localStorage:', e);
    }

    // Also update in study tasks if present
    try {
      const savedStudy = localStorage.getItem('klas_study_tasks');
      if (savedStudy) {
        let studyList = JSON.parse(savedStudy);
        studyList = studyList.map((s: any) => {
          if ((s.title || '').toLowerCase().includes(taskQuery)) {
            return { ...s, status: completed ? 'completed' : 'not_started' };
          }
          return s;
        });
        localStorage.setItem('klas_study_tasks', JSON.stringify(studyList));
      }
    } catch (_) {}

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('edutrack:data_updated', { detail: { type: 'task_status', query: taskQuery, completed } }));
    }

    const titleDisplay = matchedTask?.title || taskQuery || 'Task';
    const summary = `Marked task as ${completed ? 'completed' : 'incomplete'}: ${titleDisplay}`;

    return {
      success: true,
      actionCard: {
        status: 'executed',
        actionName: 'updateTaskStatus',
        summary,
        targetTab: 'tasks',
        buttonText: 'View in Tasks →',
        details: { taskQuery, completed, matchedTask },
      },
      replyText: `I've marked **${titleDisplay}** as **${completed ? 'done' : 'incomplete'}**.`,
    };
  }

  // Fallback if unknown tool
  return {
    success: false,
    actionCard: {
      status: 'failed',
      actionName: name,
      summary: `Attempted unknown action: ${name}`,
      targetTab: 'tasks',
      buttonText: 'View in Tasks →',
    },
    replyText: `Action "${name}" could not be executed.`,
  };
}

export default dispatchAIAction;
