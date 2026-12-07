import React, { useState, useEffect } from 'react';
import {
  Settings,
  Sun,
  Moon,
  Plus,
  Bell,
  Clock,
  Database,
  X,
  Target,
  Users,
  Play,
  Pause,
  RotateCcw,
  Activity,
  BarChart3,
  Calculator,
} from 'lucide-react';
import { AlarmSettings, TabType } from '../types';
import { triggerHaptic } from '../services/soundService';

interface HeaderProps {
  settings: AlarmSettings;
  isTodayTab?: boolean;
  onOpenSettings: () => void;
  onOpenQuickAction?: () => void;
  onNavigateToAlerts?: () => void;
  onNavigateToSearch?: () => void;
  onNavigateToTab?: (tab: TabType) => void;
  onOpenStudyBuddyModal?: () => void;
  unreadAlertsCount?: number;
  isHubMenuOpen?: boolean;
  onHubMenuOpenChange?: (open: boolean) => void;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  isTodayTab = true,
  onOpenSettings,
  onOpenQuickAction,
  onNavigateToAlerts,
  onNavigateToSearch,
  onNavigateToTab,
  onOpenStudyBuddyModal,
  unreadAlertsCount = 0,
  isHubMenuOpen: externalHubMenuOpen,
  onHubMenuOpenChange,
}) => {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const savedTheme = localStorage.getItem('klas_theme');
      if (savedTheme) return savedTheme === 'dark';
      return true; // Default dark
    }
    return true;
  });

  const [internalHubMenuOpen, setInternalHubMenuOpen] = useState(false);
  const isHubMenuOpen = externalHubMenuOpen !== undefined ? externalHubMenuOpen : internalHubMenuOpen;
  const setHubMenuOpen = (open: boolean) => {
    setInternalHubMenuOpen(open);
    onHubMenuOpenChange?.(open);
  };

  // Pomodoro Focus Timer State inside Academic Suite Drawer
  const [pomodoroSeconds, setPomodoroSeconds] = useState(25 * 60);
  const [isPomodoroRunning, setIsPomodoroRunning] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    if (isPomodoroRunning && pomodoroSeconds > 0) {
      timer = setInterval(() => {
        setPomodoroSeconds((prev) => {
          if (prev <= 1) {
            setIsPomodoroRunning(false);
            triggerHaptic('success');
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isPomodoroRunning, pomodoroSeconds]);

  const formatTimer = (totalSeconds: number) => {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  useEffect(() => {
    const theme = isDark ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    if (isDark) {
      document.documentElement.classList.add('dark');
      document.documentElement.classList.remove('light');
    } else {
      document.documentElement.classList.add('light');
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('klas_theme', theme);
  }, [isDark]);

  return (
    <>
      <header className="sticky top-0 z-30 bg-[var(--bar)] border-b border-[var(--line)] h-16 px-4 pr-[max(1rem,env(safe-area-inset-right))] pl-[max(1rem,env(safe-area-inset-left))] flex items-center justify-between w-full max-w-full box-border">
        {/* Brand */}
        <div className="flex items-center gap-2.5 min-w-0 pr-2">
          <div className="logo mono w-9 h-9 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-[var(--ink)] font-bold flex items-center justify-center shrink-0 text-sm" aria-hidden="true">
            e
          </div>
          <span className="brand font-bold text-base tracking-tight text-[var(--ink)] truncate">
            EduTrack
          </span>
        </div>

        {/* Right Action Controls: Study Buddy, Settings & Quick (+) on Today; clean Theme toggle everywhere */}
        <div className="flex items-center gap-2 shrink-0">
          {isTodayTab && (
            <>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  if (onOpenStudyBuddyModal) {
                    onOpenStudyBuddyModal();
                  } else {
                    onNavigateToTab?.('study-buddy');
                  }
                }}
                title="Study Buddy"
                aria-label="Open Study Buddy"
                className="w-12 h-12 min-w-[48px] min-h-[48px] rounded-xl border border-[var(--line)] bg-[var(--card2)] text-[var(--ink)] flex items-center justify-center transition-all duration-200 active:scale-95 cursor-pointer shrink-0"
              >
                <Users className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  onOpenSettings();
                }}
                title="Settings"
                aria-label="Open Settings"
                className="w-12 h-12 min-w-[48px] min-h-[48px] rounded-xl border border-[var(--line)] bg-[var(--card2)] text-[var(--ink)] flex items-center justify-center transition-all duration-200 active:scale-95 cursor-pointer shrink-0"
              >
                <Settings className="w-5 h-5" />
              </button>

              {onOpenQuickAction && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('short');
                    onOpenQuickAction();
                  }}
                  title="Quick action"
                  aria-label="Quick add"
                  className="w-12 h-12 min-w-[48px] min-h-[48px] rounded-xl bg-[var(--acc)] text-white flex items-center justify-center transition-all duration-200 active:scale-95 cursor-pointer shrink-0"
                >
                  <Plus className="w-5 h-5" />
                </button>
              )}
            </>
          )}

          {!isTodayTab && (
            <button
              id="th"
              type="button"
              onClick={() => {
                triggerHaptic('short');
                setIsDark(!isDark);
              }}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label="Switch theme"
              className="w-12 h-12 min-w-[48px] min-h-[48px] rounded-xl border border-[var(--line)] bg-[var(--card2)] flex items-center justify-center transition-all duration-200 active:scale-95 cursor-pointer shrink-0"
              style={{ color: isDark ? 'var(--amber)' : 'var(--accT)' }}
            >
              {isDark ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
          )}
        </div>
      </header>

      {/* Academic Suite Bottom Sheet Drawer */}
      {isHubMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in font-sans"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              triggerHaptic('short');
              setHubMenuOpen(false);
            }
          }}
        >
          <div
            className="w-full max-w-sm rounded-t-[24px] sm:rounded-[22px] p-4 sm:p-5 space-y-3.5 relative max-h-[88vh] overflow-y-auto scrollbar-none transition-all"
            style={{
              background: 'var(--card)',
              border: '1px solid var(--line)',
              boxShadow: '0 -8px 32px rgba(0,0,0,0.4)',
            }}
          >
            <div className="sm:hidden w-10 h-1 rounded-full mx-auto -mt-1 mb-2 bg-[var(--line)]" />

            {/* Drawer Header */}
            <div className="flex items-center justify-between pb-2 border-b border-[var(--line)]">
              <div>
                <h3 className="font-bold text-sm text-[var(--ink)]">Academic Suite</h3>
                <p className="text-[11px] text-[var(--mut)]">Quick productivity & track tools</p>
              </div>
              <button
                onClick={() => {
                  triggerHaptic('short');
                  setHubMenuOpen(false);
                }}
                className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-[var(--card2)] text-[var(--mut)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1. Interactive Pomodoro Focus Timer Card (25:00) */}
            <div className="p-3 rounded-2xl bg-[var(--card2)]/60 border border-[var(--line)] flex items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-base font-bold text-[var(--ink)] tracking-wider">
                      {formatTimer(pomodoroSeconds)}
                    </span>
                    <span className="text-[10px] text-[var(--mut)] uppercase font-semibold">
                      {isPomodoroRunning ? 'Focusing' : 'Pomodoro'}
                    </span>
                  </div>
                  <p className="text-[10px] text-[var(--mut)]">25-min sprint cycle</p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('short');
                    if (pomodoroSeconds === 0) setPomodoroSeconds(25 * 60);
                    setIsPomodoroRunning(!isPomodoroRunning);
                  }}
                  className="px-2.5 py-1.5 rounded-xl bg-[var(--primary)] text-white text-xs font-semibold flex items-center gap-1 active:scale-95 transition-all cursor-pointer shadow-xs"
                >
                  {isPomodoroRunning ? (
                    <>
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Start</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('short');
                    setIsPomodoroRunning(false);
                    setPomodoroSeconds(25 * 60);
                  }}
                  className="w-8 h-8 rounded-xl bg-[var(--card)] border border-[var(--line)] text-[var(--mut)] hover:text-[var(--ink)] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
                  title="Reset timer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* 2. 2x2 Bento Grid: Grade & Marks, Semester Progress, Daily Goals, Study Buddy */}
            <div className="grid grid-cols-2 gap-2.5 pt-0.5">
              {/* Grade & Marks */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setHubMenuOpen(false);
                  onNavigateToTab?.('marks');
                }}
                className="p-3 rounded-2xl bg-[var(--card2)]/50 hover:bg-[var(--card2)] border border-[var(--line)] text-left flex flex-col justify-between gap-2 active:scale-[0.98] transition-all cursor-pointer"
              >
                <div className="w-8 h-8 rounded-xl bg-[#E5A84B]/10 text-[#E5A84B] flex items-center justify-center shrink-0">
                  <Calculator className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[var(--ink)]">Grade & Marks</p>
                  <p className="text-[10px] text-[var(--mut)] leading-tight mt-0.5">CAT, internals & GPA</p>
                </div>
              </button>

              {/* Semester Progress */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setHubMenuOpen(false);
                  onNavigateToTab?.('progress');
                }}
                className="p-3 rounded-2xl bg-[var(--card2)]/50 hover:bg-[var(--card2)] border border-[var(--line)] text-left flex flex-col justify-between gap-2 active:scale-[0.98] transition-all cursor-pointer"
              >
                <div className="w-8 h-8 rounded-xl bg-[#86A88D]/10 text-[#86A88D] flex items-center justify-center shrink-0">
                  <BarChart3 className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[var(--ink)]">Semester Progress</p>
                  <p className="text-[10px] text-[var(--mut)] leading-tight mt-0.5">Syllabus & credits</p>
                </div>
              </button>

              {/* Daily Goals */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setHubMenuOpen(false);
                  onNavigateToTab?.('goals');
                }}
                className="p-3 rounded-2xl bg-[var(--card2)]/50 hover:bg-[var(--card2)] border border-[var(--line)] text-left flex flex-col justify-between gap-2 active:scale-[0.98] transition-all cursor-pointer"
              >
                <div className="w-8 h-8 rounded-xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[var(--ink)]">Daily Goals</p>
                  <p className="text-[10px] text-[var(--mut)] leading-tight mt-0.5">Daily study targets</p>
                </div>
              </button>

              {/* Study Buddy */}
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setHubMenuOpen(false);
                  if (onOpenStudyBuddyModal) {
                    onOpenStudyBuddyModal();
                  } else {
                    onNavigateToTab?.('study-buddy');
                  }
                }}
                className="p-3 rounded-2xl bg-[var(--card2)]/50 hover:bg-[var(--card2)] border border-[var(--line)] text-left flex flex-col justify-between gap-2 active:scale-[0.98] transition-all cursor-pointer"
              >
                <div className="w-8 h-8 rounded-xl bg-[var(--ok)]/10 text-[var(--ok)] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[var(--ink)]">Study Buddy</p>
                  <p className="text-[10px] text-[var(--mut)] leading-tight mt-0.5">Shared streaks & goals</p>
                </div>
              </button>
            </div>

            {/* Quick Links: Command Center & Alerts */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setHubMenuOpen(false);
                  onNavigateToTab?.('command');
                }}
                className="px-3 py-2 rounded-xl bg-[var(--card2)]/30 hover:bg-[var(--card2)] border border-[var(--line)] flex items-center gap-2 text-left active:scale-[0.99] transition-all cursor-pointer"
              >
                <Activity className="w-4 h-4 text-[#8EA6C4] shrink-0" />
                <span className="text-xs font-semibold text-[var(--ink)] truncate">Command Center</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setHubMenuOpen(false);
                  if (onNavigateToAlerts) onNavigateToAlerts();
                  else onNavigateToTab?.('alerts');
                }}
                className="px-3 py-2 rounded-xl bg-[var(--card2)]/30 hover:bg-[var(--card2)] border border-[var(--line)] flex items-center justify-between text-left active:scale-[0.99] transition-all cursor-pointer"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Bell className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  <span className="text-xs font-semibold text-[var(--ink)] truncate">Alerts</span>
                </div>
                {unreadAlertsCount > 0 && (
                  <span className="n font-mono text-[10px]">
                    {unreadAlertsCount}
                  </span>
                )}
              </button>
            </div>

            {/* 3. 2-Button Footer: Backup & Export and Settings & Notifications */}
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setHubMenuOpen(false);
                  onNavigateToTab?.('backup');
                }}
                className="py-2.5 px-3 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-xs font-semibold text-[var(--ink)] flex items-center justify-center gap-1.5 hover:bg-[var(--line)] active:scale-95 transition-all cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 text-[#8EA6C4]" />
                <span className="truncate">Backup & Export</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setHubMenuOpen(false);
                  onOpenSettings();
                }}
                className="py-2.5 px-3 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-xs font-semibold text-[var(--ink)] flex items-center justify-center gap-1.5 hover:bg-[var(--line)] active:scale-95 transition-all cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-[var(--mut)]" />
                <span className="truncate">Settings & Alerts</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

