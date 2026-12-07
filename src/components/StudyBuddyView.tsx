import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Users,
  Flame,
  Check,
  Clock,
  ArrowLeft,
  RefreshCw,
  WifiOff,
  UserX,
  Target,
  Sparkles,
  Award,
  AlertTriangle,
  ExternalLink,
  Zap,
  Send,
  Bell,
  Shield,
  Ban,
  Plus,
  ChevronRight,
  X,
} from 'lucide-react';
import { Goal, GoalLog, TabType } from '../types';
import {
  getActivePair,
  PairData,
  getCurrentUserId,
  getCurrentUserName,
  unlinkStudyBuddyPair,
  getBuddyPrivacySettings,
} from '../services/pairingService';
import {
  getSharedGoals,
  getUserGoalLogs,
  toggleGoalCompletion,
} from '../services/goalService';
import {
  subscribeToBuddySync,
  formatFriendlyLastActive,
  getBuddyLastActive,
  recordBuddyActivity,
} from '../services/buddySyncService';
import {
  calculateStreak,
  getStoredStreak,
  calculateSharedStreak,
  SharedStreakResult,
} from '../services/streakService';
import {
  sendBuddyPushNotification,
  hasNudgedToday,
} from '../services/buddyNotificationService';
import { BuddyNotificationSettingsModal } from './BuddyNotificationSettingsModal';
import { StudyBuddyOnboardingModal } from './StudyBuddyOnboardingModal';
import { AIGoalSuggestionsCard } from './AIGoalSuggestionsCard';
import { SharedQuizModal } from './SharedQuizModal';
import { BuddyWeeklySummaryCard } from './BuddyWeeklySummaryCard';
import { getActivePairQuizzes } from '../services/buddyAiService';
import type { ExamItem, Assignment, SyllabusSubject, ClassNote, QuestionPaper, SharedQuizSession } from '../types';
import { triggerHaptic } from '../services/soundService';
import { getDriveSyncStatus } from '../services/driveSyncService';
import { InlineSignInCard } from './InlineSignInCard';
import confetti from 'canvas-confetti';

interface StudyBuddyViewProps {
  onBack: () => void;
  onNavigate?: (tab: TabType) => void;
  onOpenBuddyModal?: () => void;
  exams?: ExamItem[];
  assignments?: Assignment[];
  syllabus?: SyllabusSubject[];
  notes?: ClassNote[];
  questionPapers?: QuestionPaper[];
}

