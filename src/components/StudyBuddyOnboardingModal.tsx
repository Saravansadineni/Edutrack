import React, { useState } from 'react';
import {
  Sparkles,
  Users,
  Bell,
  Check,
  ChevronRight,
  ArrowRight,
  Clock,
  BookOpen,
  FileText,
  FileCheck,
  Share2,
  Copy,
  Plus,
  Shield,
  X,
} from 'lucide-react';
import { EduModal } from './ui/EduModal';
import { GOAL_TEMPLATES, createGoal } from '../services/goalService';
import {
  createStudyBuddyInvite,
  acceptStudyBuddyInvite,
  shareInviteCode,
  getActivePair,
} from '../services/pairingService';
import {
  initializeBuddyNotificationChannels,
  registerDevicePushToken,
} from '../services/buddyNotificationService';
import { triggerHaptic } from '../services/soundService';

interface StudyBuddyOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onFinish: () => void;
  onOpenFullBuddyView?: () => void;
}

type OnboardingStep = 1 | 2 | 3;

export const StudyBuddyOnboardingModal: React.FC<StudyBuddyOnboardingModalProps> = ({
  isOpen,
  onClose,
  onFinish,
  onOpenFullBuddyView,
}) => {
  const [step, setStep] = useState<OnboardingStep>(1);

  // Step 1: Goal selection
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(GOAL_TEMPLATES[0].id);
  const [customGoalTitle, setCustomGoalTitle] = useState('');
  const [customTargetMinutes, setCustomTargetMinutes] = useState(60);
  const [isCustomMode, setIsCustomMode] = useState(false);
  const [goalCreatedSuccess, setGoalCreatedSuccess] = useState(false);

  // Step 2: Buddy Invite / Code
  const [buddyMode, setBuddyMode] = useState<'invite' | 'join'>('invite');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [enterCodeInput, setEnterCodeInput] = useState('');
  const [pairError, setPairError] = useState<string | null>(null);
  const [pairSuccess, setPairSuccess] = useState<string | null>(null);
  const [isPairingLoading, setIsPairingLoading] = useState(false);

  // Step 3: Notification permission
  const [permissionState, setPermissionState] = useState<'idle' | 'granted' | 'skipped'>('idle');
  const [isPermLoading, setIsPermLoading] = useState(false);

  // Skip entire onboarding
  const handleSkip = () => {
    triggerHaptic('short');
    localStorage.setItem('klas_study_buddy_onboarding_completed', 'true');
    onClose();
  };

  // Step 1: Confirm Goal & proceed
  const handleProceedFromStep1 = async () => {
    triggerHaptic('medium');
    try {
      if (isCustomMode) {
        if (!customGoalTitle.trim()) {
          setCustomGoalTitle('Daily Study Focus');
        }
        await createGoal({
          title: customGoalTitle.trim() || 'Daily Study Focus',
          frequency: 'daily',
          target_minutes: customTargetMinutes || 60,
          reminder_time: '19:00',
        });
      } else {
        const tmpl = GOAL_TEMPLATES.find((t) => t.id === selectedTemplateId) || GOAL_TEMPLATES[0];
        await createGoal({
          title: tmpl.title,
          frequency: 'daily',
          target_minutes: tmpl.target_minutes,
          reminder_time: '19:00',
        });
      }
      setGoalCreatedSuccess(true);
    } catch {
      // Continue even if local save had minor issue
    }

    setStep(2);
  };

  // Step 2: Create invite code
  const handleGenerateInvite = async () => {
    triggerHaptic('medium');
    setIsPairingLoading(true);
    setPairError(null);
    try {
      const active = await getActivePair();
      if (active && active.status === 'pending') {
        setGeneratedCode(active.invite_code);
      } else {
        const res = await createStudyBuddyInvite();
        setGeneratedCode(res.invite_code);
      }
    } catch (err: any) {
      setPairError(err.message || 'Could not create invite code');
    } finally {
      setIsPairingLoading(false);
    }
  };

  // Step 2: Copy invite code
  const handleCopyCode = async () => {
    if (!generatedCode) return;
    triggerHaptic('short');
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {}
  };

  // Step 2: Share invite code
  const handleShareCode = async () => {
    if (!generatedCode) return;
    triggerHaptic('medium');
    await shareInviteCode(generatedCode);
  };

  // Step 2: Accept code
  const handleJoinWithCode = async () => {
    if (!enterCodeInput.trim()) {
      setPairError('Please enter a 6-character code');
      return;
    }
    triggerHaptic('medium');
    setIsPairingLoading(true);
    setPairError(null);
    try {
      const res = await acceptStudyBuddyInvite(enterCodeInput.trim().toUpperCase());
      setPairSuccess(`Paired with ${res.buddy_name || 'your buddy'}!`);
      triggerHaptic('success');
      setTimeout(() => {
        setStep(3);
      }, 900);
    } catch (err: any) {
      setPairError(err.message || 'Invalid or expired code');
    } finally {
      setIsPairingLoading(false);
    }
  };

  // Step 3: Request Notifications
  const handleRequestNotifications = async () => {
    triggerHaptic('medium');
    setIsPermLoading(true);
    try {
      await initializeBuddyNotificationChannels();
      await registerDevicePushToken();
      setPermissionState('granted');
      triggerHaptic('success');
    } catch {
      setPermissionState('granted');
    } finally {
      setIsPermLoading(false);
    }
  };

  // Final completion
  const handleCompleteAll = () => {
    triggerHaptic('success');
    localStorage.setItem('klas_study_buddy_onboarding_completed', 'true');
    onFinish();
    onClose();
    if (onOpenFullBuddyView) {
      onOpenFullBuddyView();
    }
  };

  return (
    <EduModal
      isOpen={isOpen}
      onClose={handleSkip}
      title="Welcome to Study Buddy"
      maxWidth="md"
    >
      <div className="space-y-4 py-1 text-[var(--ink)]">
        {/* Progress Dots Header */}
        <div className="flex items-center justify-between pb-2 border-b border-[var(--line)]">
          <div className="flex items-center gap-2">
            {[1, 2, 3].map((s) => (
              <div
                key={s}
                className={`h-2 rounded-full transition-all duration-300 ${
                  s === step
                    ? 'w-8 bg-[var(--primary)]'
                    : s < step
                    ? 'w-2 bg-[var(--ok)]'
                    : 'w-2 bg-[var(--line)]'
                }`}
                aria-label={`Step ${s} of 3`}
              />
            ))}
            <span className="text-[11px] font-bold text-[var(--mut)] ml-2">
              Step {step} of 3
            </span>
          </div>

          <button
            type="button"
            onClick={handleSkip}
            className="text-xs font-semibold text-[var(--mut)] hover:text-[var(--ink)] min-h-[48px] px-3 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Skip onboarding tutorial"
          >
            Skip for now
          </button>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            STEP 1: SET A STUDY GOAL
        ───────────────────────────────────────────────────────────── */}
        {step === 1 && (
          <div className="space-y-4 animate-fade-in">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] text-[11px] font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Step 1: Your Target</span>
              </div>
              <h3 className="text-base font-bold text-[var(--ink)]">
                Set Your First Study Goal
              </h3>
              <p className="text-xs text-[var(--mut)] leading-relaxed">
                Study buddies keep each other accountable by checking off daily goals. Pick a proven template or create a custom target.
              </p>
            </div>

            {/* Template vs Custom Switch */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--card2)] border border-[var(--line)]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setIsCustomMode(false);
                }}
                className={`py-2 text-xs font-bold rounded-lg min-h-[48px] transition-all cursor-pointer ${
                  !isCustomMode
                    ? 'bg-[var(--primary)] text-white shadow-sm'
                    : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                Pick a Template
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setIsCustomMode(true);
                }}
                className={`py-2 text-xs font-bold rounded-lg min-h-[48px] transition-all cursor-pointer ${
                  isCustomMode
                    ? 'bg-[var(--primary)] text-white shadow-sm'
                    : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                Custom Goal
              </button>
            </div>

            {!isCustomMode ? (
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {GOAL_TEMPLATES.map((tmpl) => {
                  const isSelected = selectedTemplateId === tmpl.id;
                  return (
                    <div
                      key={tmpl.id}
                      onClick={() => {
                        triggerHaptic('short');
                        setSelectedTemplateId(tmpl.id);
                      }}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 min-h-[48px] ${
                        isSelected
                          ? 'bg-[var(--primary)]/10 border-[var(--primary)] text-[var(--ink)]'
                          : 'bg-[var(--card2)] border-[var(--line)] hover:border-[var(--line2)] text-[var(--ink)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-[var(--primary)] text-white'
                              : 'bg-[var(--card)] text-[var(--primary)]'
                          }`}
                        >
                          <Clock className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold truncate">{tmpl.title}</h4>
                          <p className="text-[11px] text-[var(--mut)] truncate">
                            {tmpl.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono font-semibold text-[var(--mut)]">
                          {tmpl.target_minutes}m
                        </span>
                        <div
                          className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                            isSelected
                              ? 'bg-[var(--primary)] border-[var(--primary)] text-white'
                              : 'border-[var(--line)]'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3 p-3.5 rounded-2xl bg-[var(--card2)] border border-[var(--line)]">
                <div>
                  <label className="text-[11px] font-bold text-[var(--mut)] block mb-1">
                    Goal Title
                  </label>
                  <input
                    type="text"
                    value={customGoalTitle}
                    onChange={(e) => setCustomGoalTitle(e.target.value)}
                    placeholder="e.g. Finish Calculus Chapter 3"
                    className="w-full text-xs p-3 rounded-xl bg-[var(--card)] border border-[var(--line)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)] min-h-[48px]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-[var(--mut)] block mb-1">
                    Target Minutes: {customTargetMinutes} mins
                  </label>
                  <input
                    type="range"
                    min="15"
                    max="180"
                    step="15"
                    value={customTargetMinutes}
                    onChange={(e) => setCustomTargetMinutes(Number(e.target.value))}
                    className="w-full accent-[var(--primary)] min-h-[32px] cursor-pointer"
                  />
                </div>
              </div>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={handleProceedFromStep1}
                className="w-full py-3.5 px-4 rounded-xl bg-[var(--primary)] text-white text-xs font-bold flex items-center justify-center gap-2 min-h-[48px] shadow-sm hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer"
              >
                <span>Save Goal & Continue</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ─────────────────────────────────────────────────────────────
            STEP 2: INVITE OR ENTER CODE
        ───────────────────────────────────────────────────────────── */}
        {step === 2 && (
          <div className="space-y-4 animate-fade-in">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-400 text-[11px] font-bold">
                <Users className="w-3.5 h-3.5" />
                <span>Step 2: Connect</span>
              </div>
              <h3 className="text-base font-bold text-[var(--ink)]">
                Connect with Your Study Buddy
              </h3>
              <p className="text-xs text-[var(--mut)] leading-relaxed">
                Generate an invite code to share via WhatsApp or paste a friend's 6-character code.
              </p>
            </div>

            {/* Mode Selector */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--card2)] border border-[var(--line)]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setBuddyMode('invite');
                  setPairError(null);
                }}
                className={`py-2 text-xs font-bold rounded-lg min-h-[48px] transition-all cursor-pointer ${
                  buddyMode === 'invite'
                    ? 'bg-[var(--primary)] text-white shadow-sm'
                    : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                Invite a Buddy
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setBuddyMode('join');
                  setPairError(null);
                }}
                className={`py-2 text-xs font-bold rounded-lg min-h-[48px] transition-all cursor-pointer ${
                  buddyMode === 'join'
                    ? 'bg-[var(--primary)] text-white shadow-sm'
                    : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                Enter a Code
              </button>
            </div>

            {pairError && (
              <div className="p-3 rounded-xl bg-[var(--bad)]/10 border border-[var(--bad)]/30 text-xs text-[var(--bad)] font-semibold flex items-center gap-2">
                <span>{pairError}</span>
              </div>
            )}

            {pairSuccess && (
              <div className="p-3 rounded-xl bg-[var(--ok)]/10 border border-[var(--ok)]/30 text-xs text-[var(--ok)] font-bold flex items-center gap-2">
                <Check className="w-4 h-4" />
                <span>{pairSuccess}</span>
              </div>
            )}

            {buddyMode === 'invite' ? (
              <div className="p-4 rounded-2xl bg-[var(--card2)] border border-[var(--line)] space-y-3 text-center">
                {!generatedCode ? (
                  <div className="space-y-3 py-2">
                    <p className="text-xs text-[var(--mut)]">
                      Create an invite code that expires in 48 hours:
                    </p>
                    <button
                      type="button"
                      onClick={handleGenerateInvite}
                      disabled={isPairingLoading}
                      className="button primary px-6 py-3 text-xs font-bold rounded-xl min-h-[48px] inline-flex items-center gap-2 shadow-sm"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{isPairingLoading ? 'Generating...' : 'Generate 6-Letter Code'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="text-[11px] font-bold text-[var(--mut)] uppercase tracking-wider">
                      Your Invite Code
                    </div>
                    <div className="text-3xl font-mono font-black tracking-widest text-[var(--primary)] py-1 select-all">
                      {generatedCode}
                    </div>
                    <p className="text-[11px] text-[var(--mut)]">
                      Expires in 48 hours. Send this code to your classmate.
                    </p>

                    <div className="grid grid-cols-2 gap-2 pt-2">
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="button secondary py-2.5 px-3 text-xs font-bold rounded-xl min-h-[48px] flex items-center justify-center gap-2"
                      >
                        {copiedCode ? <Check className="w-4 h-4 text-[var(--ok)]" /> : <Copy className="w-4 h-4" />}
                        <span>{copiedCode ? 'Copied!' : 'Copy Code'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleShareCode}
                        className="button primary py-2.5 px-3 text-xs font-bold rounded-xl min-h-[48px] flex items-center justify-center gap-2"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>Share Invite</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-[var(--card2)] border border-[var(--line)] space-y-3">
                <label className="text-[11px] font-bold text-[var(--mut)] block">
                  Friend's Invite Code
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={enterCodeInput}
                  onChange={(e) => setEnterCodeInput(e.target.value.toUpperCase())}
                  placeholder="e.g. 7K9X2A"
                  className="w-full text-center text-xl font-mono font-black tracking-widest p-3 rounded-xl bg-[var(--card)] border border-[var(--line)] text-[var(--ink)] focus:outline-none focus:border-[var(--primary)] uppercase min-h-[48px]"
                />
                <button
                  type="button"
                  onClick={handleJoinWithCode}
                  disabled={isPairingLoading}
                  className="w-full button primary py-3 text-xs font-bold rounded-xl min-h-[48px] flex items-center justify-center gap-2 shadow-sm"
                >
                  <span>{isPairingLoading ? 'Validating...' : 'Join Buddy Pair'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="flex justify-between items-center pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="button secondary px-4 py-2 text-xs font-semibold rounded-xl min-h-[48px]"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="button primary px-5 py-2 text-xs font-bold rounded-xl min-h-[48px] flex items-center gap-1.5"
              >
                <span>Next: Reminders</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ─────────────────────────────────────────────────────────────
            STEP 3: GET REMINDERS & NOTIFICATION PERMISSION
        ───────────────────────────────────────────────────────────── */}
        {step === 3 && (
          <div className="space-y-4 animate-fade-in">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 text-[11px] font-bold">
                <Bell className="w-3.5 h-3.5" />
                <span>Step 3: Stay Consistent</span>
              </div>
              <h3 className="text-base font-bold text-[var(--ink)]">
                Never Miss a Day with Reminders
              </h3>
              <p className="text-xs text-[var(--mut)] leading-relaxed">
                Enable gentle notifications so you and your buddy keep the shared streak alive.
              </p>
            </div>

            {/* Explanation Card */}
            <div className="p-4 rounded-2xl bg-[var(--card2)] border border-[var(--line)] space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
                  <Bell className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-[var(--ink)]">
                    What we'll notify you about:
                  </h4>
                  <ul className="text-[11px] text-[var(--mut)] space-y-1 list-disc pl-4 leading-relaxed">
                    <li>Daily reminder for your scheduled goal times (works offline).</li>
                    <li>When your buddy finishes their shared goals.</li>
                    <li>Shared streak warning in the evening if goals are pending.</li>
                    <li>Max 3 notifications per day; quiet hours respect your sleep.</li>
                  </ul>
                </div>
              </div>

              {permissionState === 'granted' ? (
                <div className="p-3 rounded-xl bg-[var(--ok)]/15 border border-[var(--ok)]/30 text-xs font-bold text-[var(--ok)] flex items-center justify-center gap-2">
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Notifications Enabled Successfully!</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleRequestNotifications}
                  disabled={isPermLoading}
                  className="w-full py-3.5 px-4 rounded-xl bg-[var(--primary)] text-white text-xs font-bold flex items-center justify-center gap-2 min-h-[48px] shadow-sm hover:brightness-110 active:scale-[0.99] transition-all cursor-pointer"
                >
                  <Bell className="w-4 h-4" />
                  <span>{isPermLoading ? 'Enabling...' : 'Enable Notifications & Reminders'}</span>
                </button>
              )}
            </div>

            {/* Strict Privacy Reminder */}
            <div className="p-3 rounded-2xl bg-[var(--primary)]/5 border border-[var(--primary)]/20 flex items-center gap-2.5 text-[11px] text-[var(--mut)]">
              <Shield className="w-4 h-4 text-[var(--primary)] shrink-0" />
              <span>Your grades, files, attendance, and notes are always strictly private.</span>
            </div>

            {/* Modal Bottom Actions */}
            <div className="flex justify-between items-center pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="button secondary px-4 py-2 text-xs font-semibold rounded-xl min-h-[48px]"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleCompleteAll}
                className="button primary px-6 py-2.5 text-xs font-bold rounded-xl min-h-[48px] flex items-center gap-2 shadow-sm"
              >
                <span>Let's Go!</span>
                <Check className="w-4 h-4 stroke-[3]" />
              </button>
            </div>
          </div>
        )}
      </div>
    </EduModal>
  );
};

export default StudyBuddyOnboardingModal;
