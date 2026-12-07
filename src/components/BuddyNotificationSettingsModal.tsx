import React, { useState } from 'react';
import {
  Bell,
  Moon,
  Clock,
  Shield,
  Volume2,
  VolumeX,
  Check,
  X,
  AlertTriangle,
  Flame,
} from 'lucide-react';
import { EduModal } from './ui/EduModal';
import type { BuddyNotificationSettings, BuddyPrivacySettings } from '../types';
import {
  getBuddyNotificationSettings,
  saveBuddyNotificationSettings,
} from '../services/buddyNotificationService';
import {
  getBuddyPrivacySettings,
  saveBuddyPrivacySettings,
} from '../services/pairingService';
import { triggerHaptic } from '../services/soundService';

interface BuddyNotificationSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  buddyName?: string;
  onOpenUnlinkDialog?: () => void;
}

export const BuddyNotificationSettingsModal: React.FC<BuddyNotificationSettingsModalProps> = ({
  isOpen,
  onClose,
  buddyName = 'Study Buddy',
  onOpenUnlinkDialog,
}) => {
  const [settings, setSettings] = useState<BuddyNotificationSettings>(() =>
    getBuddyNotificationSettings()
  );
  const [privacySettings, setPrivacySettings] = useState<BuddyPrivacySettings>(() =>
    getBuddyPrivacySettings()
  );
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Today string YYYY-MM-DD
  const todayStr = (() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  })();

  const isMutedToday = settings.mutedUntilDate === todayStr;

  const handleToggleMuteToday = () => {
    triggerHaptic('medium');
    const newMutedDate = isMutedToday ? null : todayStr;
    const updated = { ...settings, mutedUntilDate: newMutedDate };
    setSettings(updated);
    saveBuddyNotificationSettings(updated);
  };

  const handleSave = () => {
    triggerHaptic('success');
    saveBuddyNotificationSettings(settings);
    saveBuddyPrivacySettings(privacySettings);
    setSaveSuccess(true);
    setTimeout(() => {
      setSaveSuccess(false);
      onClose();
    }, 600);
  };

  return (
    <EduModal
      isOpen={isOpen}
      onClose={onClose}
      title="Study Buddy Notifications"
      maxWidth="md"
    >
      <div className="space-y-4 py-1 text-[var(--ink)]">
        {/* ─────────────────────────────────────────────────────────────
            "MUTE BUDDY FOR TODAY" QUICK TOGGLE
        ───────────────────────────────────────────────────────────── */}
        <div
          onClick={handleToggleMuteToday}
          className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
            isMutedToday
              ? 'bg-[var(--bad)]/10 border-[var(--bad)]/30'
              : 'bg-[var(--card2)] border-[var(--line)] hover:border-[var(--line2)]'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold ${
                isMutedToday
                  ? 'bg-[var(--bad)] text-white'
                  : 'bg-[var(--card)] text-[var(--mut)]'
              }`}
            >
              {isMutedToday ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </div>
            <div>
              <div className="text-xs font-bold text-[var(--ink)]">
                {isMutedToday ? `Muted for Today` : `Mute ${buddyName} for Today`}
              </div>
              <div className="text-[11px] text-[var(--mut)]">
                {isMutedToday
                  ? 'No buddy nudges will disturb you until tomorrow'
                  : 'Temporarily pause nudges and streak warnings for today'}
              </div>
            </div>
          </div>

          <span
            className={`tag text-[10px] py-0.5 px-2.5 rounded-lg font-bold shrink-0 ${
              isMutedToday ? 'danger' : 'neutral'
            }`}
          >
            {isMutedToday ? 'Muted' : 'Active'}
          </span>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            SECTION 1: PERSONAL & BUDDY MASTER TOGGLES
        ───────────────────────────────────────────────────────────── */}
        <div className="space-y-2.5 pt-1">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--mut)]">
            Reminders & Alerts
          </h4>

          {/* Personal Goal Reminders */}
          <div className="p-3 rounded-2xl bg-[var(--card2)] border border-[var(--line)] flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[var(--ink)]">
                Personal Goal Reminders
              </div>
              <div className="text-[11px] text-[var(--mut)]">
                Local alarm at goal's scheduled reminder time
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.personalRemindersEnabled}
                onChange={(e) =>
                  setSettings({ ...settings, personalRemindersEnabled: e.target.checked })
                }
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--primary)]"></div>
            </label>
          </div>

          {/* Buddy Push Notifications Master */}
          <div className="p-3 rounded-2xl bg-[var(--card2)] border border-[var(--line)] flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[var(--ink)]">
                Buddy Push Notifications
              </div>
              <div className="text-[11px] text-[var(--mut)]">
                Receive activity updates and nudges from your buddy
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.buddyPushEnabled}
                onChange={(e) =>
                  setSettings({ ...settings, buddyPushEnabled: e.target.checked })
                }
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--primary)]"></div>
            </label>
          </div>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            SECTION 2: SPECIFIC NOTIFICATION TYPES
        ───────────────────────────────────────────────────────────── */}
        {settings.buddyPushEnabled && (
          <div className="space-y-2 pt-1 animate-fade-in">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--mut)]">
              Notify Me When...
            </h4>

            {/* 1. Goal finished */}
            <label className="p-2.5 rounded-xl bg-[var(--card2)]/70 border border-[var(--line)] flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs text-[var(--ink)]">
                {buddyName} finishes a goal
              </span>
              <input
                type="checkbox"
                checked={settings.notifyGoalFinished}
                onChange={(e) =>
                  setSettings({ ...settings, notifyGoalFinished: e.target.checked })
                }
                className="rounded accent-[var(--primary)] w-4 h-4 cursor-pointer"
              />
            </label>

            {/* 2. Streak waiting */}
            <label className="p-2.5 rounded-xl bg-[var(--card2)]/70 border border-[var(--line)] flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs text-[var(--ink)]">
                {buddyName} is waiting for you to keep the streak
              </span>
              <input
                type="checkbox"
                checked={settings.notifyStreakWaiting}
                onChange={(e) =>
                  setSettings({ ...settings, notifyStreakWaiting: e.target.checked })
                }
                className="rounded accent-[var(--primary)] w-4 h-4 cursor-pointer"
              />
            </label>

            {/* 3. Streak at risk */}
            <label className="p-2.5 rounded-xl bg-[var(--card2)]/70 border border-[var(--line)] flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs text-[var(--ink)]">
                Shared streak is at risk (sent in the evening)
              </span>
              <input
                type="checkbox"
                checked={settings.notifyStreakAtRisk}
                onChange={(e) =>
                  setSettings({ ...settings, notifyStreakAtRisk: e.target.checked })
                }
                className="rounded accent-[var(--primary)] w-4 h-4 cursor-pointer"
              />
            </label>

            {/* 4. Manual nudge */}
            <label className="p-2.5 rounded-xl bg-[var(--card2)]/70 border border-[var(--line)] flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-xs text-[var(--ink)]">
                {buddyName} sends a manual study nudge
              </span>
              <input
                type="checkbox"
                checked={settings.notifyManualNudge}
                onChange={(e) =>
                  setSettings({ ...settings, notifyManualNudge: e.target.checked })
                }
                className="rounded accent-[var(--primary)] w-4 h-4 cursor-pointer"
              />
            </label>
          </div>
        )}

        {/* ─────────────────────────────────────────────────────────────
            SECTION 3: QUIET HOURS & ANTI-SPAM
        ───────────────────────────────────────────────────────────── */}
        <div className="space-y-2.5 pt-1">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--mut)] flex items-center justify-between">
            <span>Quiet Hours & Anti-Spam</span>
            <span className="text-[10px] text-[var(--mut)] font-normal">Max 3/day</span>
          </h4>

          <div className="p-3.5 rounded-2xl bg-[var(--card2)] border border-[var(--line)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Moon className="w-4 h-4 text-indigo-400" />
                <span className="text-xs font-bold text-[var(--ink)]">
                  Enable Quiet Hours
                </span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.quietHoursEnabled}
                  onChange={(e) =>
                    setSettings({ ...settings, quietHoursEnabled: e.target.checked })
                  }
                  className="sr-only peer"
                />
                <div className="w-10 h-5 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--primary)]"></div>
              </label>
            </div>

            {settings.quietHoursEnabled && (
              <div className="grid grid-cols-2 gap-3 pt-1 border-t border-[var(--line)]/60 animate-fade-in">
                <div>
                  <label className="text-[10px] uppercase font-bold text-[var(--mut)] block mb-1">
                    From
                  </label>
                  <input
                    type="time"
                    value={settings.quietHoursStart}
                    onChange={(e) =>
                      setSettings({ ...settings, quietHoursStart: e.target.value })
                    }
                    className="w-full text-xs p-2 rounded-xl bg-[var(--card)] border border-[var(--line)] font-mono text-[var(--ink)]"
                  />
                </div>
                <div>
                  <label className="text-[10px] uppercase font-bold text-[var(--mut)] block mb-1">
                    To
                  </label>
                  <input
                    type="time"
                    value={settings.quietHoursEnd}
                    onChange={(e) =>
                      setSettings({ ...settings, quietHoursEnd: e.target.value })
                    }
                    className="w-full text-xs p-2 rounded-xl bg-[var(--card)] border border-[var(--line)] font-mono text-[var(--ink)]"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            SECTION 4: PRIVACY SETTINGS & DATA SHARING (STEP 8)
        ───────────────────────────────────────────────────────────── */}
        <div className="space-y-2.5 pt-1">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--mut)] flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5 text-[var(--primary)]" />
              Privacy & Shared Data
            </span>
          </h4>

          {/* Toggle 1: Share goal completion and streak */}
          <div className="p-3 rounded-2xl bg-[var(--card2)] border border-[var(--line)] flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[var(--ink)]">
                Share goal completion & streak
              </div>
              <div className="text-[11px] text-[var(--mut)]">
                Allows buddy to see whether you checked off shared goals
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={privacySettings.shareGoalCompletionAndStreak}
                onChange={(e) =>
                  setPrivacySettings({
                    ...privacySettings,
                    shareGoalCompletionAndStreak: e.target.checked,
                  })
                }
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--primary)]"></div>
            </label>
          </div>

          {/* Toggle 2: Share study minutes */}
          <div className="p-3 rounded-2xl bg-[var(--card2)] border border-[var(--line)] flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-[var(--ink)]">
                Share study minutes
              </div>
              <div className="text-[11px] text-[var(--mut)]">
                Display exact minutes spent studying to your buddy (off by default)
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={privacySettings.shareStudyMinutes}
                onChange={(e) =>
                  setPrivacySettings({
                    ...privacySettings,
                    shareStudyMinutes: e.target.checked,
                  })
                }
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-slate-300 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[var(--primary)]"></div>
            </label>
          </div>

          {/* Guaranteed Privacy Box: Never Shared */}
          <div className="p-3 rounded-2xl bg-[var(--primary)]/5 border border-[var(--primary)]/20 space-y-1.5">
            <div className="text-[11px] font-bold text-[var(--primary)] flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" />
              <span>Strict Privacy Guarantee</span>
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--mut)]">
              <strong>Never shared:</strong> marks, grades, attendance records, uploaded files, notes, syllabus progress, and conversations with the AI tutor.
            </p>
          </div>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            SECTION 5: UNLINK BUDDY ACTION (STEP 8)
        ───────────────────────────────────────────────────────────── */}
        {onOpenUnlinkDialog && (
          <div className="pt-2 border-t border-[var(--line)]">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenUnlinkDialog();
              }}
              className="w-full p-3 rounded-2xl border border-[var(--bad)]/30 bg-[var(--bad)]/5 text-[var(--bad)] hover:bg-[var(--bad)]/10 text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>Unlink Study Buddy</span>
            </button>
          </div>
        )}

        {/* ─────────────────────────────────────────────────────────────
            MODAL ACTION BUTTONS
        ───────────────────────────────────────────────────────────── */}
        <div className="flex justify-end gap-2 pt-3 border-t border-[var(--line)]">
          <button
            type="button"
            onClick={onClose}
            className="button secondary px-4 py-2 text-xs font-semibold rounded-xl"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="button primary px-5 py-2 text-xs font-bold rounded-xl flex items-center gap-1.5"
          >
            {saveSuccess ? (
              <>
                <Check className="w-3.5 h-3.5 stroke-[3]" />
                <span>Saved</span>
              </>
            ) : (
              <span>Save Preferences</span>
            )}
          </button>
        </div>
      </div>
    </EduModal>
  );
};
export default BuddyNotificationSettingsModal;
