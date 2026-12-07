import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  Plus,
  Check,
  Clock,
  Sparkles,
  BookOpen,
  FileText,
  FileCheck,
  Archive,
  Edit3,
  AlertCircle,
  RefreshCw,
  RotateCcw,
  CheckCircle2,
  Trash2,
  Tag,
  Calendar,
  Users,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { Goal, GoalLog, GoalTemplate, ClassItem, TabType } from '../types';
import { triggerHaptic } from '../services/soundService';
import { EduModal } from './ui/EduModal';
import { EduInput } from './ui/EduInput';
import { EduSelect } from './ui/EduSelect';
import { StudyBuddyModal } from './StudyBuddyModal';
import {
  getGoals,
  getGoalLogs,
  createGoal,
  updateGoal,
  archiveGoal,
  unarchiveGoal,
  deleteGoal,
  toggleGoalCompletion,
  getTodayDateString,
  GOAL_TEMPLATES,
} from '../services/goalService';
import { getActivePair, PairData, getCurrentUserId } from '../services/pairingService';
import { scheduleGoalReminder, cancelGoalReminder } from '../services/buddyNotificationService';

interface GoalsViewProps {
  classes?: ClassItem[];
  onBack: () => void;
  onNavigate?: (tab: TabType) => void;
}

export const GoalsView: React.FC<GoalsViewProps> = ({
  classes = [],
  onBack,
  onNavigate,
}) => {
  // State
  const [goals, setGoals] = useState<Goal[]>([]);
  const [goalLogs, setGoalLogs] = useState<GoalLog[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isBuddyModalOpen, setIsBuddyModalOpen] = useState(false);
  const [addMode, setAddMode] = useState<'template' | 'custom'>('template');
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [showArchived, setShowArchived] = useState<boolean>(false);
  const [activePair, setActivePair] = useState<PairData | null>(null);

  // Custom Goal Form state
  const [formTitle, setFormTitle] = useState('');
  const [formSubject, setFormSubject] = useState('');
  const [formFrequency, setFormFrequency] = useState<'daily' | 'weekly'>('daily');
  const [formMinutes, setFormMinutes] = useState<string>('');
  const [formReminderTime, setFormReminderTime] = useState<string>('');
  const [formShareWithBuddy, setFormShareWithBuddy] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Selected date for logs (default today)
  const todayDateStr = useMemo(() => getTodayDateString(), []);

  // Fetch goals and logs on mount
  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [fetchedGoals, fetchedLogs, pair] = await Promise.all([
        getGoals(),
        getGoalLogs(),
        getActivePair(),
      ]);
      setGoals(fetchedGoals);
      setGoalLogs(fetchedLogs);
      setActivePair(pair?.status === 'active' ? pair : null);
    } catch (err: any) {
      console.error('[GoalsView] Error loading data:', err);
      setError(err?.message || 'Failed to load goals. Please try again.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Unique subject codes/names from classes for dropdown
  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    classes.forEach((c) => {
      if (c.code) set.add(c.code);
    });
    return Array.from(set).map((code) => {
      const cls = classes.find((c) => c.code === code);
      return {
        value: code,
        label: cls?.title ? `${code} (${cls.title})` : code,
      };
    });
  }, [classes]);

  // Filter today's active goals (not archived)
  const activeGoals = useMemo(() => {
    return goals.filter((g) => !g.archived);
  }, [goals]);

  // Filter archived goals
  const archivedGoals = useMemo(() => {
    return goals.filter((g) => g.archived);
  }, [goals]);

  // Lookup today's completed status by goal_id
  const todayLogsMap = useMemo(() => {
    const map = new Map<string, GoalLog>();
    goalLogs.forEach((log) => {
      if (log.date === todayDateStr) {
        map.set(log.goal_id, log);
      }
    });
    return map;
  }, [goalLogs, todayDateStr]);

  // Count of completed goals today
  const completedTodayCount = useMemo(() => {
    return activeGoals.filter((g) => {
      const log = todayLogsMap.get(g.id);
      return log && log.done;
    }).length;
  }, [activeGoals, todayLogsMap]);

  // Toggle goal completion (done / undo)
  const handleToggleGoal = async (goal: Goal) => {
    triggerHaptic('medium');
    const isCurrentlyDone = todayLogsMap.get(goal.id)?.done;

    try {
      const result = await toggleGoalCompletion(
        goal.id,
        todayDateStr,
        goal.target_minutes || 0
      );

      // Trigger celebratory confetti when marked done
      if (result.done && !isCurrentlyDone) {
        confetti({
          particleCount: 40,
          spread: 60,
          origin: { y: 0.75 },
          colors: ['#3b5bff', '#1f9d6b', '#f5a524', '#8EA6C4'],
        });
      }

      // Update local state immediately
      setGoalLogs((prev) => {
        const filtered = prev.filter(
          (l) => !(l.goal_id === goal.id && l.date === todayDateStr)
        );
        if (result.log) {
          return [...filtered, result.log];
        }
        return filtered;
      });
    } catch (err: any) {
      console.error('[GoalsView] Error toggling goal:', err);
      alert('Could not update goal status. Please try again.');
    }
  };

  // Open Add Goal modal
  const handleOpenAddModal = (mode: 'template' | 'custom' = 'template') => {
    triggerHaptic('short');
    setAddMode(mode);
    setFormTitle('');
    setFormSubject('');
    setFormFrequency('daily');
    setFormMinutes('');
    setFormReminderTime('');
    setFormShareWithBuddy(false);
    setFormError(null);
    setIsAddModalOpen(true);
  };

  // Add goal from template
  const handleAddFromTemplate = async (template: GoalTemplate) => {
    triggerHaptic('medium');
    try {
      const newGoal = await createGoal({
        title: template.title,
        frequency: template.frequency,
        target_minutes: template.target_minutes || null,
        subject_id: null,
        pair_id: activePair ? activePair.id : null,
      });
      setGoals((prev) => [newGoal, ...prev]);
      setIsAddModalOpen(false);
    } catch (err: any) {
      console.error('[GoalsView] Error adding template goal:', err);
      setFormError(err?.message || 'Failed to add template goal.');
    }
  };

  // Submit custom goal
  const handleCreateCustomGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      setFormError('Please enter a goal title.');
      return;
    }

    try {
      const newGoal = await createGoal({
        title: formTitle,
        subject_id: formSubject || null,
        frequency: formFrequency,
        target_minutes: formMinutes ? parseInt(formMinutes, 10) : null,
        reminder_time: formReminderTime || null,
        pair_id: formShareWithBuddy && activePair ? activePair.id : null,
      });

      setGoals((prev) => [newGoal, ...prev]);
      setIsAddModalOpen(false);

      // Schedule local notification if reminder_time set
      if (newGoal.reminder_time) {
        scheduleGoalReminder(newGoal);
      }
    } catch (err: any) {
      setFormError(err?.message || 'Failed to create goal.');
    }
  };

  // Open Edit Goal modal
  const handleOpenEdit = (goal: Goal) => {
    triggerHaptic('short');
    setEditingGoal(goal);
    setFormTitle(goal.title);
    setFormSubject(goal.subject_id || '');
    setFormFrequency(goal.frequency);
    setFormMinutes(goal.target_minutes ? String(goal.target_minutes) : '');
    setFormReminderTime(goal.reminder_time || '');
    setFormError(null);
  };

  // Save edited goal
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGoal) return;
    if (!formTitle.trim()) {
      setFormError('Please enter a goal title.');
      return;
    }

    try {
      const updated = await updateGoal(editingGoal.id, {
        title: formTitle,
        subject_id: formSubject || null,
        frequency: formFrequency,
        target_minutes: formMinutes ? parseInt(formMinutes, 10) : null,
        reminder_time: formReminderTime || null,
      });

      setGoals((prev) =>
        prev.map((g) => (g.id === updated.id ? updated : g))
      );
      setEditingGoal(null);

      // Update scheduled local notification
      if (updated.reminder_time) {
        scheduleGoalReminder(updated);
      } else {
        cancelGoalReminder(updated.id);
      }
    } catch (err: any) {
      setFormError(err?.message || 'Failed to update goal.');
    }
  };

  // Archive a goal (disappears immediately from today's list)
  const handleArchiveGoal = async (id: string) => {
    triggerHaptic('medium');
    try {
      await archiveGoal(id);
      setGoals((prev) =>
        prev.map((g) => (g.id === id ? { ...g, archived: true } : g))
      );
      if (editingGoal?.id === id) {
        setEditingGoal(null);
      }
    } catch (err: any) {
      console.error('[GoalsView] Error archiving goal:', err);
      alert('Could not archive goal.');
    }
  };

  // Unarchive goal
  const handleUnarchiveGoal = async (id: string) => {
    triggerHaptic('short');
    try {
      await unarchiveGoal(id);
      setGoals((prev) =>
        prev.map((g) => (g.id === id ? { ...g, archived: false } : g))
      );
    } catch (err: any) {
      console.error('[GoalsView] Error unarchiving goal:', err);
      alert('Could not unarchive goal.');
    }
  };

  // Permanently delete an archived goal
  const handleDeleteGoal = async (id: string) => {
    if (!window.confirm('Delete this goal permanently?')) return;
    triggerHaptic('medium');
    try {
      await deleteGoal(id);
      setGoals((prev) => prev.filter((g) => g.id !== id));
      setGoalLogs((prev) => prev.filter((l) => l.goal_id !== id));
    } catch (err: any) {
      console.error('[GoalsView] Error deleting goal:', err);
      alert('Could not delete goal.');
    }
  };

  // Helper for template icons
  const renderTemplateIcon = (iconName?: string) => {
    switch (iconName) {
      case 'Clock':
        return <Clock className="w-5 h-5 text-[var(--primary)]" />;
      case 'BookOpen':
        return <BookOpen className="w-5 h-5 text-indigo-400" />;
      case 'FileText':
        return <FileText className="w-5 h-5 text-amber-400" />;
      case 'FileCheck':
        return <FileCheck className="w-5 h-5 text-emerald-400" />;
      case 'Sparkles':
        return <Sparkles className="w-5 h-5 text-purple-400" />;
      default:
        return <CheckCircle2 className="w-5 h-5 text-[var(--primary)]" />;
    }
  };

  return (
    <div className="flex flex-col space-y-4 max-w-2xl mx-auto w-full pb-10">
      {/* ─────────────────────────────────────────────────────────────
          1. HEADER (Back button, Title, and Header "+ Add Goal" button)
      ───────────────────────────────────────────────────────────── */}
      <header className="flex items-center justify-between pt-1 pb-2 border-b border-[var(--line)]">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              triggerHaptic('short');
              onBack();
            }}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--card2)] transition-colors cursor-pointer"
            aria-label="Back to Home"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)]">
              Daily Goals
            </h1>
            <p className="text-xs text-[var(--mut)]">
              {activeGoals.length > 0
                ? `${completedTodayCount} of ${activeGoals.length} completed today`
                : 'Build study consistency daily'}
            </p>
          </div>
        </div>

        {/* Header Action Button (NOT floating button) */}
        <div className="flex items-center gap-2">
          {archivedGoals.length > 0 && (
            <button
              onClick={() => setShowArchived((v) => !v)}
              className={`p-2.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                showArchived
                  ? 'bg-[var(--primary)] text-white border-[var(--primary)]'
                  : 'bg-[var(--card)] text-[var(--mut)] border-[var(--line)] hover:text-[var(--ink)]'
              }`}
              title="Toggle archived goals"
            >
              <Archive className="w-4 h-4" />
              <span className="hidden sm:inline">
                {showArchived ? 'Active Goals' : `Archived (${archivedGoals.length})`}
              </span>
            </button>
          )}

          <button
            onClick={() => {
              triggerHaptic('short');
              setIsBuddyModalOpen(true);
            }}
            className="p-2 sm:px-3 py-2 min-h-[40px] rounded-xl border border-[var(--line)] bg-[var(--card)] text-[var(--primary)] hover:bg-[var(--card2)] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Study Buddy Pairing"
          >
            <Users className="w-4 h-4" />
            <span className="hidden sm:inline">Buddy</span>
          </button>

          <button
            onClick={() => handleOpenAddModal('template')}
            className="button primary px-3.5 py-2 min-h-[40px] text-xs font-semibold rounded-xl flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>Add Goal</span>
          </button>
        </div>
      </header>

      {/* ─────────────────────────────────────────────────────────────
          2. LOADING STATE
      ───────────────────────────────────────────────────────────── */}
      {isLoading && (
        <div className="space-y-3 py-6">
          <div className="flex items-center justify-center gap-2 text-xs text-[var(--mut)] py-2">
            <RefreshCw className="w-4 h-4 animate-spin text-[var(--primary)]" />
            <span>Loading your goals...</span>
          </div>
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] flex items-center gap-3 animate-pulse"
            >
              <div className="w-6 h-6 rounded-lg bg-[var(--line)] shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-[var(--line)] rounded w-3/4" />
                <div className="h-3 bg-[var(--line)] rounded w-1/4" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          3. ERROR STATE
      ───────────────────────────────────────────────────────────── */}
      {!isLoading && error && (
        <div className="p-4 rounded-2xl bg-[var(--bad)]/10 border border-[var(--bad)]/30 text-[var(--bad)] space-y-2 text-center">
          <div className="flex items-center justify-center gap-2 font-semibold text-sm">
            <AlertCircle className="w-5 h-5" />
            <span>Failed to load goals</span>
          </div>
          <p className="text-xs text-[var(--mut)]">{error}</p>
          <button
            onClick={loadData}
            className="button secondary px-4 py-1.5 min-h-[36px] text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 mt-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Try Again</span>
          </button>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          4. ACTIVE GOALS LIST (VERTICAL LIST OF CARDS)
      ───────────────────────────────────────────────────────────── */}
      {!isLoading && !error && !showArchived && (
        <>
          {activeGoals.length === 0 ? (
            /* ─────────────────────────────────────────────────────────
               5. EMPTY STATE: Friendly text with "Pick a template" button
            ───────────────────────────────────────────────────────── */
            <div className="p-8 sm:p-10 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-center space-y-4 my-2">
              <div className="w-14 h-14 rounded-2xl bg-[var(--accsoft)] text-[var(--primary)] mx-auto flex items-center justify-center shadow-sm">
                <Sparkles className="w-7 h-7 stroke-[2]" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[var(--ink)]">
                  No Goals Set for Today
                </h3>
                <p className="text-xs text-[var(--mut)] max-w-sm mx-auto leading-relaxed">
                  Start small! Choose a quick template or create a custom goal to keep your study sessions focused and consistent.
                </p>
              </div>
              <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                <button
                  onClick={() => handleOpenAddModal('template')}
                  className="button primary px-5 py-2.5 min-h-[44px] text-xs font-bold rounded-xl flex items-center gap-2 shadow-sm w-full sm:w-auto"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Pick a Template</span>
                </button>
                <button
                  onClick={() => handleOpenAddModal('custom')}
                  className="button secondary px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl flex items-center gap-2 w-full sm:w-auto"
                >
                  <Plus className="w-4 h-4" />
                  <span>Create Custom</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col space-y-2.5">
              {activeGoals.map((goal) => {
                const log = todayLogsMap.get(goal.id);
                const isDone = !!log?.done;

                return (
                  <div
                    key={goal.id}
                    className={`p-3.5 sm:p-4 rounded-2xl border transition-all flex items-start gap-3.5 ${
                      isDone
                        ? 'bg-[var(--card)]/60 border-[var(--line)] opacity-85'
                        : 'bg-[var(--card)] border-[var(--line)] hover:border-[var(--primary)]/40 shadow-sm'
                    }`}
                  >
                    {/* Interactive Checkbox */}
                    <button
                      type="button"
                      onClick={() => handleToggleGoal(goal)}
                      className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center transition-all cursor-pointer shrink-0 border ${
                        isDone
                          ? 'bg-[var(--ok)] border-[var(--ok)] text-white shadow-sm scale-105'
                          : 'bg-[var(--card2)] border-[var(--line)] hover:border-[var(--primary)] text-transparent'
                      }`}
                      aria-label={isDone ? 'Mark goal incomplete' : 'Mark goal complete'}
                    >
                      <Check className="w-4 h-4 stroke-[3]" />
                    </button>

                    {/* Goal Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-sm font-semibold transition-all ${
                            isDone
                              ? 'line-through text-[var(--mut)]'
                              : 'text-[var(--ink)]'
                          }`}
                        >
                          {goal.title}
                        </span>

                        {/* Subject Tag */}
                        {goal.subject_id && (
                          <span className="tag primary text-[10px] py-0.5 px-2 font-mono rounded-md">
                            {goal.subject_id}
                          </span>
                        )}

                        {/* Target Minutes Tag */}
                        {goal.target_minutes && goal.target_minutes > 0 && (
                          <span className="tag neutral text-[10px] py-0.5 px-2 flex items-center gap-1 rounded-md text-[var(--mut)]">
                            <Clock className="w-3 h-3 text-[var(--mut)]" />
                            <span>
                              {goal.target_minutes >= 60
                                ? `${(goal.target_minutes / 60).toFixed(goal.target_minutes % 60 === 0 ? 0 : 1)}h`
                                : `${goal.target_minutes}m`}
                            </span>
                          </span>
                        )}

                        {/* Shared with Buddy Tag */}
                        {goal.pair_id && (
                          <span className="tag success text-[10px] py-0.5 px-2 rounded-md flex items-center gap-1 font-semibold">
                            <Users className="w-3 h-3 text-[var(--ok)]" />
                            <span>Shared</span>
                          </span>
                        )}

                        {/* Frequency Tag (if weekly) */}
                        {goal.frequency === 'weekly' && (
                          <span className="tag warning text-[10px] py-0.5 px-2 rounded-md">
                            Weekly
                          </span>
                        )}
                      </div>

                      {/* Reminder time or subtext */}
                      {goal.reminder_time && (
                        <p className="text-[11px] text-[var(--mut)] mt-1 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-[var(--mut)]" />
                          <span>Reminder: {goal.reminder_time}</span>
                        </p>
                      )}
                    </div>

                    {/* Actions: Edit & Archive */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleOpenEdit(goal)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--mut)] hover:text-[var(--primary)] hover:bg-[var(--card2)] transition-colors cursor-pointer"
                        title="Edit Goal"
                        aria-label="Edit Goal"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>

                      <button
                        onClick={() => handleArchiveGoal(goal.id)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--mut)] hover:text-amber-500 hover:bg-[var(--card2)] transition-colors cursor-pointer"
                        title="Archive Goal"
                        aria-label="Archive Goal"
                      >
                        <Archive className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ─────────────────────────────────────────────────────────────
          ARCHIVED GOALS VIEW
      ───────────────────────────────────────────────────────────── */}
      {!isLoading && !error && showArchived && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs uppercase tracking-wider font-bold text-[var(--mut)]">
              Archived Goals ({archivedGoals.length})
            </h3>
            <button
              onClick={() => setShowArchived(false)}
              className="text-xs text-[var(--primary)] font-semibold hover:underline"
            >
              Back to Active Goals
            </button>
          </div>

          {archivedGoals.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-center text-xs text-[var(--mut)]">
              No archived goals yet.
            </div>
          ) : (
            archivedGoals.map((goal) => (
              <div
                key={goal.id}
                className="p-3.5 rounded-2xl bg-[var(--card)]/70 border border-[var(--line)] flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[var(--ink)] truncate">
                      {goal.title}
                    </span>
                    {goal.subject_id && (
                      <span className="tag neutral text-[10px] py-0.5 px-1.5">
                        {goal.subject_id}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-[var(--mut)]">
                    Archived • {goal.frequency}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => handleUnarchiveGoal(goal.id)}
                    className="p-1.5 rounded-lg border border-[var(--line)] text-xs text-[var(--mut)] hover:text-[var(--ok)] hover:bg-[var(--card2)] flex items-center gap-1 cursor-pointer"
                    title="Restore Goal"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Restore</span>
                  </button>

                  <button
                    onClick={() => handleDeleteGoal(goal.id)}
                    className="p-1.5 rounded-lg border border-[var(--line)] text-xs text-[var(--mut)] hover:text-[var(--bad)] hover:bg-[var(--card2)] flex items-center gap-1 cursor-pointer"
                    title="Delete Permanently"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          6. ADD GOAL MODAL (Two Options: Templates or Custom)
      ───────────────────────────────────────────────────────────── */}
      <EduModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Add Daily Goal"
        subtitle="Choose from recommended templates or build a custom goal"
      >
        <div className="space-y-4">
          {/* Mode Switcher Tabs */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-[var(--card2)] rounded-xl border border-[var(--line)]">
            <button
              type="button"
              onClick={() => {
                triggerHaptic('short');
                setAddMode('template');
                setFormError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                addMode === 'template'
                  ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                  : 'text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>Pick from Templates</span>
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('short');
                setAddMode('custom');
                setFormError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                addMode === 'custom'
                  ? 'bg-[var(--card)] text-[var(--ink)] shadow-sm'
                  : 'text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              <Plus className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>Create Custom Goal</span>
            </button>
          </div>

          {formError && (
            <div className="p-3 rounded-xl bg-[var(--bad)]/10 border border-[var(--bad)]/30 text-[var(--bad)] text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Option A: Pick From Templates */}
          {addMode === 'template' && (
            <div className="space-y-2.5 max-h-[55vh] overflow-y-auto pr-0.5">
              <p className="text-xs text-[var(--mut)] px-0.5">
                Tap any template to add it immediately to your daily goals:
              </p>
              {GOAL_TEMPLATES.map((tmpl) => (
                <div
                  key={tmpl.id}
                  onClick={() => handleAddFromTemplate(tmpl)}
                  className="p-3.5 rounded-xl bg-[var(--card2)] hover:bg-[var(--line)] border border-[var(--line)] flex items-center justify-between gap-3 cursor-pointer transition-all active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[var(--card)] border border-[var(--line)] flex items-center justify-center shrink-0">
                      {renderTemplateIcon(tmpl.iconName)}
                    </div>
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-[var(--ink)] truncate">
                        {tmpl.title}
                      </h4>
                      <p className="text-[11px] text-[var(--mut)] truncate">
                        {tmpl.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {tmpl.target_minutes && (
                      <span className="tag neutral text-[10px] py-0.5 px-2 rounded-md">
                        {tmpl.target_minutes}m
                      </span>
                    )}
                    <span className="button primary text-[11px] py-1 px-2.5 min-h-[30px] rounded-lg">
                      Add
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Option B: Create Custom Goal */}
          {addMode === 'custom' && (
            <form onSubmit={handleCreateCustomGoal} className="space-y-3.5">
              <EduInput
                label="Goal Title *"
                placeholder="e.g. Solve 5 calculus problems"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                autoFocus
              />

              {subjectOptions.length > 0 ? (
                <EduSelect
                  label="Subject (Optional)"
                  value={formSubject}
                  onChange={(e) => setFormSubject(e.target.value)}
                  options={[
                    { value: '', label: 'None / General' },
                    ...subjectOptions,
                  ]}
                />
              ) : (
                <EduInput
                  label="Subject (Optional)"
                  placeholder="e.g. CS101 or Math"
                  value={formSubject}
                  onChange={(e) => setFormSubject(e.target.value)}
                />
              )}

              <div className="grid grid-cols-2 gap-3">
                <EduSelect
                  label="Frequency"
                  value={formFrequency}
                  onChange={(e) => setFormFrequency(e.target.value as 'daily' | 'weekly')}
                  options={[
                    { value: 'daily', label: 'Daily' },
                    { value: 'weekly', label: 'Weekly' },
                  ]}
                />

                <EduInput
                  label="Target Minutes (Optional)"
                  type="number"
                  placeholder="e.g. 45"
                  min="5"
                  max="480"
                  value={formMinutes}
                  onChange={(e) => setFormMinutes(e.target.value)}
                />
              </div>

              <EduInput
                label="Reminder Time (Optional)"
                type="time"
                value={formReminderTime}
                onChange={(e) => setFormReminderTime(e.target.value)}
              />

              {/* Share with Study Buddy Toggle */}
              {activePair ? (
                <div className="p-3.5 rounded-2xl bg-[var(--card2)] border border-[var(--line)] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-[var(--ink)]">
                        Share with my study buddy
                      </div>
                      <div className="text-[11px] text-[var(--mut)]">
                        Both of you can track completion independently
                      </div>
                    </div>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formShareWithBuddy}
                      onChange={(e) => setFormShareWithBuddy(e.target.checked)}
                      className="sr-only peer"
                    />
                    <div className="w-10 h-5 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--primary)]"></div>
                  </label>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-[var(--card2)]/60 border border-dashed border-[var(--line)] flex items-center justify-between gap-2 text-xs text-[var(--mut)]">
                  <span className="flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>Pair with a buddy to share this goal</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddModalOpen(false);
                      setIsBuddyModalOpen(true);
                    }}
                    className="text-[11px] font-semibold text-[var(--primary)] hover:underline"
                  >
                    Pair now
                  </button>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="button secondary px-4 min-h-[40px] text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button primary px-5 min-h-[40px] text-xs font-bold rounded-xl"
                >
                  Create Goal
                </button>
              </div>
            </form>
          )}
        </div>
      </EduModal>

      {/* ─────────────────────────────────────────────────────────────
          7. EDIT GOAL MODAL
      ───────────────────────────────────────────────────────────── */}
      <EduModal
        isOpen={!!editingGoal}
        onClose={() => setEditingGoal(null)}
        title="Edit Goal"
        subtitle="Update goal details or target time"
      >
        {editingGoal && (
          <form onSubmit={handleSaveEdit} className="space-y-3.5">
            {formError && (
              <div className="p-3 rounded-xl bg-[var(--bad)]/10 border border-[var(--bad)]/30 text-[var(--bad)] text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            <EduInput
              label="Goal Title *"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
            />

            {subjectOptions.length > 0 ? (
              <EduSelect
                label="Subject (Optional)"
                value={formSubject}
                onChange={(e) => setFormSubject(e.target.value)}
                options={[
                  { value: '', label: 'None / General' },
                  ...subjectOptions,
                ]}
              />
            ) : (
              <EduInput
                label="Subject (Optional)"
                value={formSubject}
                onChange={(e) => setFormSubject(e.target.value)}
              />
            )}

            <div className="grid grid-cols-2 gap-3">
              <EduSelect
                label="Frequency"
                value={formFrequency}
                onChange={(e) => setFormFrequency(e.target.value as 'daily' | 'weekly')}
                options={[
                  { value: 'daily', label: 'Daily' },
                  { value: 'weekly', label: 'Weekly' },
                ]}
              />

              <EduInput
                label="Target Minutes (Optional)"
                type="number"
                min="5"
                max="480"
                value={formMinutes}
                onChange={(e) => setFormMinutes(e.target.value)}
              />
            </div>

            <EduInput
              label="Reminder Time (Optional)"
              type="time"
              value={formReminderTime}
              onChange={(e) => setFormReminderTime(e.target.value)}
            />

            <div className="flex items-center justify-between pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => handleArchiveGoal(editingGoal.id)}
                className="text-xs text-amber-500 hover:text-amber-600 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>Archive Goal</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingGoal(null)}
                  className="button secondary px-3.5 min-h-[38px] text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="button primary px-4 min-h-[38px] text-xs font-bold rounded-xl"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </form>
        )}
      </EduModal>

      {/* ─────────────────────────────────────────────────────────────
          8. STUDY BUDDY PAIRING MODAL
      ───────────────────────────────────────────────────────────── */}
      <StudyBuddyModal
        isOpen={isBuddyModalOpen}
        onClose={() => setIsBuddyModalOpen(false)}
        onPairedSuccess={() => loadData()}
      />
    </div>
  );
};

export default GoalsView;
