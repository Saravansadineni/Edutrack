import React, { useState, useEffect } from 'react';
import {
  Users,
  Flame,
  ArrowRight,
  UserPlus,
  KeyRound,
  Shield,
  Sparkles,
  ChevronRight,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import {
  getActivePair,
  PairData,
  getCurrentUserId,
  getCurrentUserName,
} from '../services/pairingService';
import {
  getSharedGoals,
  getUserGoalLogs,
} from '../services/goalService';
import {
  calculateSharedStreak,
  SharedStreakResult,
} from '../services/streakService';
import { triggerHaptic } from '../services/soundService';
import { getStudyBuddyState, ConnectedBuddy } from '../services/studyBuddyStateService';

interface HomeStudyBuddyCardProps {
  onOpenBuddyScreen: () => void;
  onOpenInviteModal: () => void;
  onOpenEnterCodeModal?: () => void;
}

export const HomeStudyBuddyCard: React.FC<HomeStudyBuddyCardProps> = ({
  onOpenBuddyScreen,
  onOpenInviteModal,
  onOpenEnterCodeModal,
}) => {
  const [activePair, setActivePair] = useState<PairData | null>(null);
  const [localBuddy, setLocalBuddy] = useState<ConnectedBuddy | null>(null);
  const [sharedStreak, setSharedStreak] = useState<SharedStreakResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const currentUserId = getCurrentUserId();
  const currentUserName = getCurrentUserName();

  const loadData = async () => {
    try {
      setIsLoading(true);
      setError(null);

      // Check persistent StudyBuddyState first
      const buddyState = getStudyBuddyState();
      const primaryBuddy = buddyState.connectedBuddies[0] || null;
      setLocalBuddy(primaryBuddy);

      const pair = await getActivePair();
      setActivePair(pair);
      if (primaryBuddy) {
        setSharedStreak({
          current: primaryBuddy.streak,
          longest: Math.max(primaryBuddy.streak, 4),
          freezeUsedOn: null,
          freezesLeft: 1,
          atRisk: false,
          statusLine: `${primaryBuddy.todayProgress} of ${primaryBuddy.totalGoals} goals completed today`,
          isTodayDoneA: true,
          isTodayDoneB: true,
          last7DaysA: [],
          last7DaysB: [],
        });
        return;
      }

      if (pair && pair.status === 'active') {
        const otherUid = pair.user_a === currentUserId ? pair.user_b : pair.user_a;
        const otherName =
          pair.user_a === currentUserId ? pair.user_b_name : pair.user_a_name;

        const [sharedGoals, myLogs, buddyLogs] = await Promise.all([
          getSharedGoals(pair.id),
          getUserGoalLogs(currentUserId),
          otherUid ? getUserGoalLogs(otherUid) : Promise.resolve([]),
        ]);

        const todayStr = (() => {
          const d = new Date();
          const y = d.getFullYear();
          const m = String(d.getMonth() + 1).padStart(2, '0');
          const day = String(d.getDate()).padStart(2, '0');
          return `${y}-${m}-${day}`;
        })();

        const userTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        const sharedGoalIdsSet = new Set(sharedGoals.map((g) => g.id));

        const streakResult = calculateSharedStreak(
          myLogs,
          buddyLogs,
          todayStr,
          userTz,
          userTz,
          0,
          currentUserName,
          otherName || 'Buddy',
          sharedGoalIdsSet
        );

        setSharedStreak(streakResult);
      } else {
        setSharedStreak(null);
      }
    } catch (err: any) {
      console.warn('[HomeStudyBuddyCard] Failed to load buddy card state:', err);
      setError('Unable to refresh buddy data');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();

    const handleUpdate = () => loadData();
    window.addEventListener('edutrack_study_buddy_updated', handleUpdate);
    window.addEventListener('focus', handleUpdate);

    return () => {
      window.removeEventListener('edutrack_study_buddy_updated', handleUpdate);
      window.removeEventListener('focus', handleUpdate);
    };
  }, [currentUserId]);

  const buddyName =
    localBuddy?.name ||
    (activePair && activePair.status === 'active'
      ? (activePair.user_a === currentUserId
          ? activePair.user_b_name
          : activePair.user_a_name) || 'Buddy'
      : 'Study Buddy');

  const hasActiveBuddy = Boolean(localBuddy || (activePair && activePair.status === 'active'));

  // State A: Loading
  if (isLoading) {
    return (
      <div className="p-4 rounded-3xl bg-[var(--card)] border border-[var(--line)] shadow-sm space-y-2 animate-pulse min-h-[96px] flex flex-col justify-center">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[var(--card2)] shrink-0" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 bg-[var(--card2)] rounded w-1/3" />
            <div className="h-2.5 bg-[var(--card2)] rounded w-2/3" />
          </div>
        </div>
      </div>
    );
  }

  // State B: Active Pair -> Show shared streak & status line
  if (hasActiveBuddy) {
    const streakCount = sharedStreak?.current ?? 0;
    const statusLine = sharedStreak?.statusLine ?? `Studying with ${buddyName}`;

    return (
      <div
        onClick={() => {
          triggerHaptic('short');
          onOpenBuddyScreen();
        }}
        className="p-4 rounded-3xl bg-gradient-to-br from-[var(--card)] via-[var(--card)] to-[var(--primary)]/5 hover:to-[var(--primary)]/10 border border-[var(--line)] hover:border-[var(--line2)] shadow-sm transition-all cursor-pointer group active:scale-[0.99] space-y-3"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-500/20 to-orange-500/20 border border-amber-500/30 text-amber-500 flex items-center justify-center shrink-0 shadow-sm">
              <Flame className="w-6 h-6 fill-amber-500" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-[var(--ink)] truncate">
                  Shared Streak with {buddyName}
                </span>
                <span className="tag text-[9px] py-0.5 px-2 rounded-md font-bold uppercase tracking-wider bg-[var(--ok)]/10 text-[var(--ok)] shrink-0">
                  Active
                </span>
              </div>
              <p className="text-[11px] text-[var(--mut)] truncate mt-0.5">
                {statusLine}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="text-right">
              <span className="text-lg font-mono font-black text-amber-500">
                {streakCount}
              </span>
              <span className="text-[10px] block font-semibold text-[var(--mut)]">
                {streakCount === 1 ? 'day' : 'days'}
              </span>
            </div>
            <ChevronRight className="w-4 h-4 text-[var(--mut)] group-hover:translate-x-0.5 transition-transform" />
          </div>
        </div>
      </div>
    );
  }

  // State C: No Active Buddy -> "Study with a friend" with Invite and Enter code buttons
  return (
    <div className="p-4 rounded-3xl bg-[var(--card)] border border-[var(--line)] shadow-sm space-y-3">
      <div
        onClick={() => {
          triggerHaptic('short');
          onOpenBuddyScreen();
        }}
        className="flex items-center justify-between cursor-pointer group"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[var(--ink)]">
              Study with a Friend
            </h3>
            <p className="text-[11px] text-[var(--mut)]">
              Double your consistency with shared streaks & live goals
            </p>
          </div>
        </div>

        <ChevronRight className="w-4 h-4 text-[var(--mut)] group-hover:translate-x-0.5 transition-transform shrink-0" />
      </div>

      {/* Action Buttons: 48px tap targets */}
      <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[var(--line)]">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic('medium');
            onOpenInviteModal();
          }}
          className="button primary py-2.5 px-3 text-xs font-bold rounded-xl min-h-[48px] flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.99] transition-all cursor-pointer"
          aria-label="Invite a study buddy"
        >
          <UserPlus className="w-4 h-4" />
          <span>Invite Buddy</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            triggerHaptic('medium');
            if (onOpenEnterCodeModal) {
              onOpenEnterCodeModal();
            } else {
              onOpenInviteModal();
            }
          }}
          className="button secondary py-2.5 px-3 text-xs font-bold rounded-xl min-h-[48px] flex items-center justify-center gap-1.5 active:scale-[0.99] transition-all cursor-pointer"
          aria-label="Enter buddy invite code"
        >
          <KeyRound className="w-4 h-4" />
          <span>Enter Code</span>
        </button>
      </div>
    </div>
  );
};

export default HomeStudyBuddyCard;
