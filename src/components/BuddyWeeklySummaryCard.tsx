import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Flame,
  Clock,
  Sparkles,
  Heart,
  ChevronRight,
  RefreshCw,
  Trophy,
} from 'lucide-react';
import type { BuddyWeeklySummary } from '../types';
import { getOrGenerateWeeklySummary } from '../services/buddyAiService';
import { getCurrentUserId, getCurrentUserName } from '../services/pairingService';
import { getStoredStreak } from '../services/streakService';
import { getUserGoalLogs } from '../services/goalService';

interface BuddyWeeklySummaryCardProps {
  onOpenGoals?: () => void;
}

export const BuddyWeeklySummaryCard: React.FC<BuddyWeeklySummaryCardProps> = ({
  onOpenGoals,
}) => {
  const [summary, setSummary] = useState<BuddyWeeklySummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const currentUid = getCurrentUserId();
  const currentName = getCurrentUserName();

  const loadWeeklySummary = async () => {
    setIsLoading(true);
    try {
      const streakInfo = getStoredStreak();
      const logs = await getUserGoalLogs(currentUid);

      // Count completed days in the last 7 days
      const last7Days = new Set<string>();
      for (let i = 0; i < 7; i++) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        last7Days.add(`${y}-${m}-${day}`);
      }

      const recentLogs = logs.filter((l) => last7Days.has(l.date) && l.done);
      const daysCompleted = new Set(recentLogs.map((l) => l.date)).size;
      const minutesStudied = recentLogs.reduce((acc, l) => acc + (l.minutes || 0), 0);

      const res = await getOrGenerateWeeklySummary({
        userId: currentUid,
        userName: currentName,
        daysCompleted,
        minutesStudied,
        currentStreak: streakInfo.current,
        longestStreak: streakInfo.longest,
      });

      setSummary(res);
    } catch {
      // Fallback gracefully
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadWeeklySummary();
  }, [currentUid]);

  if (isLoading) {
    return (
      <div className="p-4 rounded-3xl bg-[var(--card)] border border-[var(--line)] shadow-sm space-y-2 animate-pulse min-h-[96px] flex flex-col justify-center">
        <div className="h-3 bg-[var(--card2)] rounded w-1/4" />
        <div className="h-2.5 bg-[var(--card2)] rounded w-2/3" />
      </div>
    );
  }

  if (!summary) return null;

  return (
    <div className="p-4 rounded-3xl bg-gradient-to-br from-[var(--card)] via-[var(--card)] to-indigo-500/5 border border-[var(--line)] shadow-sm space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[var(--ink)]">
              Weekly Study Recap
            </h3>
            <p className="text-[10px] text-[var(--mut)]">
              {summary.weekStartDate} to {summary.weekEndDate}
            </p>
          </div>
        </div>

        <span className="tag primary text-[9px] py-0.5 px-2 rounded-md font-bold uppercase tracking-wider">
          Sunday Review
        </span>
      </div>

      {/* 3 Metric Pills */}
      <div className="grid grid-cols-3 gap-2">
        <div className="p-2.5 rounded-2xl bg-[var(--card2)] text-center space-y-0.5">
          <span className="text-base font-mono font-black text-[var(--ink)] block">
            {summary.daysCompleted}/7
          </span>
          <span className="text-[10px] font-semibold text-[var(--mut)] block">
            Days Active
          </span>
        </div>

        <div className="p-2.5 rounded-2xl bg-[var(--card2)] text-center space-y-0.5">
          <span className="text-base font-mono font-black text-[var(--primary)] block">
            {summary.minutesStudied}m
          </span>
          <span className="text-[10px] font-semibold text-[var(--mut)] block">
            Minutes
          </span>
        </div>

        <div className="p-2.5 rounded-2xl bg-[var(--card2)] text-center space-y-0.5">
          <span className="text-base font-mono font-black text-amber-500 flex items-center justify-center gap-1">
            <span>{summary.currentStreak}d</span>
            <Flame className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
          </span>
          <span className="text-[10px] font-semibold text-[var(--mut)] block">
            Streak
          </span>
        </div>
      </div>

      {/* Encouraging Non-Shaming Message */}
      <div className="p-3 rounded-2xl bg-[var(--primary)]/5 border border-[var(--primary)]/20 flex items-start gap-2.5">
        <Heart className="w-4 h-4 text-[var(--primary)] shrink-0 mt-0.5 fill-[var(--primary)]/20" />
        <p className="text-xs font-medium text-[var(--ink)] leading-relaxed italic">
          "{summary.encouragingLine}"
        </p>
      </div>
    </div>
  );
};
