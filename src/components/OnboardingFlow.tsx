/**
 * OnboardingFlow — Phase 9
 *
 * First-run onboarding modal. 4 skippable steps:
 *  1. Welcome + name entry
 *  2. Add your courses (timetable)
 *  3. Set a study goal
 *  4. Optional buddy invite
 *
 * Persists completion to localStorage: 'klas_onboarding_completed' = 'true'
 * Can be re-triggered from Settings.
 */

import React, { useState } from 'react';
import {
  BookOpen,
  Target,
  Users,
  ArrowRight,
  ArrowLeft,
  X,
  Sparkles,
  CheckCircle2,
  Clock,
  Calendar,
  Flame,
  Trophy,
  Check,
  Zap,
} from 'lucide-react';
import { triggerHaptic } from '../services/soundService';

const ONBOARDING_KEY = 'klas_onboarding_completed';

export function hasCompletedOnboarding(): boolean {
  return localStorage.getItem(ONBOARDING_KEY) === 'true';
}

export function markOnboardingComplete(): void {
  localStorage.setItem(ONBOARDING_KEY, 'true');
}

export function resetOnboarding(): void {
  localStorage.removeItem(ONBOARDING_KEY);
}

// ── Step definitions ──────────────────────────────────────────────────────────

interface Step {
  id: string;
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  accentColor: string;
}

const STEPS: Step[] = [
  {
    id: 'courses',
    icon: <BookOpen className="w-8 h-8" />,
    title: 'Add your courses',
    subtitle: 'Pick your subjects so EduTrack can track attendance and group your files.',
    accentColor: '#5B8DEF',
  },
  {
    id: 'timetable',
    icon: <Calendar className="w-8 h-8" />,
    title: 'Set your timetable',
    subtitle: 'Add your weekly classes for live class countdowns and common free time.',
    accentColor: '#5B8DEF',
  },
  {
    id: 'signin',
    icon: <Sparkles className="w-8 h-8" />,
    title: 'Optional sign-in',
    subtitle: 'Backups go to your own Google Drive. Every offline feature works without signing in.',
    accentColor: '#5B8DEF',
  },
];

const GOAL_OPTIONS = [
  { label: '30 min / day', value: 30, icon: 'clock' },
  { label: '1 hour / day', value: 60, icon: 'book' },
  { label: '2 hours / day', value: 120, icon: 'flame' },
  { label: '3+ hours / day', value: 180, icon: 'trophy' },
];

// ── Props ─────────────────────────────────────────────────────────────────────

interface OnboardingFlowProps {
  isOpen: boolean;
  onComplete: (data: OnboardingData) => void;
  onSkip: () => void;
  /** Called when user taps "Add courses now" → navigates to timetable */
  onGoToTimetable?: () => void;
  /** Called when user taps "Invite a study buddy" */
  onOpenBuddyModal?: () => void;
}

export interface OnboardingData {
  userName: string;
  dailyGoalMinutes: number;
  wantsBuddy: boolean;
}

