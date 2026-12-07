import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  RefreshCw,
  Plus,
  Clock,
  Target,
  AlertTriangle,
  Check,
  BookOpen,
  ChevronRight,
  Share2,
} from 'lucide-react';
import type { AIGoalSuggestion, ExamItem, Assignment, SyllabusSubject } from '../types';
import { fetchAIGoalSuggestions } from '../services/buddyAiService';
import { createGoal } from '../services/goalService';
import { triggerHaptic } from '../services/soundService';

interface AIGoalSuggestionsCardProps {
  exams: ExamItem[];
  assignments: Assignment[];
  syllabus: SyllabusSubject[];
  pairId?: string;
  onGoalAdded?: () => void;
}

export const AIGoalSuggestionsCard: React.FC<AIGoalSuggestionsCardProps> = ({
  exams,
  assignments,
  syllabus,
  pairId,
  onGoalAdded,
}) => {
  const [suggestions, setSuggestions] = useState<AIGoalSuggestion[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [acceptedIds, setAcceptedIds] = useState<Set<string>>(new Set());
  const [targetType, setTargetType] = useState<{ [id: string]: 'personal' | 'shared' }>({});

  const loadSuggestions = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchAIGoalSuggestions({ exams, assignments, syllabus });
      setSuggestions(data);
    } catch (err: any) {
      setError(err?.message || 'Could not load AI study suggestions.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSuggestions();
  }, [exams.length, assignments.length, syllabus.length]);

  const handleAcceptGoal = async (item: AIGoalSuggestion, isShared: boolean) => {
    triggerHaptic('medium');
    try {
      await createGoal({
        title: item.title,
        subject_id: item.subjectCode,
        target_minutes: item.suggestedMinutes,
        frequency: item.frequency,
        pair_id: isShared && pairId ? pairId : undefined,
        reminder_time: '19:00',
      });

      setAcceptedIds((prev) => new Set([...prev, item.id]));
      triggerHaptic('success');
      if (onGoalAdded) {
        onGoalAdded();
      }
    } catch (err) {
      console.error('[AIGoalSuggestionsCard] Failed to add goal:', err);
    }
  };

  return (
    <div className="p-4 rounded-3xl bg-[var(--card)] border border-[var(--line)] shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[var(--ink)]">
              Smart Goal Recommendations
            </h3>
            <p className="text-[11px] text-[var(--mut)]">
              Tailored to your upcoming exams & assignments
            </p>
          </div>
        </div>

        <button
          onClick={loadSuggestions}
          disabled={isLoading}
          className="w-12 h-12 rounded-xl text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--card2)] transition-all flex items-center justify-center min-h-[48px] min-w-[48px] cursor-pointer"
          title="Refresh Suggestions"
          aria-label="Refresh AI suggestions"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[var(--primary)]' : ''}`} />
        </button>
      </div>

      {/* Loading state */}
      {isLoading && (
        <div className="py-6 text-center space-y-2" role="status" aria-live="polite">
          <div className="w-7 h-7 border-2 border-[var(--primary)] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-[var(--mut)] font-medium">
            Analyzing exam schedules and topics...
          </p>
        </div>
      )}

      {/* Error state with retry */}
      {!isLoading && error && (
        <div className="p-3.5 rounded-2xl bg-[var(--bad)]/10 border border-[var(--bad)]/30 text-center space-y-2">
          <div className="flex items-center justify-center gap-2 text-xs font-bold text-[var(--bad)]">
            <AlertTriangle className="w-4 h-4" />
            <span>Could not generate goals</span>
          </div>
          <p className="text-[11px] text-[var(--mut)]">{error}</p>
          <button
            onClick={loadSuggestions}
            className="button primary px-4 py-2 text-xs font-bold rounded-xl min-h-[48px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Suggestions List */}
      {!isLoading && !error && suggestions.length > 0 && (
        <div className="space-y-2.5 pt-1">
          {suggestions.map((item) => {
            const isAccepted = acceptedIds.has(item.id);

            return (
              <div
                key={item.id}
                className={`p-3 rounded-2xl border transition-all space-y-2 ${
                  isAccepted
                    ? 'bg-[var(--ok)]/10 border-[var(--ok)]/30'
                    : 'bg-[var(--card2)] border-[var(--line)] hover:border-[var(--line2)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-[var(--ink)] truncate">
                        {item.title}
                      </span>
                      {item.subjectCode && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--card)] text-[var(--primary)] font-semibold shrink-0">
                          {item.subjectCode}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[var(--mut)] mt-0.5 leading-relaxed">
                      {item.contextReason}
                    </p>
                  </div>

                  <span className="text-[11px] font-mono font-bold text-[var(--mut)] shrink-0 flex items-center gap-1 mt-0.5">
                    <Clock className="w-3 h-3 text-[var(--primary)]" />
                    {item.suggestedMinutes}m
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1 border-t border-[var(--line)]/50">
                  {isAccepted ? (
                    <div className="flex items-center gap-1 text-xs font-bold text-[var(--ok)] py-1">
                      <Check className="w-4 h-4 stroke-[3]" />
                      <span>Goal Added</span>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleAcceptGoal(item, false)}
                        className="button secondary px-3 py-1.5 text-xs font-semibold rounded-xl min-h-[48px] flex items-center gap-1.5 cursor-pointer"
                        aria-label={`Add ${item.title} as personal goal`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Personal</span>
                      </button>

                      {pairId && (
                        <button
                          type="button"
                          onClick={() => handleAcceptGoal(item, true)}
                          className="button primary px-3 py-1.5 text-xs font-bold rounded-xl min-h-[48px] flex items-center gap-1.5 cursor-pointer"
                          aria-label={`Share ${item.title} with study buddy`}
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>Share with Buddy</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
