import type { Goal, GoalLog, GoalTemplate } from '../types/index.ts';
import { getCurrentUserId, getActivePair } from './pairingService.ts';
import { broadcastBuddyUpdate } from './buddySyncService.ts';

const STORAGE_KEY_GOALS = 'klas_goals';
const STORAGE_KEY_GOAL_LOGS = 'klas_goal_logs';

/**
 * Default Goal Templates as specified in requirements:
 * 1. Study 2 hours daily
 * 2. Revise one module
 * 3. Solve one past paper
 * 4. Finish lab record
 * 5. Review flashcards for 15 minutes
 */
export const GOAL_TEMPLATES: GoalTemplate[] = [
  {
    id: 'template_study_2h',
    title: 'Study 2 hours daily',
    target_minutes: 120,
    frequency: 'daily',
    iconName: 'Clock',
    description: 'Deep focus study block for core subjects',
  },
  {
    id: 'template_revise_module',
    title: 'Revise one module',
    target_minutes: 45,
    frequency: 'daily',
    iconName: 'BookOpen',
    description: 'Go over key topics, notes, or lecture slides',
  },
  {
    id: 'template_solve_paper',
    title: 'Solve one past paper',
    target_minutes: 60,
    frequency: 'daily',
    iconName: 'FileText',
    description: 'Practice questions from previous semester exams',
  },
  {
    id: 'template_lab_record',
    title: 'Finish lab record',
    target_minutes: 30,
    frequency: 'daily',
    iconName: 'FileCheck',
    description: 'Write observations, calculations, or lab output',
  },
  {
    id: 'template_review_flashcards',
    title: 'Review flashcards for 15 minutes',
    target_minutes: 15,
    frequency: 'daily',
    iconName: 'Sparkles',
    description: 'Quick active recall of formulas & definitions',
  },
];

/**
 * Helper to get today's date formatted as YYYY-MM-DD
 */
export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Load all goals from local storage
 */
export async function getGoals(): Promise<Goal[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GOALS);
    if (!raw) return [];
    const parsed: Goal[] = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('[goalService] Error loading goals from storage:', err);
    throw new Error('Failed to load goals. Please try again.');
  }
}

/**
 * Save goals list to local storage
 */
function saveGoals(goals: Goal[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_GOALS, JSON.stringify(goals));
  } catch (err) {
    console.error('[goalService] Error saving goals to storage:', err);
    throw new Error('Failed to save goals.');
  }
}

/**
 * Load all goal logs from local storage
 */
export async function getGoalLogs(): Promise<GoalLog[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GOAL_LOGS);
    if (!raw) return [];
    const parsed: GoalLog[] = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('[goalService] Error loading goal logs from storage:', err);
    throw new Error('Failed to load goal logs.');
  }
}

/**
 * Save goal logs list to local storage
 */
function saveGoalLogs(logs: GoalLog[]): void {
  try {
    localStorage.setItem(STORAGE_KEY_GOAL_LOGS, JSON.stringify(logs));
  } catch (err) {
    console.error('[goalService] Error saving goal logs to storage:', err);
    throw new Error('Failed to save goal logs.');
  }
}

/**
 * Create a new goal
 */