// ── Component ─────────────────────────────────────────────────────────────────

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  isOpen,
  onComplete,
  onSkip,
  onGoToTimetable,
  onOpenBuddyModal,
}) => {
  const [step, setStep] = useState(0);
  const [userName, setUserName] = useState('');
  const [selectedGoal, setSelectedGoal] = useState<number>(60);
  const [wantsBuddy, setWantsBuddy] = useState(false);

  if (!isOpen) return null;

  const currentStep = STEPS[step];
  const isFirst = step === 0;
  const isLast = step === STEPS.length - 1;

  const goNext = () => {
    triggerHaptic('short');
    if (isLast) {
      handleFinish();
    } else {
      setStep((s) => s + 1);
    }
  };

  const goPrev = () => {
    triggerHaptic('short');
    setStep((s) => s - 1);
  };

  const handleFinish = () => {
    markOnboardingComplete();
    triggerHaptic('success');
    onComplete({ userName, dailyGoalMinutes: selectedGoal, wantsBuddy });
  };

  const handleSkip = () => {
    markOnboardingComplete();
    triggerHaptic('short');
    onSkip();
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to EduTrack"
    >
      <div className="w-full max-w-md mx-auto bg-[var(--card)] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden">

        {/* ── Progress bar ── */}
        <div className="h-1 bg-[var(--line)]">
          <div
            className="h-full transition-all duration-500 ease-out rounded-full"
            style={{
              width: `${((step + 1) / STEPS.length) * 100}%`,
              backgroundColor: currentStep.accentColor,
            }}
          />
        </div>

        {/* ── Skip button ── */}
        <div className="flex items-center justify-between px-6 pt-5 pb-2">
          <div className="flex gap-1.5">
            {STEPS.map((_, i) => (
              <div
                key={i}
                className="h-1.5 rounded-full transition-all duration-300"
                style={{
                  width: i === step ? 24 : 8,
                  backgroundColor: i <= step ? currentStep.accentColor : 'var(--line)',
                }}
              />
            ))}
          </div>
          <button
            onClick={handleSkip}
            className="flex items-center gap-1 text-xs text-[var(--mut)] hover:text-[var(--ink)] transition-colors px-3 py-1.5 rounded-xl hover:bg-[var(--line)]"
            aria-label="Skip onboarding"
          >
            <X className="w-3.5 h-3.5" />
            Skip
          </button>
        </div>

        {/* ── Step icon ── */}
        <div className="px-6 pb-2 text-center">
          <div
            className="w-20 h-20 rounded-3xl flex items-center justify-center mx-auto mb-5 transition-all duration-500"
            style={{ backgroundColor: `${currentStep.accentColor}18`, color: currentStep.accentColor }}
          >
            {currentStep.icon}
          </div>
          <h2 className="text-xl font-black text-[var(--ink)] mb-2 tracking-tight">
            {currentStep.title}
          </h2>
          <p className="text-sm text-[var(--mut)] leading-relaxed max-w-xs mx-auto">
            {currentStep.subtitle}
          </p>
        </div>

        {/* ── Step-specific content ── */}
        <div className="px-6 pt-2 pb-4 space-y-4">

          {/* Step 0: Add your courses */}
          {step === 0 && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink)] mb-1.5">
                  Your first name (optional)
                </label>
                <input
                  type="text"
                  autoFocus
                  placeholder="Your name or nickname"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  maxLength={40}
                  className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[var(--card2)] border border-[var(--line)] text-[var(--ink)] placeholder-[var(--mut)] text-sm focus:outline-none focus:border-[var(--primary)] transition-colors"
                  onKeyDown={(e) => { if (e.key === 'Enter') goNext(); }}
                />
              </div>
              {onGoToTimetable && (
                <button
                  type="button"
                  onClick={() => {
                    handleFinish();
                    setTimeout(() => onGoToTimetable?.(), 150);
                  }}
                  className="w-full min-h-[48px] py-2.5 rounded-2xl border border-[var(--acc)] text-sm font-semibold text-[var(--accT)] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Add courses now</span>
                </button>
              )}
            </div>
          )}

          {/* Step 1: Set your timetable */}
          {step === 1 && (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-[var(--card2)] border border-[var(--line)] space-y-3">
                {[
                  { time: '09:00', subject: 'Mathematics', room: 'LH-101', color: '#5B8DEF' },
                  { time: '11:00', subject: 'Physics Lab', room: 'Lab-B2', color: '#7AD9A3' },
                  { time: '14:00', subject: 'Data Structures', room: 'LH-203', color: '#A8C5FF' },
                ].map((cls) => (
                  <div key={cls.time} className="flex items-center gap-3">
                    <span className="text-[11px] font-mono text-[var(--mut)] w-12 shrink-0">{cls.time}</span>
                    <div
                      className="w-1 h-8 rounded-full shrink-0"
                      style={{ backgroundColor: cls.color }}
                    />
                    <div>
                      <div className="text-xs font-semibold text-[var(--ink)]">{cls.subject}</div>
                      <div className="text-[10px] text-[var(--mut)]">{cls.room}</div>
                    </div>
                  </div>
                ))}
              </div>
              {onGoToTimetable && (
                <button
                  type="button"
                  onClick={() => {
                    handleFinish();
                    setTimeout(() => onGoToTimetable?.(), 150);
                  }}
                  className="w-full min-h-[48px] py-2.5 rounded-2xl border border-[var(--acc)] text-sm font-semibold text-[var(--accT)] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Calendar className="w-4 h-4" />
                  <span>Set timetable now</span>
                </button>
              )}
            </div>
          )}

          {/* Step 2: Optional sign-in */}
          {step === 2 && (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-[var(--card2)] border border-[var(--line)] space-y-2">
                <p className="text-sm font-semibold text-[var(--ink)]">
                  Backups are optional
                </p>
                <p className="text-xs text-[var(--mut)] leading-relaxed">
                  You can connect your Google Account later in Settings &rarr; Account to save encrypted backups to your own Google Drive.
                </p>
              </div>
              {onOpenBuddyModal && (
                <button
                  type="button"
                  onClick={() => {
                    setWantsBuddy(true);
                    handleFinish();
                  }}
                  className="w-full min-h-[48px] py-2.5 rounded-2xl bg-[var(--card2)] border border-[var(--line)] text-sm font-medium text-[var(--ink)] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Users className="w-4 h-4 text-[var(--accT)]" />
                  <span>Or pair with a Study Buddy</span>
                </button>
              )}
            </div>
          )}

          {/* Legacy unused step 3 removed cleanly */}
          {false && (
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-[var(--card2)] border border-[var(--line)] space-y-3">
                {/* Preview of buddy card */}
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-purple-500/15 text-purple-500 flex items-center justify-center">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
                      <span>Shared streak: 7 days</span>
                      <Flame className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                    </div>
                    <div className="text-[11px] text-[var(--mut)]">Both done today • Last active just now</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div className="p-2 rounded-xl bg-[var(--line)]/50">
                    <div className="font-bold text-[var(--ink)]">You</div>
                    <div className="text-[var(--ok)] flex items-center justify-center gap-1 font-semibold">
                      <span>3/3 done</span>
                      <Check className="w-3 h-3 text-[var(--ok)]" />
                    </div>
                  </div>
                  <div className="flex items-center justify-center">
                    <Zap className="w-5 h-5 text-amber-500 fill-amber-500" />
                  </div>
                  <div className="p-2 rounded-xl bg-[var(--line)]/50">
                    <div className="font-bold text-[var(--ink)]">Riya</div>
                    <div className="text-[var(--ok)] flex items-center justify-center gap-1 font-semibold">
                      <span>3/3 done</span>
                      <Check className="w-3 h-3 text-[var(--ok)]" />
                    </div>
                  </div>
                </div>
              </div>
              {onOpenBuddyModal ? (
                <button
                  onClick={() => {
                    setWantsBuddy(true);
                    handleFinish();
                    setTimeout(() => onOpenBuddyModal?.(), 150);
                  }}
                  className="w-full py-3 rounded-2xl text-sm font-semibold text-white flex items-center justify-center gap-2"
                  style={{ backgroundColor: '#8B5CF6' }}
                >
                  <Users className="w-4 h-4" />
                  Invite a study buddy
                </button>
              ) : null}
              <button
                onClick={goNext}
                className="w-full py-2 rounded-2xl text-xs text-[var(--mut)] hover:text-[var(--ink)] transition-colors"
              >
                Skip for now — I'll do this later
              </button>
            </div>
          )}
        </div>

        {/* ── Navigation (Allow skipping every step) ── */}
        <div className="px-6 pb-8 flex items-center justify-between gap-2">
          {!isFirst ? (
            <button
              type="button"
              onClick={goPrev}
              className="flex items-center gap-1.5 px-4 min-h-[48px] rounded-2xl bg-[var(--card2)] border border-[var(--line)] text-sm text-[var(--mut)] hover:text-[var(--ink)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={goNext}
              className="px-4 min-h-[48px] rounded-2xl bg-[var(--card2)] border border-[var(--line)] text-sm text-[var(--mut)] hover:text-[var(--ink)] transition-colors cursor-pointer"
            >
              Skip step
            </button>
          )}

          <button
            type="button"
            onClick={goNext}
            className="flex-1 flex items-center justify-center gap-2 min-h-[48px] px-4 rounded-2xl text-sm font-bold text-white transition-all active:scale-95 cursor-pointer"
            style={{ backgroundColor: currentStep.accentColor }}
          >
            <span>{isLast ? 'Finish setup' : 'Continue'}</span>
            {isLast ? <CheckCircle2 className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
          </button>

          {!isFirst && !isLast && (
            <button
              type="button"
              onClick={goNext}
              className="px-3 min-h-[48px] rounded-2xl text-xs font-medium text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
            >
              Skip
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
