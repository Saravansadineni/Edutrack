import React, { useState, useEffect } from 'react';
import {
  Users,
  Flame,
  Share2,
  Copy,
  Check,
  AlertCircle,
  Clock,
  Sparkles,
  X,
  Plus,
  ArrowRight,
  UserPlus,
  KeyRound,
  Send,
  UserX,
  CheckCircle2,
  ChevronRight,
  BookOpen,
  Bell,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { EduModal } from './ui/EduModal';
import { triggerHaptic } from '../services/soundService';
import { getDriveSyncStatus } from '../services/driveSyncService';
import { InlineSignInCard } from './InlineSignInCard';
import {
  getStudyBuddyState,
  saveStudyBuddyState,
  getMyBuddyCode,
  connectBuddy,
  connectDemoBuddy,
  toggleSharedGoal,
  addSharedGoal,
  nudgeBuddy,
  unlinkBuddy,
  ConnectedBuddy,
  SharedGoalItem,
  StudyBuddyState,
} from '../services/studyBuddyStateService';

interface StudyBuddyModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPairedSuccess?: (buddyName: string) => void;
  initialMode?: 'connect' | 'active';
  initialTab?: 'invite' | 'enter_code';
  initialStep?: string; // backwards compatibility
}

export const StudyBuddyModal: React.FC<StudyBuddyModalProps> = ({
  isOpen,
  onClose,
  onPairedSuccess,
  initialMode,
  initialTab,
  initialStep,
}) => {
  const [buddyState, setBuddyState] = useState<StudyBuddyState>(getStudyBuddyState());
  const [activeTab, setActiveTab] = useState<'invite' | 'enter_code'>('invite');
  const [viewMode, setViewMode] = useState<'connect' | 'active'>('connect');

  // Form states
  const [inputCode, setInputCode] = useState('');
  const [inputName, setInputName] = useState('');
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [isAddingGoal, setIsAddingGoal] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [celebrateStreak, setCelebrateStreak] = useState(false);
  const [isAccountSignedIn, setIsAccountSignedIn] = useState(() => getDriveSyncStatus().isConnected);

  // Sync state on open
  useEffect(() => {
    if (isOpen) {
      setIsAccountSignedIn(getDriveSyncStatus().isConnected);
      const state = getStudyBuddyState();
      setBuddyState(state);

      const hasBuddy = state.connectedBuddies.length > 0;

      // Handle step / tab overrides
      if (initialStep === 'enter_code' || initialTab === 'enter_code') {
        setActiveTab('enter_code');
        setViewMode('connect');
      } else if (initialStep === 'invite_created' || initialTab === 'invite') {
        setActiveTab('invite');
        setViewMode('connect');
      } else if (initialMode) {
        setViewMode(initialMode);
      } else {
        setViewMode(hasBuddy ? 'active' : 'connect');
      }

      setErrorMessage(null);
      setToastMessage(null);
      setCelebrateStreak(false);
    }
  }, [isOpen, initialMode, initialTab, initialStep]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const currentBuddy: ConnectedBuddy | undefined = buddyState.connectedBuddies[0];

  // 1. Copy Code
  const handleCopyCode = async () => {
    triggerHaptic('short');
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(buddyState.myBuddyCode);
        setCopiedCode(true);
        showToast('Invite code copied to clipboard!');
        setTimeout(() => setCopiedCode(false), 2500);
      }
    } catch {
      showToast('Invite code: ' + buddyState.myBuddyCode);
    }
  };

  // 2. Share Code
  const handleShareCode = async () => {
    triggerHaptic('short');
    const text = `Join me on EduTrack as a Study Buddy! My invite code is: ${buddyState.myBuddyCode}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'EduTrack Study Buddy',
          text,
          url: window.location.href,
        });
        return;
      } catch (_) {}
    }
    handleCopyCode();
  };

  // 3. Connect Buddy Form Submit
  const handleConnectBuddy = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanCode = inputCode.trim().toUpperCase();
    if (!cleanCode) {
      setErrorMessage('Please enter a 6-character buddy code.');
      return;
    }
    if (cleanCode === buddyState.myBuddyCode.toUpperCase()) {
      setErrorMessage("You can't enter your own buddy code.");
      return;
    }

    triggerHaptic('medium');
    const buddyName = inputName.trim() || 'Study Buddy';
    const newBuddy = connectBuddy(cleanCode, buddyName);

    const updated = getStudyBuddyState();
    setBuddyState(updated);
    setViewMode('active');
    setInputCode('');
    setInputName('');

    triggerHaptic('success');
    confetti({
      particleCount: 70,
      spread: 75,
      origin: { y: 0.6 },
      colors: ['#4f46e5', '#10b981', '#f59e0b', '#ec4899'],
    });

    onPairedSuccess?.(newBuddy.name);
    showToast(`Connected with ${newBuddy.name}!`);
  };

  // 4. Try Demo Buddy (Rohan - CSE1012)
  const handleTryDemoBuddy = () => {
    triggerHaptic('success');
    const demo = connectDemoBuddy();
    const updated = getStudyBuddyState();
    setBuddyState(updated);
    setViewMode('active');

    confetti({
      particleCount: 80,
      spread: 80,
      origin: { y: 0.6 },
      colors: ['#4f46e5', '#10b981', '#f59e0b', '#3b82f6'],
    });

    onPairedSuccess?.(demo.name);
    showToast('Rohan Sharma connected as your Demo Study Buddy!');
  };

  // 5. Toggle Goal Checkbox
  const handleToggleGoal = (goalId: string, forWhom: 'you' | 'buddy') => {
    triggerHaptic('short');
    const result = toggleSharedGoal(goalId, forWhom);
    setBuddyState({ ...result.state });

    if (result.streakIncremented) {
      setCelebrateStreak(true);
      triggerHaptic('success');
      confetti({
        particleCount: 100,
        spread: 90,
        origin: { y: 0.5 },
      });
      showToast('Both completed all daily goals! Streak incremented!');
    }
  };

  // 6. Add Shared Goal
  const handleAddGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGoalTitle.trim()) return;
    triggerHaptic('short');

    const updated = addSharedGoal(newGoalTitle.trim(), 'You', 'Today');
    setBuddyState({ ...updated });
    setNewGoalTitle('');
    setIsAddingGoal(false);
    showToast('Shared goal added for today!');
  };

  // 7. Nudge Buddy
  const handleNudge = () => {
    if (!currentBuddy) return;
    triggerHaptic('medium');
    nudgeBuddy(currentBuddy.name);
    showToast(`Nudge sent to ${currentBuddy.name}: "Time to study!"`);
  };

  // 8. Unlink Buddy
  const handleUnlink = () => {
    if (!currentBuddy) return;
    if (window.confirm(`Are you sure you want to unlink from ${currentBuddy.name}?`)) {
      triggerHaptic('medium');
      const updated = unlinkBuddy(currentBuddy.id);
      setBuddyState({ ...updated });
      setViewMode('connect');
      showToast('Buddy unlinked.');
    }
  };

  // Calculate Progress Percentages
  const goals = buddyState.sharedGoals;
  const totalGoalsCount = goals.length || 1;
  const yourCompletedCount = goals.filter((g) => g.completedByYou).length;
  const buddyCompletedCount = goals.filter((g) => g.completedByBuddy).length;
  const yourPercent = Math.round((yourCompletedCount / totalGoalsCount) * 100);
  const buddyPercent = Math.round((buddyCompletedCount / totalGoalsCount) * 100);

  return (
    <EduModal
      isOpen={isOpen}
      onClose={onClose}
      title={viewMode === 'active' && currentBuddy ? `Study Buddy · ${currentBuddy.name}` : 'Study Buddy'}
      subtitle={viewMode === 'active' ? 'Sync daily goals, compare streaks, and study together' : 'Pair up to stay accountable and double your study consistency'}
      maxWidth="md"
    >
      <div className="space-y-4">
        {/* Toast feedback */}
        {toastMessage && (
          <div className="p-3 rounded-xl bg-indigo-600 text-white text-xs font-semibold shadow-md animate-fade-in flex items-center justify-between">
            <span>{toastMessage}</span>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              className="p-1 hover:bg-white/20 rounded-md"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Error banner */}
        {errorMessage && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODE B: ACTIVE STUDY BUDDY DASHBOARD
        ══════════════════════════════════════════════════════════════ */}
        {viewMode === 'active' && currentBuddy && (
          <div className="space-y-4">
            {/* Streak & Celebratory Banner */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-orange-500/15 to-red-500/15 border border-amber-500/30 shadow-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                  <Flame className="w-7 h-7 fill-white stroke-[1.5]" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                      Shared Streak
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-[var(--ink)] flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-amber-500 fill-amber-500 inline shrink-0" />
                    <span>{currentBuddy.streak}-Day Study Streak with {currentBuddy.name}</span>
                  </h3>
                </div>
              </div>

              <div className="text-right shrink-0">
                <button
                  type="button"
                  onClick={handleNudge}
                  className="px-3 py-2 rounded-xl bg-[var(--card)] hover:bg-[var(--card2)] border border-[var(--line)] text-xs font-bold text-[var(--ink)] shadow-xs active:scale-95 transition-all cursor-pointer flex items-center gap-1.5"
                  title="Send friendly nudge"
                >
                  <Bell className="w-3.5 h-3.5 text-indigo-500" />
                  <span>Nudge Buddy</span>
                </button>
              </div>
            </div>

            {/* Streak Incremented Celebration Alert */}
            {celebrateStreak && (
              <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center justify-between animate-bounce">
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Streak incremented! Both completed all goals today!</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCelebrateStreak(false)}
                  className="text-emerald-600 dark:text-emerald-400 p-1 hover:opacity-80 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Side-by-Side Progress Comparison */}
            <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--ink)] uppercase tracking-wider">
                  Today's Goal Progress
                </span>
                <span className="text-[11px] text-[var(--mut)]">
                  Active {currentBuddy.lastActive}
                </span>
              </div>

              {/* Progress 1: You */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--ink)]">
                    You: {yourCompletedCount}/{totalGoalsCount} completed
                  </span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400">
                    {yourPercent}%
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[var(--line)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                    style={{ width: `${yourPercent}%` }}
                  />
                </div>
              </div>

              {/* Progress 2: Buddy */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--ink)]">
                    {currentBuddy.name}: {buddyCompletedCount}/{totalGoalsCount} completed
                  </span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {buddyPercent}%
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-[var(--line)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                    style={{ width: `${buddyPercent}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Shared Daily Goals Checklist */}
            <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h4 className="text-xs font-bold text-[var(--ink)] uppercase tracking-wider">
                    Shared Daily Goals ({goals.length})
                  </h4>
                </div>
                {!isAddingGoal && (
                  <button
                    type="button"
                    onClick={() => setIsAddingGoal(true)}
                    className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Goal</span>
                  </button>
                )}
              </div>

              {/* Quick Add Goal Input */}
              {isAddingGoal && (
                <form onSubmit={handleAddGoalSubmit} className="space-y-2 pt-1 pb-2">
                  <input
                    type="text"
                    value={newGoalTitle}
                    onChange={(e) => setNewGoalTitle(e.target.value)}
                    placeholder="e.g. Finish CSE1012 Module 3 PYQs"
                    autoFocus
                    className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--card2)] border border-[var(--line)] text-[var(--ink)] placeholder-[var(--mut)] focus:outline-none focus:border-indigo-500"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingGoal(false);
                        setNewGoalTitle('');
                      }}
                      className="px-3 py-1.5 text-xs text-[var(--mut)] hover:text-[var(--ink)]"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 text-xs font-bold rounded-xl bg-indigo-600 text-white shadow-xs active:scale-95 transition-all"
                    >
                      Add Goal
                    </button>
                  </div>
                </form>
              )}

              {/* Goals list */}
              {goals.length === 0 ? (
                <div className="p-4 text-center text-xs text-[var(--mut)]">
                  No shared goals for today. Tap "+ Add Goal" above to create one!
                </div>
              ) : (
                <div className="space-y-2">
                  {goals.map((g) => {
                    const bothDone = g.completedByYou && g.completedByBuddy;
                    return (
                      <div
                        key={g.id}
                        className={`p-3 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                          bothDone
                            ? 'bg-emerald-500/10 border-emerald-500/30'
                            : 'bg-[var(--card2)]/50 border-[var(--line)]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-xs font-semibold truncate ${
                              bothDone ? 'text-emerald-700 dark:text-emerald-300 line-through' : 'text-[var(--ink)]'
                            }`}
                          >
                            {g.title}
                          </p>
                          <p className="text-[10px] text-[var(--mut)] mt-0.5">
                            Assigned by {g.assignedBy} · Due {g.dueDate}
                          </p>
                        </div>

                        {/* Two Checkboxes: You & Buddy */}
                        <div className="flex items-center gap-3 shrink-0">
                          {/* You */}
                          <button
                            type="button"
                            onClick={() => handleToggleGoal(g.id, 'you')}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer border ${
                              g.completedByYou
                                ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                                : 'bg-[var(--card)] text-[var(--mut)] border-[var(--line)] hover:text-[var(--ink)]'
                            }`}
                            title="Toggle your completion"
                          >
                            <Check className={`w-3.5 h-3.5 ${g.completedByYou ? 'stroke-[2.5]' : 'opacity-40'}`} />
                            <span>You</span>
                          </button>

                          {/* Buddy */}
                          <button
                            type="button"
                            onClick={() => handleToggleGoal(g.id, 'buddy')}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer border ${
                              g.completedByBuddy
                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                                : 'bg-[var(--card)] text-[var(--mut)] border-[var(--line)] hover:text-[var(--ink)]'
                            }`}
                            title={`Toggle ${currentBuddy.name}'s completion`}
                          >
                            <Check className={`w-3.5 h-3.5 ${g.completedByBuddy ? 'stroke-[2.5]' : 'opacity-40'}`} />
                            <span>{currentBuddy.name.split(' ')[0]}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Bottom Actions: Nudge, Manage / Add Another, Unlink */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setViewMode('connect')}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Manage / Add Another Buddy</span>
              </button>

              <button
                type="button"
                onClick={handleUnlink}
                className="text-xs font-semibold text-rose-500 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <UserX className="w-3.5 h-3.5" />
                <span>Unlink</span>
              </button>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════
            MODE A: CONNECT / INVITE (Tabs: Invite a Friend | Enter Code)
        ══════════════════════════════════════════════════════════════ */}
        {viewMode === 'connect' && !isAccountSignedIn && (
          <InlineSignInCard
            featureName="Study Groups"
            description="Sign in with Google to generate an invite code or join a study buddy group."
            onSignInSuccess={() => {
              setIsAccountSignedIn(getDriveSyncStatus().isConnected);
              showToast('Signed in! Ready to pair with your buddy.');
            }}
          />
        )}

        {viewMode === 'connect' && isAccountSignedIn && (
          <div className="space-y-4">
            {/* If user already has a buddy, allow toggling back to Dashboard */}
            {currentBuddy && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setViewMode('active')}
                  className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <span>← Back to {currentBuddy.name}'s Dashboard</span>
                </button>
              </div>
            )}

            {/* Segmented Mode Selector */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--card2)] border border-[var(--line)]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setActiveTab('invite');
                }}
                className={`py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'invite'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Invite a Friend</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setActiveTab('enter_code');
                }}
                className={`py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === 'enter_code'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Enter Buddy's Code</span>
              </button>
            </div>

            {/* ──────── TAB 1: INVITE A FRIEND ──────── */}
            {activeTab === 'invite' && (
              <div className="space-y-4 text-center py-2">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-[var(--ink)]">
                    Your Personal Buddy Code
                  </h3>
                  <p className="text-xs text-[var(--mut)] max-w-sm mx-auto leading-relaxed">
                    Share this code with your classmate to sync daily goals, compare streaks, and stay accountable.
                  </p>
                </div>

                {/* Big Code Display */}
                <div className="p-4 rounded-2xl bg-[var(--card2)] border border-[var(--line)] text-center">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--mut)] block mb-1">
                    Your Unique Code
                  </span>
                  <div className="font-mono text-3xl font-black tracking-widest text-indigo-600 dark:text-indigo-400 select-all py-1">
                    {buddyState.myBuddyCode}
                  </div>
                  <p className="text-[10px] text-[var(--mut)] mt-1">
                    6-character unambiguous code
                  </p>
                </div>

                {/* Copy & Share Buttons */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="py-2.5 px-3 rounded-xl bg-[var(--card)] hover:bg-[var(--card2)] border border-[var(--line)] text-xs font-bold text-[var(--ink)] shadow-xs active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-500" />
                        <span className="text-emerald-600 dark:text-emerald-400">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copy Code</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleShareCode}
                    className="py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Share Link / Code</span>
                  </button>
                </div>

                {/* 1-Click Demo Buddy for Instant Testing */}
                <div className="pt-3 border-t border-[var(--line)]">
                  <p className="text-[11px] text-[var(--mut)] mb-2">
                    Want to test without a second phone right now?
                  </p>
                  <button
                    type="button"
                    onClick={handleTryDemoBuddy}
                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-pink-500/10 hover:from-indigo-500/20 hover:to-pink-500/20 border border-indigo-500/30 text-xs font-bold text-indigo-700 dark:text-indigo-300 shadow-xs active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-indigo-500" />
                    <span>Try Demo Buddy (Rohan - CSE1012)</span>
                  </button>
                </div>
              </div>
            )}

            {/* ──────── TAB 2: ENTER BUDDY'S CODE ──────── */}
            {activeTab === 'enter_code' && (
              <form onSubmit={handleConnectBuddy} className="space-y-3.5 py-1">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[var(--ink)] block">
                    Enter Buddy's 6-Character Code
                  </label>
                  <input
                    type="text"
                    value={inputCode}
                    onChange={(e) => setInputCode(e.target.value.toUpperCase())}
                    placeholder="e.g. EDU-781A"
                    maxLength={10}
                    className="w-full px-3.5 py-2.5 text-base font-mono tracking-wider rounded-xl bg-[var(--card2)] border border-[var(--line)] text-[var(--ink)] placeholder-[var(--mut)] focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-[var(--ink)] block">
                    Friend's Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={inputName}
                    onChange={(e) => setInputName(e.target.value)}
                    placeholder="e.g. Rohan"
                    className="w-full px-3.5 py-2.5 text-xs rounded-xl bg-[var(--card2)] border border-[var(--line)] text-[var(--ink)] placeholder-[var(--mut)] focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  <span>Connect Buddy</span>
                </button>

                {/* 1-Click Demo Buddy */}
                <div className="pt-3 border-t border-[var(--line)] text-center">
                  <p className="text-[11px] text-[var(--mut)] mb-2">
                    Don't have a friend's code yet?
                  </p>
                  <button
                    type="button"
                    onClick={handleTryDemoBuddy}
                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-pink-500/10 hover:from-indigo-500/20 hover:to-pink-500/20 border border-indigo-500/30 text-xs font-bold text-indigo-700 dark:text-indigo-300 shadow-xs active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-indigo-500" />
                    <span>Try Demo Buddy (Rohan - CSE1012)</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </EduModal>
  );
};

export default StudyBuddyModal;