export async function createGoal(data: {
  title: string;
  subject_id?: string | null;
  frequency?: 'daily' | 'weekly';
  target_minutes?: number | null;
  reminder_time?: string | null;
  pair_id?: string | null;
  owner_id?: string;
}): Promise<Goal> {
  const trimmedTitle = data.title.trim();
  if (!trimmedTitle) {
    throw new Error('Goal title cannot be empty.');
  }

  const currentUid = data.owner_id || getCurrentUserId();

  const newGoal: Goal = {
    id: `goal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    owner_id: currentUid,
    pair_id: data.pair_id || null,
    title: trimmedTitle,
    subject_id: data.subject_id?.trim() || null,
    frequency: data.frequency || 'daily',
    target_minutes: data.target_minutes ? Number(data.target_minutes) : null,
    reminder_time: data.reminder_time || null,
    created_at: new Date().toISOString(),
    archived: false,
  };

  const existing = await getGoals();
  const updated = [newGoal, ...existing];
  saveGoals(updated);

  broadcastBuddyUpdate('goal_created', newGoal);
  return newGoal;
}

/**
 * Update an existing goal
 */
export async function updateGoal(
  id: string,
  updates: Partial<Omit<Goal, 'id' | 'created_at'>>
): Promise<Goal> {
  const existing = await getGoals();
  const index = existing.findIndex((g) => g.id === id);
  if (index === -1) {
    throw new Error('Goal not found.');
  }

  const updatedGoal: Goal = {
    ...existing[index],
    ...updates,
    title: updates.title !== undefined ? updates.title.trim() : existing[index].title,
  };

  if (!updatedGoal.title) {
    throw new Error('Goal title cannot be empty.');
  }

  existing[index] = updatedGoal;
  saveGoals(existing);
  return updatedGoal;
}

/**
 * Archive a goal (removes it from today's list without deleting logs)
 */
export async function archiveGoal(id: string): Promise<void> {
  const existing = await getGoals();
  const index = existing.findIndex((g) => g.id === id);
  if (index === -1) {
    throw new Error('Goal not found.');
  }

  existing[index] = {
    ...existing[index],
    archived: true,
  };

  saveGoals(existing);
}

/**
 * Unarchive a goal
 */
export async function unarchiveGoal(id: string): Promise<void> {
  const existing = await getGoals();
  const index = existing.findIndex((g) => g.id === id);
  if (index === -1) {
    throw new Error('Goal not found.');
  }

  existing[index] = {
    ...existing[index],
    archived: false,
  };

  saveGoals(existing);
}

/**
 * Delete a goal permanently
 */
export async function deleteGoal(id: string): Promise<void> {
  const existing = await getGoals();
  const updated = existing.filter((g) => g.id !== id);
  saveGoals(updated);

  // Clean up associated logs
  const logs = await getGoalLogs();
  const remainingLogs = logs.filter((l) => l.goal_id !== id);
  saveGoalLogs(remainingLogs);
}

/**
 * Toggle goal completion for a specific date (writes to goal_logs).
 * Tapping again undoes it.
 * Enforces one row per goal per user per day.
 */
export async function toggleGoalCompletion(
  goalId: string,
  dateStr: string = getTodayDateString(),
  targetMinutes: number = 0,
  userId?: string
): Promise<{ done: boolean; log: GoalLog | null }> {
  const currentUid = userId || getCurrentUserId();
  const logs = await getGoalLogs();
  const existingIndex = logs.findIndex(
    (l) => l.goal_id === goalId && (l.user_id === currentUid || !l.user_id) && l.date === dateStr
  );

  let updatedLog: GoalLog | null = null;
  let isDone = false;

  if (existingIndex >= 0) {
    const existingLog = logs[existingIndex];
    if (existingLog.done) {
      // Undo: toggle done to false
      updatedLog = {
        ...existingLog,
        user_id: currentUid,
        done: false,
      };
      logs[existingIndex] = updatedLog;
      isDone = false;
    } else {
      // Re-mark done
      updatedLog = {
        ...existingLog,
        user_id: currentUid,
        done: true,
        minutes: existingLog.minutes || targetMinutes || 0,
      };
      logs[existingIndex] = updatedLog;
      isDone = true;
    }
  } else {
    // Create new completed log entry
    updatedLog = {
      id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      goal_id: goalId,
      user_id: currentUid,
      date: dateStr,
      done: true,
      minutes: targetMinutes || 0,
      created_at: new Date().toISOString(),
    };
    logs.push(updatedLog);
    isDone = true;
  }

  saveGoalLogs(logs);
  broadcastBuddyUpdate('goal_log_updated', {
    goalId,
    userId: currentUid,
    done: isDone,
    date: dateStr,
  });

  // If a shared goal was completed (isDone === true), trigger buddy notification
  if (isDone) {
    try {
      const allGoals = await getGoals();
      const goal = allGoals.find((g) => g.id === goalId);
      if (goal && goal.pair_id) {
        const pair = await getActivePair();
        if (pair && pair.status === 'active' && pair.id === goal.pair_id) {
          const buddyId = pair.user_a === currentUid ? pair.user_b : pair.user_a;
          if (buddyId) {
            const { sendBuddyPushNotification } = await import('./buddyNotificationService.ts');
            // Send "[Name] just finished a goal"
            sendBuddyPushNotification('goal_finished', buddyId, pair.id).catch(() => {});
          }
        }
      }
    } catch {}
  }

  return { done: isDone, log: updatedLog };
}

/**
 * Convert all shared goals belonging to a pair into personal goals
 * (clears pair_id so they become personal to their respective owner_id).
 */
export async function convertSharedGoalsToPersonal(pairId: string): Promise<void> {
  const all = await getGoals();
  let modified = false;

  const updated = all.map((g) => {
    if (g.pair_id === pairId) {
      modified = true;
      return {
        ...g,
        pair_id: null,
      };
    }
    return g;
  });

  if (modified) {
    saveGoals(updated);
  }
}

/**
 * Get shared goals for a specific pair
 */
export async function getSharedGoals(pairId: string): Promise<Goal[]> {
  const all = await getGoals();
  return all.filter((g) => g.pair_id === pairId && !g.archived);
}

/**
 * Get goal logs for a specific user
 */
export async function getUserGoalLogs(userId: string, dateStr?: string): Promise<GoalLog[]> {
  const all = await getGoalLogs();
  return all.filter(
    (l) =>
      (l.user_id === userId || (!l.user_id && userId === getCurrentUserId())) &&
      (!dateStr || l.date === dateStr)
  );
}