export const StudyBuddyView: React.FC<StudyBuddyViewProps> = ({
  onBack,
  onNavigate,
  onOpenBuddyModal,
  exams = [],
  assignments = [],
  syllabus = [],
  notes = [],
  questionPapers = [],
}) => {
  const [activePair, setActivePair] = useState<PairData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  // Data states
  const [sharedGoals, setSharedGoals] = useState<Goal[]>([]);
  const [myLogs, setMyLogs] = useState<GoalLog[]>([]);
  const [buddyLogs, setBuddyLogs] = useState<GoalLog[]>([]);
  const [buddyLastActiveTime, setBuddyLastActiveTime] = useState<string>('Active recently');
  const [isUnlinking, setIsUnlinking] = useState<boolean>(false);
  const [showUnlinkConfirm, setShowUnlinkConfirm] = useState<boolean>(false);
  const [blockBuddyOnUnlink, setBlockBuddyOnUnlink] = useState<boolean>(false);
  const [pairEndedNotification, setPairEndedNotification] = useState<boolean>(false);
  const [isNotifSettingsOpen, setIsNotifSettingsOpen] = useState<boolean>(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState<boolean>(() => {
    return localStorage.getItem('klas_study_buddy_onboarding_completed') !== 'true';
  });
  const [isNudging, setIsNudging] = useState<boolean>(false);
  const [nudgeMessage, setNudgeMessage] = useState<string | null>(null);
  const [isQuizModalOpen, setIsQuizModalOpen] = useState<boolean>(false);
  const [selectedQuizSession, setSelectedQuizSession] = useState<SharedQuizSession | null>(null);
  const [pairQuizzes, setPairQuizzes] = useState<SharedQuizSession[]>([]);
  const [isAccountSignedIn, setIsAccountSignedIn] = useState<boolean>(() => getDriveSyncStatus().isConnected);

  useEffect(() => {
    const syncAuth = () => setIsAccountSignedIn(getDriveSyncStatus().isConnected);
    window.addEventListener('edutrack_auth_changed', syncAuth);
    return () => window.removeEventListener('edutrack_auth_changed', syncAuth);
  }, []);

  const currentUserId = getCurrentUserId();
  const currentUserName = getCurrentUserName();

  // Buddy identity
  const isUserA = activePair?.user_a === currentUserId;
  const buddyUserId = activePair ? (isUserA ? activePair.user_b : activePair.user_a) : null;
  const buddyName = activePair
    ? (isUserA ? activePair.user_b_name : activePair.user_a_name) || 'Study Buddy'
    : 'Study Buddy';

  // Buddy privacy settings (Step 8: shareStudyMinutes)
  const buddyPrivacy = useMemo(() => {
    return buddyUserId ? getBuddyPrivacySettings(buddyUserId) : getBuddyPrivacySettings();
  }, [buddyUserId]);

  // Nudge limit check
  const alreadyNudgedToday = activePair && buddyUserId ? hasNudgedToday(activePair.id, buddyUserId) : false;

  const handleNudgeBuddy = async () => {
    if (!activePair || !buddyUserId || alreadyNudgedToday || isNudging) return;
    setIsNudging(true);
    triggerHaptic('medium');

    try {
      const res = await sendBuddyPushNotification('manual_nudge', buddyUserId, activePair.id);
      if (res.sent) {
        setNudgeMessage(`Nudge sent to ${buddyName}!`);
        triggerHaptic('success');
      } else {
        setNudgeMessage(res.reason || 'Could not send nudge');
      }
    } catch (err: any) {
      setNudgeMessage(err.message || 'Error sending nudge');
    } finally {
      setIsNudging(false);
      setTimeout(() => setNudgeMessage(null), 3500);
    }
  };

  // Online / offline detector
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  /**
   * Fetch current pair and all relevant shared goals and completion logs
   */
  const loadBuddyData = useCallback(async (isSilent = false) => {
    if (!isSilent) setIsLoading(true);
    else setIsRefreshing(true);

    try {
      const pair = await getActivePair();
      if (!pair || pair.status !== 'active') {
        // If pair was active but now ended or missing
        if (activePair && activePair.status === 'active') {
          setPairEndedNotification(true);
        }
        setActivePair(null);
        setSharedGoals([]);
        setMyLogs([]);
        setBuddyLogs([]);
        return;
      }

      setActivePair(pair);

      // Load shared goals
      const goals = await getSharedGoals(pair.id);
      setSharedGoals(goals);

      // Load shared quizzes
      const quizzes = getActivePairQuizzes(pair.id);
      setPairQuizzes(quizzes);

      // Load my logs
      const myUserLogs = await getUserGoalLogs(currentUserId);
      setMyLogs(myUserLogs);

      // Load buddy logs ONLY if pair is active
      const otherUid = pair.user_a === currentUserId ? pair.user_b : pair.user_a;
      if (otherUid) {
        const bLogs = await getUserGoalLogs(otherUid);
        setBuddyLogs(bLogs);

        const lastActiveTs = getBuddyLastActive(otherUid);
        setBuddyLastActiveTime(formatFriendlyLastActive(lastActiveTs));
      } else {
        setBuddyLogs([]);
      }

      // Record current user heartbeat
      recordBuddyActivity(currentUserId);
      setLoadError(null);
    } catch (err: any) {
      console.error('[StudyBuddyView] Error loading buddy data:', err);
      setLoadError(err?.message || 'Could not connect to Study Buddy data');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [currentUserId, activePair]);

  // Initial load
  useEffect(() => {
    loadBuddyData();
  }, [loadBuddyData]);

  // Real-time synchronization subscription
  useEffect(() => {
    const unsubscribe = subscribeToBuddySync((event) => {
      // If pair was ended in another session or server
      if (event.type === 'pair_updated' && event.payload?.status === 'ended') {
        setActivePair(null);
        setSharedGoals([]);
        setMyLogs([]);
        setBuddyLogs([]);
        setPairEndedNotification(true);
        return;
      }

      // If goals or logs updated, silently refresh
      loadBuddyData(true);
    });

    // Friendly last-active timer update every 15 seconds
    const interval = setInterval(() => {
      if (buddyUserId) {
        const lastActiveTs = getBuddyLastActive(buddyUserId);
        setBuddyLastActiveTime(formatFriendlyLastActive(lastActiveTs));
      }
    }, 15000);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, [loadBuddyData, buddyUserId]);

  // Handle toggling my completion on a shared goal
  const handleToggleMyGoal = async (goalId: string) => {
    try {
      triggerHaptic();
      await toggleGoalCompletion(goalId, undefined, 0, currentUserId);
      // Reload logs silently
      const updatedMyLogs = await getUserGoalLogs(currentUserId);
      setMyLogs(updatedMyLogs);
    } catch (err) {
      console.error('[StudyBuddyView] Failed to toggle goal completion:', err);
    }
  };

  // Handle ending pair (Step 8: Unlink buddy, option to block)
  const handleUnlink = async () => {
    if (!activePair) return;
    setIsUnlinking(true);
    try {
      await unlinkStudyBuddyPair(activePair.id, {
        blockBuddy: blockBuddyOnUnlink,
        reason: blockBuddyOnUnlink ? 'User requested block during unlink' : undefined,
      });
      setActivePair(null);
      setSharedGoals([]);
      setMyLogs([]);
      setBuddyLogs([]);
      setShowUnlinkConfirm(false);
      setBlockBuddyOnUnlink(false);
      setPairEndedNotification(true);
    } catch (err: any) {
      alert(err.message || 'Failed to unlink buddy');
    } finally {
      setIsUnlinking(false);
    }
  };

  // Calculate today's date in YYYY-MM-DD
  const todayStr = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }, []);

  // Today's completion sets
  const myDoneTodayGoalIds = useMemo(() => {
    return new Set(
      myLogs
        .filter((l) => l.date === todayStr && l.done)
        .map((l) => l.goal_id)
    );
  }, [myLogs, todayStr]);

  const buddyDoneTodayGoalIds = useMemo(() => {
    return new Set(
      buddyLogs
        .filter((l) => l.date === todayStr && l.done)
        .map((l) => l.goal_id)
    );
  }, [buddyLogs, todayStr]);

  // Streaks for both users
  const myStreak = useMemo(() => {
    const calc = calculateStreak(myLogs, todayStr);
    const stored = getStoredStreak();
    return Math.max(calc.current, stored.current);
  }, [myLogs, todayStr]);

  const buddyStreak = useMemo(() => {
    const calc = calculateStreak(buddyLogs, todayStr);
    return calc.current;
  }, [buddyLogs, todayStr]);

  // Shared goal IDs set for filtering
  const sharedGoalIdsSet = useMemo(() => {
    return new Set(sharedGoals.map((g) => g.id));
  }, [sharedGoals]);

  // Shared Streak Calculation (Step 6)
  const userTimezone = useMemo(() => {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  }, []);

  const sharedStreak: SharedStreakResult = useMemo(() => {
    return calculateSharedStreak(
      myLogs,
      buddyLogs,
      todayStr,
      userTimezone,
      userTimezone,
      0,
      currentUserName,
      buddyName,
      sharedGoalIdsSet
    );
  }, [myLogs, buddyLogs, todayStr, userTimezone, currentUserName, buddyName, sharedGoalIdsSet]);

  // Milestone celebrations for Shared Streak (3, 7, 14, 30 days)
  const [celebrationMilestone, setCelebrationMilestone] = useState<number | null>(null);
  const [celebrationsEnabled, setCelebrationsEnabled] = useState<boolean>(() => {
    return localStorage.getItem('klas_milestone_celebrations_enabled') !== 'false';
  });

  const handleToggleCelebrations = () => {
    const next = !celebrationsEnabled;
    setCelebrationsEnabled(next);
    localStorage.setItem('klas_milestone_celebrations_enabled', String(next));
  };

  useEffect(() => {
    if (!activePair) return;
    const milestones = [3, 7, 14, 30];
    if (milestones.includes(sharedStreak.current)) {
      const storageKey = `klas_shared_streak_celebration_${activePair.id}`;
      const lastCelebrated = localStorage.getItem(storageKey);
      if (lastCelebrated !== String(sharedStreak.current)) {
        if (celebrationsEnabled) {
          setCelebrationMilestone(sharedStreak.current);
          triggerHaptic('success');
          confetti({
            particleCount: 70,
            spread: 80,
            origin: { y: 0.55 },
            colors: ['#3b5bff', '#1f9d6b', '#f5a524', '#ff4500'],
          });
        }
        localStorage.setItem(storageKey, String(sharedStreak.current));
      }
    }
  }, [sharedStreak.current, activePair, celebrationsEnabled]);

  // Progress calculations
  const totalSharedCount = sharedGoals.length;
  const myCompletedCount = sharedGoals.filter((g) => myDoneTodayGoalIds.has(g.id)).length;
  const buddyCompletedCount = sharedGoals.filter((g) => buddyDoneTodayGoalIds.has(g.id)).length;

  const myProgressPercent = totalSharedCount > 0 ? Math.round((myCompletedCount / totalSharedCount) * 100) : 0;
  const buddyProgressPercent = totalSharedCount > 0 ? Math.round((buddyCompletedCount / totalSharedCount) * 100) : 0;

  // Total study minutes today
  const myTotalMinutesToday = sharedGoals
    .filter((g) => myDoneTodayGoalIds.has(g.id))
    .reduce((acc, g) => acc + (g.target_minutes || 0), 0);

  const buddyTotalMinutesToday = sharedGoals
    .filter((g) => buddyDoneTodayGoalIds.has(g.id))
    .reduce((acc, g) => acc + (g.target_minutes || 0), 0);

  return (
    <div className="w-full max-w-xl mx-auto px-4 py-5 space-y-4 pb-28">
      {/* ─────────────────────────────────────────────────────────────
          1. TOP NAVIGATION & HEADER
      ───────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button
            onClick={onBack}
            className="w-12 h-12 -ml-2 rounded-xl text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--card2)] transition-colors flex items-center justify-center min-h-[48px] min-w-[48px]"
            aria-label="Back to home"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl font-black text-[var(--ink)] tracking-tight flex items-center gap-2">
              Study Buddy
              <span className="w-2 h-2 rounded-full bg-[var(--ok)] animate-pulse" />
            </h1>
            <p className="text-xs text-[var(--mut)]">
              Shared accountability & real-time progress
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {activePair && (
            <button
              onClick={() => setIsNotifSettingsOpen(true)}
              className="w-12 h-12 rounded-xl text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--card2)] transition-colors flex items-center justify-center min-h-[48px] min-w-[48px]"
              title="Notification & Reminder Settings"
              aria-label="Notification & Reminder Settings"
            >
              <Bell className="w-4 h-4" />
            </button>
          )}

          <button
            onClick={() => loadBuddyData(true)}
            disabled={isRefreshing}
            className="w-12 h-12 rounded-xl text-[var(--mut)] hover:text-[var(--ink)] hover:bg-[var(--card2)] transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center min-h-[48px] min-w-[48px]"
            title="Refresh Live Data"
            aria-label="Refresh Live Data"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[var(--primary)]' : ''}`} />
          </button>

          {activePair && (
            <button
              onClick={() => setShowUnlinkConfirm(true)}
              className="w-12 h-12 rounded-xl text-[var(--mut)] hover:text-[var(--bad)] hover:bg-[var(--bad)]/10 transition-colors flex items-center justify-center min-h-[48px] min-w-[48px]"
              title="Unlink Study Buddy"
              aria-label="Unlink Study Buddy"
            >
              <UserX className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          OFFLINE / NO INTERNET BANNER
      ───────────────────────────────────────────────────────────── */}
      {!isOnline && (
        <div className="p-3.5 rounded-2xl bg-[var(--warn)]/15 border border-[var(--warn)]/30 flex items-center gap-3 text-xs text-[var(--ink)]">
          <WifiOff className="w-4 h-4 text-[var(--warn)] shrink-0" />
          <div className="flex-1">
            <span className="font-bold">Offline mode:</span> Real-time updates paused. Changes will sync locally and update when connection resumes.
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          PAIR ENDED NOTICE
      ───────────────────────────────────────────────────────────── */}
      {pairEndedNotification && !activePair && (
        <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--bad)]">
            <AlertTriangle className="w-4 h-4 text-[var(--bad)]" />
            Study Buddy connection ended
          </div>
          <p className="text-xs text-[var(--mut)]">
            The study buddy pair has been ended. Your buddy's goals and streak logs have been securely unlinked and cleared from this view.
          </p>
          <button
            onClick={() => {
              setPairEndedNotification(false);
              onOpenBuddyModal?.();
            }}
            className="button primary px-4 py-2 text-xs font-bold rounded-xl mt-1"
          >
            Pair with another buddy
          </button>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          LOADING STATE
      ───────────────────────────────────────────────────────────── */}
      {isLoading && (
        <div className="py-16 text-center space-y-3" role="status" aria-live="polite">
          <div className="w-10 h-10 border-3 border-[var(--primary)] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-semibold text-[var(--mut)]">
            Connecting to Study Buddy live feed...
          </p>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          ERROR STATE
      ───────────────────────────────────────────────────────────── */}
      {!isLoading && loadError && (
        <div className="p-5 rounded-3xl bg-[var(--bad)]/10 border border-[var(--bad)]/30 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--bad)]/20 text-[var(--bad)] flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[var(--ink)]">
              Unable to load Study Buddy
            </h3>
            <p className="text-xs text-[var(--mut)] max-w-sm mx-auto mt-1">
              {loadError}
            </p>
          </div>
          <button
            type="button"
            onClick={() => loadBuddyData()}
            className="button primary px-5 py-2.5 text-xs font-bold rounded-xl min-h-[48px] inline-flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Try Again</span>
          </button>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          NOT PAIRED STATE — SOLO MODE
      ───────────────────────────────────────────────────────────── */}
      {!isLoading && !activePair && !pairEndedNotification && (() => {
        const soloStreak = getStoredStreak();
        return (
          <div className="space-y-4">
            {/* Personal Solo Streak Card */}
            <div className="p-5 rounded-3xl bg-[var(--card)] border border-[var(--line)] shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                    <Flame className="w-5 h-5 fill-amber-500" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[var(--mut)] uppercase tracking-wider">Your Solo Streak</div>
                    <div className="flex items-baseline gap-1 mt-0.5">
                      <span className="text-3xl font-black text-[var(--ink)] font-mono">{soloStreak.current}</span>
                      <span className="text-xs text-[var(--mut)] font-medium">days</span>
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-bold text-[var(--mut)] uppercase tracking-wider">Best</div>
                  <div className="text-lg font-black text-[var(--primary)] font-mono">{soloStreak.longest}</div>
                </div>
              </div>
              {soloStreak.current > 0 && (
                <div className="p-3 rounded-2xl bg-[var(--primary)]/8 border border-[var(--primary)]/20">
                  <p className="text-xs text-[var(--primary)] font-semibold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 shrink-0" />
                    {soloStreak.current >= 7
                      ? `Amazing! ${soloStreak.current} days and going strong. Keep it up!`
                      : soloStreak.current >= 3
                      ? `${soloStreak.current} days in a row! You're building a great habit.`
                      : `Great start! ${soloStreak.current} day${soloStreak.current > 1 ? 's' : ''} done — keep the momentum going.`}
                  </p>
                </div>
              )}
            </div>

            {/* Gentle "Study with a Friend" Invite Card */}
            {!isAccountSignedIn ? (
              <InlineSignInCard
                featureName="Study Groups"
                description="Sign in with Google to pair with classmates, share study goals, and build group streaks."
                onSignInSuccess={() => setIsAccountSignedIn(getDriveSyncStatus().isConnected)}
              />
            ) : (
              <div className="p-5 rounded-3xl bg-gradient-to-br from-[var(--primary)]/8 to-[var(--card)] border border-[var(--primary)]/20 shadow-sm space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0">
                    <Users className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-sm font-bold text-[var(--ink)]">
                      Study with a friend?
                    </h2>
                    <p className="text-xs text-[var(--mut)] leading-relaxed">
                      Invite a classmate and you'll both get shared goals, live progress cards, and a streak you build together. It's more fun with someone rooting for you.
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => onOpenBuddyModal?.()}
                  className="button primary w-full py-2.5 text-xs font-bold rounded-xl inline-flex items-center justify-center gap-2"
                >
                  <Users className="w-4 h-4" />
                  Invite a friend
                </button>
              </div>
            )}
          </div>
        );
      })()}


      {/* ─────────────────────────────────────────────────────────────
          ACTIVE PAIR CONTENT
      ───────────────────────────────────────────────────────────── */}
      {!isLoading && activePair && (
        <>
          {/* CELEBRATION BANNER ON SHARED MILESTONES (3, 7, 14, 30 DAYS) */}
          {celebrationMilestone && (
            <div className="p-4 rounded-3xl bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-red-500/20 border-2 border-amber-500/40 relative shadow-md animate-fade-in space-y-2">
              <button
                onClick={() => setCelebrationMilestone(null)}
                className="absolute top-3 right-3 text-[var(--mut)] hover:text-[var(--ink)] p-1 rounded-lg hover:bg-[var(--line)]"
                aria-label="Dismiss celebration"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Award className="w-6 h-6 stroke-[2.2]" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <h3 className="text-sm font-black text-[var(--ink)]">
                      {celebrationMilestone}-Day Shared Streak Reached!
                    </h3>
                  </div>
                  <p className="text-xs text-[var(--mut)] mt-0.5">
                    Unstoppable teamwork! You and {buddyName} have kept your daily study goals going strong together.
                  </p>
                  <button
                    onClick={handleToggleCelebrations}
                    className="text-[10px] text-[var(--mut)] underline mt-1.5 hover:text-[var(--ink)]"
                  >
                    Turn off celebrations
                  </button>
                </div>
              </div>
            </div>
          )}


          {/* HEADER CARD: BOTH NAMES, BOTH STREAKS, LAST ACTIVE */}
          <div className="p-4 rounded-3xl bg-gradient-to-br from-[var(--card)] to-[var(--card2)] border border-[var(--line)] shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[var(--ok)]/15 text-[var(--ok)] flex items-center justify-center font-bold text-xs">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-[var(--ink)]">
                    Paired with {buddyName}
                  </div>
                  <div className="text-[11px] text-[var(--ok)] font-medium flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--ok)] animate-ping" />
                    <span>{buddyLastActiveTime}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {/* Manual Nudge Button (1 per buddy per day) */}
                <button
                  onClick={handleNudgeBuddy}
                  disabled={alreadyNudgedToday || isNudging}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                    alreadyNudgedToday
                      ? 'bg-[var(--card2)] text-[var(--mut)] border border-[var(--line)] opacity-60 cursor-not-allowed'
                      : 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm active:scale-95 hover:brightness-105'
                  }`}
                  title={alreadyNudgedToday ? 'Already nudged buddy today' : `Send a study nudge to ${buddyName}`}
                >
                  <Zap className={`w-3.5 h-3.5 ${alreadyNudgedToday ? '' : 'fill-white'}`} />
                  <span>{alreadyNudgedToday ? 'Nudged' : 'Nudge'}</span>
                </button>

                <div className="flex items-center gap-1 text-[11px] font-mono text-[var(--mut)] bg-[var(--card2)] px-2.5 py-1 rounded-lg border border-[var(--line)]">
                  <span>Code:</span>
                  <span className="font-bold text-[var(--ink)] tracking-widest">{activePair.invite_code}</span>
                </div>
              </div>
            </div>

            {/* Nudge Feedback Toast Banner */}
            {nudgeMessage && (
              <div className="p-2.5 rounded-xl bg-[var(--card2)] border border-amber-500/40 text-xs text-[var(--ink)] flex items-center justify-between gap-2 animate-fade-in">
                <span className="flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                  <span>{nudgeMessage}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setNudgeMessage(null)}
                  className="text-[var(--mut)] hover:text-[var(--ink)] p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Streaks Comparison Grid */}
            <div className="grid grid-cols-2 gap-3">
              {/* My Streak */}
              <div className="p-3.5 rounded-2xl bg-[var(--card2)] border border-[var(--line)] flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase font-bold text-[var(--mut)] tracking-wider">
                    You ({currentUserName})
                  </div>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-2xl font-black text-[var(--ink)] font-mono">
                      {myStreak}
                    </span>
                    <span className="text-xs text-[var(--mut)] font-medium">days</span>
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
                  <Flame className="w-5 h-5 fill-amber-500" />
                </div>
              </div>

              {/* Buddy Streak */}
              <div className="p-3.5 rounded-2xl bg-[var(--card2)] border border-[var(--line)] flex items-center justify-between">
                <div>
                  <div className="text-[10px] uppercase font-bold text-[var(--mut)] tracking-wider truncate max-w-[90px]">
                    {buddyName}
                  </div>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-2xl font-black text-[var(--ink)] font-mono">
                      {buddyStreak}
                    </span>
                    <span className="text-xs text-[var(--mut)] font-medium">days</span>
                  </div>
                </div>
                <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-500 flex items-center justify-center">
                  <Flame className="w-5 h-5 fill-orange-500" />
                </div>
              </div>
            </div>

            {/* ── SHARED STREAK BANNER & 2-ROW 7-DAY DOT GRID (STEP 6) ── */}
            <div className="p-4 rounded-2xl bg-[var(--card2)]/90 border border-[var(--line)] space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white flex items-center justify-center shadow-sm">
                    <Flame className="w-5 h-5 fill-white stroke-[2]" />
                  </div>
                  <div>
                    <div className="text-[11px] font-bold text-[var(--mut)] uppercase tracking-wider">
                      Shared Streak
                    </div>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-2xl font-black text-[var(--ink)] font-mono">
                        {sharedStreak.current}
                      </span>
                      <span className="text-xs text-[var(--mut)] font-medium">
                        days · best {sharedStreak.longest}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Status Line Badge */}
                <div className="flex flex-col items-end gap-1">
                  <span
                    className={`tag text-[11px] py-1 px-2.5 rounded-lg font-bold flex items-center gap-1.5 ${
                      sharedStreak.statusLine === 'Both done'
                        ? 'success'
                        : sharedStreak.atRisk
                        ? 'warning'
                        : 'neutral'
                    }`}
                  >
                    {sharedStreak.statusLine === 'Both done' && (
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    )}
                    {sharedStreak.atRisk && (
                      <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                    )}
                    <span>{sharedStreak.statusLine}</span>
                  </span>

                  {sharedStreak.atRisk && (
                    <span className="text-[10px] text-amber-500 font-semibold">
                      Streak at risk today!
                    </span>
                  )}
                </div>
              </div>

              {/* 2-ROW 7-DAY DOT GRID (ONE ROW PER PERSON) */}
              <div className="space-y-2 pt-1 border-t border-[var(--line)]/60">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--mut)] flex items-center justify-between">
                  <span>Last 7 Days Activity</span>
                  <span>{sharedStreak.freezesLeft} pair freeze left</span>
                </div>

                {/* Row 1: User A (You) */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-[var(--ink)] w-14 truncate shrink-0">
                    You:
                  </span>
                  <div className="flex items-center justify-between flex-1 gap-1.5">
                    {sharedStreak.last7DaysA.map((day) => (
                      <div
                        key={`dot_a_${day.date}`}
                        className="flex flex-col items-center gap-0.5 flex-1"
                        title={`${day.date}: ${day.status}`}
                      >
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-bold transition-all ${
                            day.status === 'done'
                              ? 'bg-[var(--ok)] text-white shadow-xs'
                              : day.status === 'frozen'
                              ? 'bg-blue-400 text-white'
                              : day.status === 'today'
                              ? 'border-2 border-[var(--primary)] text-[var(--primary)] bg-transparent'
                              : 'bg-[var(--line)] text-[var(--mut)]'
                          }`}
                        >
                          {day.status === 'done' ? (
                            <Check className="w-3 h-3 stroke-[3]" />
                          ) : (
                            day.dayLabel
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Row 2: User B (Buddy) */}
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-[var(--ink)] w-14 truncate shrink-0">
                    {buddyName}:
                  </span>
                  <div className="flex items-center justify-between flex-1 gap-1.5">
                    {sharedStreak.last7DaysB.map((day) => (
                      <div
                        key={`dot_b_${day.date}`}
                        className="flex flex-col items-center gap-0.5 flex-1"
                        title={`${day.date}: ${day.status}`}
                      >
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-bold transition-all ${
                            day.status === 'done'
                              ? 'bg-[var(--ok)] text-white shadow-xs'
                              : day.status === 'frozen'
                              ? 'bg-blue-400 text-white'
                              : day.status === 'today'
                              ? 'border-2 border-emerald-500 text-emerald-500 bg-transparent'
                              : 'bg-[var(--line)] text-[var(--mut)]'
                          }`}
                        >
                          {day.status === 'done' ? (
                            <Check className="w-3 h-3 stroke-[3]" />
                          ) : (
                            day.dayLabel
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              "TODAY" SECTION WITH TWO STACKED CARDS
          ───────────────────────────────────────────────────────────── */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs uppercase tracking-wider font-bold text-[var(--mut)] flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-[var(--primary)]" />
                Today's Shared Goals
              </h2>
              {onNavigate && (
                <button
                  onClick={() => onNavigate('goals')}
                  className="text-xs text-[var(--primary)] font-semibold hover:underline flex items-center gap-1"
                >
                  <span>Manage Goals</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* EMPTY STATE: BUDDY OR USER HAS NO SHARED GOALS YET */}
            {totalSharedCount === 0 && (
              <div className="p-6 rounded-3xl bg-[var(--card)] border border-[var(--line)] text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center mx-auto">
                  <Target className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-[var(--ink)]">
                    No shared goals added yet
                  </h3>
                  <p className="text-xs text-[var(--mut)] max-w-sm mx-auto">
                    Create a new goal in the Goals tab and turn on "Share with my study buddy" to start tackling targets together!
                  </p>
                </div>
                {onNavigate && (
                  <button
                    onClick={() => onNavigate('goals')}
                    className="button primary px-5 py-2 text-xs font-bold rounded-xl inline-flex items-center gap-2"
                  >
                    <Target className="w-3.5 h-3.5" />
                    Create Shared Goal
                  </button>
                )}
              </div>
            )}

            {totalSharedCount > 0 && (
              <div className="space-y-4">
                {/* ── CARD 1: MY SHARED GOALS ── */}
                <div className="p-4 rounded-3xl bg-[var(--card)] border border-[var(--line)] shadow-sm space-y-3">
                  {/* Card Header & Progress Bar */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full bg-[var(--primary)]" />
                        <span className="text-xs font-bold text-[var(--ink)] uppercase tracking-wide">
                          Your Progress
                        </span>
                      </div>
                      <div className="text-xs font-mono font-bold text-[var(--ink)]">
                        {myCompletedCount}/{totalSharedCount} ({myProgressPercent}%)
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full h-2 rounded-full bg-[var(--line)] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[var(--primary)] to-blue-500 rounded-full transition-all duration-500"
                        style={{ width: `${myProgressPercent}%` }}
                      />
                    </div>

                    {myTotalMinutesToday > 0 && (
                      <div className="text-[11px] text-[var(--mut)] flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>Completed {myTotalMinutesToday} mins of study today</span>
                      </div>
                    )}
                  </div>

                  {/* List of goals for me */}
                  <div className="space-y-2 pt-1">
                    {sharedGoals.map((goal) => {
                      const isDone = myDoneTodayGoalIds.has(goal.id);
                      return (
                        <div
                          key={`my_${goal.id}`}
                          onClick={() => handleToggleMyGoal(goal.id)}
                          className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                            isDone
                              ? 'bg-[var(--card2)]/40 border-[var(--line)]'
                              : 'bg-[var(--card2)] border-[var(--line)] hover:border-[var(--primary)]/50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleToggleMyGoal(goal.id);
                              }}
                              className={`w-6 h-6 rounded-lg flex items-center justify-center border transition-all ${
                                isDone
                                  ? 'bg-[var(--ok)] border-[var(--ok)] text-white shadow-sm'
                                  : 'bg-[var(--card)] border-[var(--line)] text-transparent'
                              }`}
                              aria-label={isDone ? 'Mark incomplete' : 'Mark done'}
                            >
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </button>

                            <div className="min-w-0">
                              <span
                                className={`text-xs font-semibold block truncate ${
                                  isDone
                                    ? 'line-through text-[var(--mut)]'
                                    : 'text-[var(--ink)]'
                                }`}
                              >
                                {goal.title}
                              </span>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                {goal.subject_id && (
                                  <span className="text-[10px] font-mono text-[var(--primary)]">
                                    {goal.subject_id}
                                  </span>
                                )}
                                {goal.target_minutes && (
                                  <span className="text-[10px] text-[var(--mut)] flex items-center gap-0.5">
                                    <Clock className="w-2.5 h-2.5" />
                                    {goal.target_minutes}m
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`tag text-[10px] py-0.5 px-2 rounded-md font-semibold shrink-0 ${
                              isDone ? 'success' : 'neutral'
                            }`}
                          >
                            {isDone ? 'Done' : 'Pending'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* ── CARD 2: BUDDY'S SHARED GOALS (READ-ONLY) ── */}
                <div className="p-4 rounded-3xl bg-[var(--card)] border border-[var(--line)] shadow-sm space-y-3">
                  {/* Card Header & Progress Bar */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full bg-[var(--ok)]" />
                        <span className="text-xs font-bold text-[var(--ink)] uppercase tracking-wide">
                          {buddyName}'s Progress
                        </span>
                      </div>
                      <div className="text-xs font-mono font-bold text-[var(--ink)]">
                        {buddyCompletedCount}/{totalSharedCount} ({buddyProgressPercent}%)
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full h-2 rounded-full bg-[var(--line)] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[var(--ok)] to-emerald-400 rounded-full transition-all duration-500"
                        style={{ width: `${buddyProgressPercent}%` }}
                      />
                    </div>

                    {buddyPrivacy.shareStudyMinutes && buddyTotalMinutesToday > 0 && (
                      <div className="text-[11px] text-[var(--mut)] flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        <span>Completed {buddyTotalMinutesToday} mins of study today</span>
                      </div>
                    )}
                  </div>

                  {/* List of goals for buddy */}
                  <div className="space-y-2 pt-1">
                    {sharedGoals.map((goal) => {
                      const isDone = buddyDoneTodayGoalIds.has(goal.id);
                      return (
                        <div
                          key={`buddy_${goal.id}`}
                          className={`p-3 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                            isDone
                              ? 'bg-[var(--card2)]/40 border-[var(--line)]'
                              : 'bg-[var(--card2)] border-[var(--line)]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-6 h-6 rounded-lg flex items-center justify-center border ${
                                isDone
                                  ? 'bg-[var(--ok)] border-[var(--ok)] text-white'
                                  : 'bg-[var(--card)] border-[var(--line)] text-transparent'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </div>

                            <div className="min-w-0">
                              <span
                                className={`text-xs font-semibold block truncate ${
                                  isDone
                                    ? 'line-through text-[var(--mut)]'
                                    : 'text-[var(--ink)]'
                                }`}
                              >
                                {goal.title}
                              </span>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                {goal.subject_id && (
                                  <span className="text-[10px] font-mono text-[var(--primary)]">
                                    {goal.subject_id}
                                  </span>
                                )}
                                {goal.target_minutes && (
                                  <span className="text-[10px] text-[var(--mut)] flex items-center gap-0.5">
                                    <Clock className="w-2.5 h-2.5" />
                                    {goal.target_minutes}m
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`tag text-[10px] py-0.5 px-2 rounded-md font-semibold shrink-0 ${
                              isDone ? 'success' : 'neutral'
                            }`}
                          >
                            {isDone ? 'Done' : 'Pending'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ─────────────────────────────────────────────────────────────
              AI STUDY BUDDY FEATURES (STEP 10)
          ───────────────────────────────────────────────────────────── */}
          {/* 1. Smart Goal Recommendations */}
          <AIGoalSuggestionsCard
            exams={exams}
            assignments={assignments}
            syllabus={syllabus}
            pairId={activePair?.id}
            onGoalAdded={() => loadBuddyData(true)}
          />

          {/* 2. Shared 5-Question Quiz Section */}
          <div className="p-4 rounded-3xl bg-[var(--card)] border border-[var(--line)] shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[var(--ink)]">
                    Shared Study Quiz
                  </h3>
                  <p className="text-[11px] text-[var(--mut)]">
                    5-question AI quizzes generated from your materials
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('medium');
                  setSelectedQuizSession(null);
                  setIsQuizModalOpen(true);
                }}
                className="button primary px-3.5 py-2 text-xs font-bold rounded-xl min-h-[48px] flex items-center gap-1.5 shadow-sm cursor-pointer"
                aria-label="Start new shared quiz"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Quiz</span>
              </button>
            </div>

            {/* List of recent quizzes for this pair */}
            {pairQuizzes.length > 0 ? (
              <div className="space-y-2 pt-1">
                {pairQuizzes.slice(0, 3).map((quiz) => {
                  const isCreator = quiz.creatorId === currentUserId;
                  const mySub = isCreator ? quiz.userA_submission : quiz.userB_submission;
                  const buddySub = isCreator ? quiz.userB_submission : quiz.userA_submission;

                  return (
                    <div
                      key={quiz.id}
                      onClick={() => {
                        triggerHaptic('short');
                        setSelectedQuizSession(quiz);
                        setIsQuizModalOpen(true);
                      }}
                      className="p-3 rounded-2xl bg-[var(--card2)] border border-[var(--line)] hover:border-[var(--line2)] flex items-center justify-between gap-3 cursor-pointer transition-all"
                    >
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-[var(--ink)] truncate">
                          {quiz.title}
                        </h4>
                        <div className="flex items-center gap-2 text-[10px] text-[var(--mut)] mt-0.5">
                          <span>By {quiz.creatorName}</span>
                          <span>•</span>
                          <span>5 questions</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right">
                          <span className="text-xs font-mono font-bold text-[var(--ink)] block">
                            {mySub ? `${mySub.score}/5` : 'Not taken'}
                          </span>
                          <span className="text-[10px] text-[var(--mut)] block">
                            {buddySub ? `${buddyName}: ${buddySub.score}/5` : `${buddyName}: pending`}
                          </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[var(--mut)]" />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-[var(--card2)] text-center text-xs text-[var(--mut)] space-y-1">
                <p>No active quizzes yet.</p>
                <p className="text-[11px]">Pick a note or past paper to test each other on key concepts!</p>
              </div>
            )}
          </div>

          {/* 3. Weekly Sunday Coaching Summary */}
          <BuddyWeeklySummaryCard onOpenGoals={() => onNavigate?.('goals')} />
        </>
      )}

      {/* ─────────────────────────────────────────────────────────────
          UNLINK CONFIRMATION MODAL (STEP 8)
      ───────────────────────────────────────────────────────────── */}
      {showUnlinkConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-sm rounded-3xl bg-[var(--card)] border border-[var(--line)] p-5 space-y-4 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[var(--bad)]/10 text-[var(--bad)] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[var(--ink)]">
                  Unlink Study Buddy?
                </h3>
                <p className="text-[11px] text-[var(--mut)]">
                  Are you sure you want to end your pairing with {buddyName}?
                </p>
              </div>
            </div>

            {/* Explanation of consequences */}
            <div className="p-3 rounded-2xl bg-[var(--card2)] border border-[var(--line)] space-y-2 text-[11px] text-[var(--mut)] leading-relaxed">
              <div className="font-semibold text-[var(--ink)] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[var(--primary)]" />
                <span>What happens next:</span>
              </div>
              <ul className="list-disc pl-4 space-y-1">
                <li>Your buddy's data stops being visible immediately.</li>
                <li>Shared goals become your personal goals (no history lost).</li>
                <li>Your personal logs and streaks remain untouched.</li>
                <li>The shared streak is archived.</li>
                <li>You can invite a new study buddy at any time.</li>
              </ul>
            </div>

            {/* Block buddy option */}
            <label className="p-2.5 rounded-xl bg-[var(--card2)] border border-[var(--line)] flex items-center justify-between gap-3 cursor-pointer">
              <div className="flex items-center gap-2">
                <Ban className="w-4 h-4 text-[var(--bad)]" />
                <span className="text-xs font-semibold text-[var(--ink)]">
                  Block {buddyName}
                </span>
              </div>
              <input
                type="checkbox"
                checked={blockBuddyOnUnlink}
                onChange={(e) => setBlockBuddyOnUnlink(e.target.checked)}
                className="rounded accent-[var(--bad)] w-4 h-4 cursor-pointer"
              />
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowUnlinkConfirm(false);
                  setBlockBuddyOnUnlink(false);
                }}
                className="button secondary px-4 py-2 text-xs font-semibold rounded-xl"
              >
                Keep Buddy
              </button>
              <button
                type="button"
                onClick={handleUnlink}
                disabled={isUnlinking}
                className="button px-4 py-2 text-xs font-bold rounded-xl bg-[var(--bad)] text-white hover:opacity-90 transition-all disabled:opacity-50"
              >
                {isUnlinking ? 'Unlinking...' : blockBuddyOnUnlink ? 'Unlink & Block' : 'Unlink Buddy'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          BUDDY NOTIFICATION SETTINGS MODAL (STEP 7 & STEP 8)
      ───────────────────────────────────────────────────────────── */}
      <BuddyNotificationSettingsModal
        isOpen={isNotifSettingsOpen}
        onClose={() => setIsNotifSettingsOpen(false)}
        buddyName={buddyName}
        onOpenUnlinkDialog={() => setShowUnlinkConfirm(true)}
      />

      {/* ─────────────────────────────────────────────────────────────
          STUDY BUDDY 3-STEP ONBOARDING TUTORIAL MODAL (STEP 9)
      ───────────────────────────────────────────────────────────── */}
      <StudyBuddyOnboardingModal
        isOpen={isOnboardingOpen}
        onClose={() => setIsOnboardingOpen(false)}
        onFinish={() => {
          setIsOnboardingOpen(false);
          loadBuddyData(true);
        }}
      />

      {/* ─────────────────────────────────────────────────────────────
          SHARED QUIZ MODAL (STEP 10)
      ───────────────────────────────────────────────────────────── */}
      <SharedQuizModal
        isOpen={isQuizModalOpen}
        onClose={() => {
          setIsQuizModalOpen(false);
          setSelectedQuizSession(null);
        }}
        pairId={activePair?.id || ''}
        buddyName={buddyName}
        notes={notes}
        questionPapers={questionPapers}
        activeQuizSession={selectedQuizSession}
        onQuizUpdated={() => loadBuddyData(true)}
      />
    </div>
  );
};
