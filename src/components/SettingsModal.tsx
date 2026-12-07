import React, { useState, useEffect } from 'react';
import {
  Settings,
  Bell,
  Volume2,
  ShieldCheck,
  Key,
  Check,
  Play,
  Trash2,
  Eye,
  EyeOff,
  ExternalLink,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Users,
  ChevronRight,
  Sparkles,
  Cloud,
  Lock,
  RefreshCw,
  LogOut,
  UploadCloud,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { AlarmSettings } from '../types';
import { playAlarmSound, triggerHaptic } from '../services/soundService';
import { clearAllAppData } from '../services/storageService';
import { testGeminiApiKey, GeminiTestResult } from '../services/geminiService';
import {
  getDriveSyncStatus,
  connectGoogleDrive,
  disconnectGoogleDrive,
  deleteCloudAppData,
  backupToDrive,
  restoreFromDrive,
  mergeAppData,
  setIsAdultConfirmed,
  setAutoBackupWifi,
  getCustomBackupPassphrase,
  setCustomBackupPassphrase,
  isCustomPassphraseEnabled,
  DriveSyncStatus,
} from '../services/driveSyncService';
import { resetOnboarding } from './OnboardingFlow';
import { DeveloperDiagnosticsModal } from './DeveloperDiagnosticsModal';
import { PrivacyPolicyModal } from './PrivacyPolicyModal';
import { EduModal } from './ui/EduModal';
import { EduSwitch } from './ui/EduSwitch';
import { EduInput } from './ui/EduInput';

interface SettingsModalProps {
  isOpen: boolean;
  settings: AlarmSettings;
  onSaveSettings: (newSettings: AlarmSettings) => void;
  onClose: () => void;
  onOpenStudyBuddy?: () => void;
  onResetOnboarding?: () => void;
  onSignOut?: () => void;
  getAllAppData?: () => Record<string, unknown>;
  onDataRestored?: (mergedData: Record<string, unknown>) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  settings,
  onSaveSettings,
  onClose,
  onOpenStudyBuddy,
  onResetOnboarding,
  onSignOut,
  getAllAppData,
  onDataRestored,
}) => {
  const [localSettings, setLocalSettings] = useState<AlarmSettings>({ ...settings });
  const [showApiKey, setShowApiKey] = useState(false);
  const [isTestingKey, setIsTestingKey] = useState(false);
  const [keyTestResult, setKeyTestResult] = useState<GeminiTestResult | null>(null);
  const [customMinutesInput, setCustomMinutesInput] = useState<string>(
    [5, 10, 15, 30].includes(settings.leadMinutes) ? '' : String(settings.leadMinutes)
  );
  const [permissionStatus, setPermissionStatus] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [driveStatus, setDriveStatus] = useState<DriveSyncStatus>(() => getDriveSyncStatus());
  const [isDriveConnecting, setIsDriveConnecting] = useState(false);
  const [isDriveSyncing, setIsDriveSyncing] = useState(false);
  const [driveMessage, setDriveMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [isDeletingCloudData, setIsDeletingCloudData] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [customPassphrase, setCustomPassphraseState] = useState(() => getCustomBackupPassphrase() || '');
  const [isPassphraseActive, setIsPassphraseActive] = useState(() => isCustomPassphraseEnabled());
  const [showPassphraseSection, setShowPassphraseSection] = useState(false);
  const [devModeUnlocked, setDevModeUnlocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem('edutrack_dev_mode') === 'true';
    } catch {
      return false;
    }
  });
  const [devTapCount, setDevTapCount] = useState(0);

  // Sync Drive/Account status whenever Settings opens or auth state changes (e.g. token refresh / sign in / sign out)
  useEffect(() => {
    if (isOpen) {
      setDriveStatus(getDriveSyncStatus());
    }
    const handleAuthChanged = () => setDriveStatus(getDriveSyncStatus());
    window.addEventListener('edutrack_auth_changed', handleAuthChanged);
    return () => window.removeEventListener('edutrack_auth_changed', handleAuthChanged);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTestSound = (tone: AlarmSettings['soundTone']) => {
    playAlarmSound(tone, localSettings.volume);
    triggerHaptic('alarm');
  };

  const handleRequestPermission = async () => {
    if (typeof Notification !== 'undefined') {
      const perm = await Notification.requestPermission();
      setPermissionStatus(perm);
      if (perm === 'granted') {
        setLocalSettings((p) => ({ ...p, notificationsEnabled: true }));
      }
    }
  };

  const handleTestKey = async () => {
    const key = localSettings.apiKey ? localSettings.apiKey.trim() : '';
    if (!key) {
      setKeyTestResult({
        success: false,
        message: 'Please paste your Google Gemini API key first.',
      });
      return;
    }
    setIsTestingKey(true);
    setKeyTestResult(null);
    try {
      const res = await testGeminiApiKey(key);
      setKeyTestResult(res);
      if (res.success) {
        // Automatically persist the tested key immediately into settings and localStorage
        const updated = {
          ...localSettings,
          apiKey: key,
        };
        setLocalSettings(updated);
        onSaveSettings(updated);
      }
    } catch (err) {
      setKeyTestResult({
        success: false,
        message: err instanceof Error ? err.message : 'Unknown test error',
      });
    } finally {
      setIsTestingKey(false);
    }
  };

  const handleSave = () => {
    let finalLead = localSettings.leadMinutes;
    if (customMinutesInput && !isNaN(Number(customMinutesInput))) {
      const parsed = Math.max(1, Math.min(180, Number(customMinutesInput)));
      finalLead = parsed;
    }
    onSaveSettings({
      ...localSettings,
      apiKey: localSettings.apiKey ? localSettings.apiKey.trim() : '',
      leadMinutes: finalLead,
      customLeadMinutes: customMinutesInput ? Number(customMinutesInput) : undefined,
    });
    onClose();
  };

  const handleToggleAdult = () => {
    const next = !driveStatus.isAdultConfirmed;
    setIsAdultConfirmed(next);
    setDriveStatus((p) => ({ ...p, isAdultConfirmed: next }));
  };

  const handleConnectAccountOrReconnect = async () => {
    setIsDriveConnecting(true);
    setDriveMessage(null);
    try {
      const res = await connectGoogleDrive(undefined, { skipAdultCheck: true });
      if (res.success) {
        setDriveStatus(getDriveSyncStatus());
        setDriveMessage({
          text: `Signed in as ${res.user?.email || res.user?.name || 'Google User'}.`,
          type: 'success',
        });
      } else {
        setDriveMessage({
          text: res.error || 'Failed to sign in with Google.',
          type: 'error',
        });
      }
    } finally {
      setIsDriveConnecting(false);
    }
  };

  const handleConnectDrive = async () => {
    if (!driveStatus.isAdultConfirmed) {
      setDriveMessage({
        text: 'Please confirm that you are 18 years of age or older before connecting cloud backup.',
        type: 'error',
      });
      return;
    }

    setIsDriveConnecting(true);
    setDriveMessage(null);

    try {
      const res = await connectGoogleDrive();
      if (res.success) {
        setDriveStatus(getDriveSyncStatus());
        setDriveMessage({
          text: `Connected as ${res.user?.email || 'Google User'}. Checking cloud backup...`,
          type: 'success',
        });

        // On first sign-in: check if Drive has existing backup
        try {
          const restoreRes = await restoreFromDrive();
          if (restoreRes.success && restoreRes.data) {
            // Existing cloud backup found!
            if (getAllAppData && onDataRestored) {
              const localData = getAllAppData();
              const hasLocalItems = Object.keys(localData).some(
                (k) => Array.isArray(localData[k]) && (localData[k] as any[]).length > 0
              );

              let shouldMerge = true;
              if (hasLocalItems) {
                shouldMerge = window.confirm(
                  'Existing cloud backup found in Google Drive. Would you like to merge your local data with your cloud backup?'
                );
              }

              if (shouldMerge) {
                const merged = mergeAppData(localData, restoreRes.data);
                onDataRestored(merged);
                await backupToDrive(merged);
                setDriveStatus(getDriveSyncStatus());
                setDriveMessage({
                  text: 'Connected! Safely merged existing Drive backup with local data.',
                  type: 'success',
                });
              } else {
                // User chose not to merge cloud backup: keep local data and upload local to Drive
                await backupToDrive(localData);
                setDriveStatus(getDriveSyncStatus());
                setDriveMessage({
                  text: 'Connected! Kept existing local data and updated Google Drive backup.',
                  type: 'success',
                });
              }
            }
          } else {
            // No backup found yet: upload existing local data to Drive
            if (getAllAppData) {
              const localData = getAllAppData();
              await backupToDrive(localData);
              setDriveStatus(getDriveSyncStatus());
              setDriveMessage({
                text: 'Connected and uploaded initial backup to Google Drive appDataFolder!',
                type: 'success',
              });
            }
          }
        } catch (backupErr: unknown) {
          console.warn('Initial sync warning:', backupErr);
        }
      } else {
        setDriveMessage({
          text: res.error || 'Failed to connect Google Drive.',
          type: 'error',
        });
      }
    } finally {
      setIsDriveConnecting(false);
    }
  };

  const handleBackupNow = async () => {
    if (!getAllAppData) return;
    setIsDriveSyncing(true);
    setDriveMessage(null);
    try {
      const data = getAllAppData();
      const res = await backupToDrive(data);
      if (res.success) {
        setDriveStatus(getDriveSyncStatus());
        setDriveMessage({
          text: 'Backup encrypted & saved to Google Drive appDataFolder!',
          type: 'success',
        });
      } else {
        setDriveMessage({
          text: res.error || 'Backup failed. Please check connection.',
          type: 'error',
        });
      }
    } finally {
      setIsDriveSyncing(false);
    }
  };

  const handleRestoreFromDrive = async () => {
    if (!getAllAppData || !onDataRestored) return;
    if (!window.confirm('Restore from Google Drive? This will safely merge cloud records with your local data.')) {
      return;
    }
    setIsDriveSyncing(true);
    setDriveMessage(null);
    try {
      const res = await restoreFromDrive();
      if (res.success && res.data) {
        const localData = getAllAppData();
        const merged = mergeAppData(localData, res.data);
        onDataRestored(merged);
        setDriveStatus(getDriveSyncStatus());
        setDriveMessage({
          text: 'Cloud backup restored and safely merged with local data!',
          type: 'success',
        });
      } else {
        setDriveMessage({
          text: res.error || 'Restore failed. No backup found in appDataFolder.',
          type: 'error',
        });
      }
    } finally {
      setIsDriveSyncing(false);
    }
  };

  const handleDisconnectDrive = async () => {
    if (window.confirm('Sign out of Google Drive? Your local data will remain intact, and no further cloud backups will occur.')) {
      await disconnectGoogleDrive();
      setDriveStatus(getDriveSyncStatus());
      setDriveMessage({
        text: 'Signed out of Google Drive cloud backup.',
        type: 'success',
      });
      if (onSignOut) {
        onClose();
        onSignOut();
      }
    }
  };

  const handleDeleteCloudData = async () => {
    const confirmed = window.confirm(
      'Are you sure you want to delete your EduTrack cloud backup from your Google Drive?\n\nThis will permanently delete all app data stored in your Google Drive appData folder and sign you out. Your local data on this phone will NOT be deleted.'
    );
    if (!confirmed) return;

    setIsDeletingCloudData(true);
    setDriveMessage(null);
    try {
      const res = await deleteCloudAppData();
      if (res.success) {
        setDriveStatus(getDriveSyncStatus());
        setDriveMessage({
          text: `Cloud data deleted successfully (${res.deletedCount ?? 0} files removed) and signed out.`,
          type: 'success',
        });
        triggerHaptic('success');
        if (onSignOut) {
          onClose();
          onSignOut();
        }
      } else {
        setDriveMessage({
          text: res.error || 'Failed to delete cloud data.',
          type: 'error',
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setDriveMessage({
        text: `Error deleting cloud data: ${msg}`,
        type: 'error',
      });
    } finally {
      setIsDeletingCloudData(false);
    }
  };

  const handleToggleAutoBackup = () => {
    const next = !driveStatus.autoBackupWifi;
    setAutoBackupWifi(next);
    setDriveStatus((p) => ({ ...p, autoBackupWifi: next }));
  };

  return (
    <>
      <EduModal
        isOpen={isOpen}
        onClose={onClose}
        title="EduTrack Settings"
        subtitle="Customize alarms, notifications & AI intelligence"
        icon={<Settings className="w-5 h-5 text-[#8EA6C4]" />}
        maxWidth="md"
      >
      <div className="space-y-5 text-[#F5F7FA]">
        {/* 0. Account & Backup (Unified in one place) */}
        <div className="p-4 rounded-[20px] bg-[#171A20] border border-white/[0.06] shadow-neu-inset space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center space-x-2">
              <UserCheck className="w-4 h-4 text-[#8EA6C4]" />
              <span className="text-sm font-semibold text-[#F5F7FA]">Account &amp; Backup</span>
            </div>
            {driveStatus.isConnected && driveStatus.user ? (
              <span className="text-[11px] font-semibold text-[#7AD9A3] bg-[#193226] px-2.5 py-0.5 rounded-full">
                Signed in
              </span>
            ) : (
              <span className="text-[11px] font-medium text-[#98A2B3] bg-[#252A33] px-2.5 py-0.5 rounded-full">
                Guest mode
              </span>
            )}
          </div>

          {driveStatus.isConnected && driveStatus.user ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#F5F7FA] truncate">
                    {driveStatus.user.name || 'Google User'}
                  </p>
                  <p className="text-xs text-[#98A2B3] truncate">
                    {driveStatus.user.email || driveStatus.user.id}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDisconnectDrive}
                  className="min-h-[44px] px-3 rounded-xl bg-[#252A33] text-[#F5F7FA] text-xs font-medium flex items-center space-x-1.5 shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
              </div>

              {driveStatus.needsReconnect && (
                <div className="p-3 rounded-xl bg-[#382C17] text-[#F5C469] flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2 min-w-0">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span className="text-xs font-medium truncate">Reconnect Google Drive to resume backups.</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleConnectAccountOrReconnect}
                    disabled={isDriveConnecting}
                    className="min-h-[40px] px-3 rounded-xl bg-[#5B8DEF] text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    {isDriveConnecting ? 'Connecting...' : 'Reconnect'}
                  </button>
                </div>
              )}

              <div className="text-xs text-[#98A2B3] flex items-center justify-between py-1.5 border-t border-white/[0.06]">
                <span>Last backed up</span>
                <span className="text-[#F5F7FA] font-mono">
                  {driveStatus.lastBackup
                    ? new Date(driveStatus.lastBackup).toLocaleString()
                    : 'Never'}
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-t border-white/[0.06]">
                <span className="text-xs text-[#F5F7FA]">Auto-backup on Wi-Fi</span>
                <EduSwitch
                  checked={driveStatus.autoBackupWifi}
                  onChange={handleToggleAutoBackup}
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleBackupNow}
                  disabled={isDriveSyncing || isDeletingCloudData}
                  className="min-h-[48px] px-3 rounded-xl bg-[#5B8DEF] text-white text-xs font-semibold flex items-center justify-center space-x-1.5 disabled:opacity-45 cursor-pointer"
                >
                  <UploadCloud className={`w-4 h-4 ${isDriveSyncing ? 'animate-bounce' : ''}`} />
                  <span>{isDriveSyncing ? 'Backing up...' : 'Back up now'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleRestoreFromDrive}
                  disabled={isDriveSyncing || isDeletingCloudData}
                  className="min-h-[48px] px-3 rounded-xl bg-[#252A33] text-[#F5F7FA] text-xs font-medium flex items-center justify-center space-x-1.5 disabled:opacity-45 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 text-[#A8C5FF] ${isDriveSyncing ? 'animate-spin' : ''}`} />
                  <span>Restore</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleDeleteCloudData}
                disabled={isDeletingCloudData || isDriveSyncing}
                className="w-full min-h-[48px] px-3 rounded-xl bg-[#3F1D22] text-[#FCA5A5] text-xs font-semibold flex items-center justify-center space-x-1.5 disabled:opacity-45 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{isDeletingCloudData ? 'Deleting cloud data...' : 'Delete my cloud data'}</span>
              </button>

              {/* Optional Custom Encryption Passphrase */}
              <div className="pt-2 border-t border-white/[0.06] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#98A2B3] flex items-center space-x-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Encryption passphrase</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPassphraseSection(!showPassphraseSection)}
                    className="text-xs text-[#A8C5FF] hover:underline cursor-pointer"
                  >
                    {showPassphraseSection ? 'Hide' : isPassphraseActive ? 'Active' : 'Optional'}
                  </button>
                </div>

                {showPassphraseSection && (
                  <div className="p-3 rounded-xl bg-[#15171C] border border-white/[0.06] space-y-2">
                    <p className="text-[11px] text-[#F5C469] leading-tight">
                      If you set a custom passphrase and forget it, your backup cannot be recovered.
                    </p>
                    <input
                      type="password"
                      placeholder="Enter custom encryption passphrase"
                      value={customPassphrase}
                      onChange={(e) => setCustomPassphraseState(e.target.value)}
                      className="w-full min-h-[44px] px-3 rounded-xl bg-[#1D2128] border border-white/[0.08] text-xs text-[#F5F7FA] focus:outline-none focus:border-[#5B8DEF]"
                    />
                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!customPassphrase.trim()) {
                            alert('Please enter a passphrase.');
                            return;
                          }
                          setCustomBackupPassphrase(customPassphrase.trim());
                          setIsPassphraseActive(true);
                          alert('Custom encryption passphrase enabled.');
                        }}
                        className="min-h-[40px] px-3 rounded-xl bg-[#5B8DEF] text-white text-xs font-semibold cursor-pointer"
                      >
                        Save
                      </button>
                      {isPassphraseActive && (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomBackupPassphrase(null);
                            setCustomPassphraseState('');
                            setIsPassphraseActive(false);
                          }}
                          className="min-h-[40px] px-3 rounded-xl bg-[#252A33] text-[#FCA5A5] text-xs cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="flex items-start space-x-2.5 cursor-pointer text-xs text-[#F5F7FA] select-none">
                <input
                  type="checkbox"
                  checked={driveStatus.isAdultConfirmed}
                  onChange={handleToggleAdult}
                  className="mt-0.5 h-4 w-4 rounded bg-[#15171C] border-white/20 text-[#5B8DEF] focus:ring-0 cursor-pointer"
                />
                <span className="text-xs text-[#98A2B3] leading-relaxed">
                  I confirm that I am 18 years or older to use optional Google Drive backup.
                </span>
              </label>

              <button
                type="button"
                onClick={handleConnectDrive}
                disabled={isDriveConnecting}
                className="w-full min-h-[48px] px-4 rounded-xl bg-white text-[#15171C] font-semibold text-sm flex items-center justify-center space-x-2.5 transition-opacity cursor-pointer disabled:opacity-50"
              >
                {isDriveConnecting ? (
                  <span>Signing in with Google...</span>
                ) : (
                  <>
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                    </svg>
                    <span>Continue with Google</span>
                  </>
                )}
              </button>
            </div>
          )}

          {driveMessage && (
            <div
              className={`p-3 rounded-xl text-xs ${
                driveMessage.type === 'success'
                  ? 'bg-[#193226] text-[#7AD9A3]'
                  : 'bg-[#3F1D22] text-[#FCA5A5]'
              }`}
            >
              {driveMessage.text}
            </div>
          )}

          <p className="text-[11px] text-[#98A2B3] leading-relaxed">
            Backups are AES-256 encrypted on this phone and saved only in your own Google Drive app folder.
          </p>
        </div>

        {/* 1. Master Sound & Alarm Switches */}
        <div className="p-4 rounded-[20px] bg-[#171A20] border border-white/[0.05] shadow-neu-inset space-y-3">
          <EduSwitch
            checked={localSettings.soundEnabled}
            onChange={(checked) => setLocalSettings((p) => ({ ...p, soundEnabled: checked }))}
            label="Alarm Chime Audio"
            description="Play high-priority audible chimes when classes are upcoming"
          />

          <div className="border-t border-white/[0.05] pt-2">
            <EduSwitch
              checked={localSettings.vibrationEnabled}
              onChange={(checked) => setLocalSettings((p) => ({ ...p, vibrationEnabled: checked }))}
              label="Haptic Vibration (Alarms)"
              description="Vibrate device simultaneously when class alarm sounds"
            />
          </div>

          <div className="border-t border-white/[0.05] pt-2">
            <EduSwitch
              checked={localSettings.hapticOnCompletion ?? true}
              onChange={(checked) => setLocalSettings((p) => ({ ...p, hapticOnCompletion: checked }))}
              label="Haptic on Completion"
              description="Short vibration when you complete a task or check off a goal"
            />
          </div>

          <div className="border-t border-white/[0.05] pt-2">
            <EduSwitch
              checked={localSettings.notificationsEnabled}
              onChange={(checked) => setLocalSettings((p) => ({ ...p, notificationsEnabled: checked }))}
              label="System Push Notifications"
              description="Deliver status bar alerts with class room and timing"
            />
          </div>
        </div>

        {/* 1b. Per-type notification toggles */}
        {localSettings.notificationsEnabled && (
          <div className="p-4 rounded-[20px] bg-[#171A20] border border-white/[0.05] shadow-neu-inset space-y-3">
            <p className="text-[11px] font-semibold text-[#8EA6C4] uppercase tracking-wider">Notification types</p>
            {(
              [
                { key: 'class_reminder', label: 'Class reminders', desc: 'Before each class starts' },
                { key: 'assignment_due', label: 'Assignment deadlines', desc: 'When a task is due soon' },
                { key: 'attendance', label: 'Attendance check-in', desc: 'Mark present/absent from notification' },
                { key: 'buddy_nudge', label: 'Study buddy nudges', desc: 'When your buddy sends a nudge' },
                { key: 'streak_risk', label: 'Streak at risk', desc: "When today's streak may break" },
              ] as const
            ).map(({ key, label, desc }) => (
              <div key={key} className="border-t border-white/[0.04] pt-2 first:border-t-0 first:pt-0">
                <EduSwitch
                  checked={(localSettings.notificationTypes?.[key]) ?? true}
                  onChange={(checked) =>
                    setLocalSettings((p) => ({
                      ...p,
                      notificationTypes: {
                        class_reminder: true,
                        assignment_due: true,
                        attendance: true,
                        buddy_nudge: true,
                        streak_risk: true,
                        ...(p.notificationTypes ?? {}),
                        [key]: checked,
                      },
                    }))
                  }
                  label={label}
                  description={desc}
                />
              </div>
            ))}
          </div>
        )}

        {/* 1c. Quiet hours */}
        {localSettings.notificationsEnabled && (
          <div className="space-y-2">
            <label className="text-xs font-semibold text-[#F5F7FA] flex items-center space-x-1.5">
              <Bell className="w-3.5 h-3.5 text-[#8EA6C4]" />
              <span>Quiet Hours</span>
              <span className="ml-auto text-[11px] font-normal text-[#98A2B3]">No notifications between these times</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-[#98A2B3] block mb-1">From</label>
                <input
                  type="time"
                  value={localSettings.quietHoursStart ?? '22:00'}
                  onChange={(e) => setLocalSettings((p) => ({ ...p, quietHoursStart: e.target.value }))}
                  className="w-full px-3 py-2 rounded-[14px] bg-[#171A20] border border-white/[0.06] text-xs text-[#F5F7FA] focus:outline-none focus:border-[#8EA6C4]/60 transition-all"
                />
              </div>
              <div>
                <label className="text-[10px] text-[#98A2B3] block mb-1">Until</label>
                <input
                  type="time"
                  value={localSettings.quietHoursEnd ?? '07:00'}
                  onChange={(e) => setLocalSettings((p) => ({ ...p, quietHoursEnd: e.target.value }))}
                  className="w-full px-3 py-2 rounded-[14px] bg-[#171A20] border border-white/[0.06] text-xs text-[#F5F7FA] focus:outline-none focus:border-[#8EA6C4]/60 transition-all"
                />
              </div>
            </div>
          </div>
        )}


        {/* 2. Pre-Class Reminder Lead Time */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-[#F5F7FA] flex items-center space-x-1.5 font-sans">
              <Bell className="w-3.5 h-3.5 text-[#8EA6C4]" />
              <span>Alarm Trigger Timing</span>
            </label>
            <span className="text-[#8EA6C4] font-mono text-xs font-medium px-2.5 py-1 rounded-full bg-[#171A20] border border-white/[0.05] shadow-neu-inset">
              {customMinutesInput ? `${customMinutesInput}m before` : `${localSettings.leadMinutes}m before`}
            </span>
          </div>

          {/* Quick preset chips */}
          <div className="grid grid-cols-4 gap-2 text-xs">
            {[5, 10, 15, 30].map((mins) => {
              const isActive = !customMinutesInput && localSettings.leadMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    setCustomMinutesInput('');
                    setLocalSettings((p) => ({ ...p, leadMinutes: mins }));
                    triggerHaptic('short');
                  }}
                  className={`py-2.5 rounded-[18px] font-medium transition-all ${
                    isActive
                      ? 'bg-[#8EA6C4] text-[#15171C] shadow-neu-accent font-semibold'
                      : 'bg-[#171A20] text-[#98A2B3] hover:text-[#F5F7FA] hover:bg-[#252A33] border border-white/[0.05] shadow-neu-btn active:shadow-neu-inset'
                  }`}
                >
                  {mins} min
                </button>
              );
            })}
          </div>

          {/* Custom lead minutes input */}
          <div className="pt-1">
            <EduInput
              label="Custom Lead Minutes"
              type="number"
              min={1}
              max={180}
              placeholder="e.g. 7, 20, 45 mins before class"
              value={customMinutesInput}
              onChange={(e) => {
                setCustomMinutesInput(e.target.value);
                const val = Number(e.target.value);
                if (val > 0) {
                  setLocalSettings((p) => ({ ...p, leadMinutes: val }));
                }
              }}
              helperText="Alarm sounds and notifies you exactly this many minutes before class begins."
            />
          </div>
        </div>

        {/* 3. Alarm Chime Tone Picker */}
        <div className="space-y-2.5 pt-2 border-t border-white/[0.05]">
          <label className="text-xs font-semibold text-[#F5F7FA] flex items-center space-x-1.5 font-sans">
            <Volume2 className="w-3.5 h-3.5 text-[#8EA6C4]" />
            <span>Alarm Tone Melody</span>
          </label>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {(
              [
                { id: 'chime', name: 'Melodic Chime' },
                { id: 'bell', name: 'School Bell' },
                { id: 'radar', name: 'Radar Ping' },
                { id: 'digital', name: 'Digital Alarm' },
              ] as const
            ).map((tone) => {
              const isSelected = localSettings.soundTone === tone.id;
              return (
                <div
                  key={tone.id}
                  onClick={() => {
                    setLocalSettings((p) => ({ ...p, soundTone: tone.id }));
                    triggerHaptic('short');
                  }}
                  className={`p-3 rounded-[18px] border text-left font-medium transition-all cursor-pointer flex items-center justify-between select-none ${
                    isSelected
                      ? 'bg-[#1D2128] border-[#8EA6C4] text-[#F5F7FA] shadow-neu-raised ring-1 ring-[#8EA6C4]/40'
                      : 'bg-[#171A20] border-white/[0.05] text-[#98A2B3] hover:text-[#F5F7FA] hover:bg-[#252A33] shadow-neu-btn'
                  }`}
                >
                  <div className="flex items-center space-x-2 min-w-0">
                    <div
                      className={`w-2 h-2 rounded-full ${
                        isSelected ? 'bg-[#8EA6C4]' : 'bg-white/10'
                      }`}
                    />
                    <span className="truncate font-sans font-medium text-xs">{tone.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleTestSound(tone.id);
                    }}
                    className="p-1.5 rounded-[12px] bg-[#171A20] hover:bg-[#252A33] text-[#8EA6C4] border border-white/[0.05] shadow-neu-btn ml-1 shrink-0 transition-all"
                    title="Preview Sound"
                  >
                    <Play className="w-2.5 h-2.5 fill-current" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* 4. Permissions Check */}
        <div className="p-3.5 rounded-[20px] bg-[#171A20] border border-white/[0.05] shadow-neu-inset flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <ShieldCheck className="w-4 h-4 text-[#8EA6C4]" />
            <div>
              <p className="text-xs font-semibold text-[#F5F7FA] font-sans">Android Notification Permission</p>
              <p className="text-[10px] text-[#98A2B3]">Required for lock screen and status bar alarms</p>
            </div>
          </div>
          {permissionStatus === 'granted' ? (
            <span className="text-[10px] font-semibold text-[#86A88D] bg-[#86A88D]/15 px-2.5 py-1 rounded-full border border-[#86A88D]/25">
              Active
            </span>
          ) : (
            <button
              type="button"
              onClick={handleRequestPermission}
              className="text-[10px] font-medium px-3.5 py-1.5 rounded-[14px] bg-[#8EA6C4] hover:bg-[#9eb4cf] text-[#15171C] shadow-neu-accent active:shadow-neu-inset transition-all"
            >
              Enable
            </button>
          )}
        </div>

        {/* 5. Study Buddy & Accountability Partner Entry */}
        {onOpenStudyBuddy && (
          <div className="p-4 rounded-[20px] bg-[#171A20] border border-[#3B5BFF]/30 shadow-neu-inset space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#3B5BFF]/20 text-[#3B5BFF] flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4 stroke-[2.2]" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-semibold text-[#F5F7FA]">Study Buddy & Partner</h4>
                  <p className="text-[11px] text-[#98A2B3] truncate">Shared goals, streaks & live updates</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  onClose();
                  onOpenStudyBuddy();
                }}
                className="px-3.5 py-1.5 rounded-xl bg-[#3B5BFF] hover:bg-[#3452ED] text-white text-xs font-semibold flex items-center space-x-1 transition-all shadow-sm active:scale-95 shrink-0"
              >
                <span>Open</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* 6. Google / Gemini API Key */}
        <div className="space-y-2 pt-2 border-t border-white/[0.05]">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-[#F5F7FA] flex items-center space-x-1.5">
              <Key className="w-3.5 h-3.5 text-[#8EA6C4]" />
              <span>Google Gemini API Key</span>
            </label>
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] text-[#8EA6C4] hover:underline flex items-center space-x-1"
            >
              <span>Get Free Key</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="relative flex items-center">
            <input
              type={showApiKey ? 'text' : 'password'}
              placeholder="Paste your Gemini API key (AIzaSy...)"
              value={localSettings.apiKey || ''}
              onChange={(e) => {
                setLocalSettings((p) => ({ ...p, apiKey: e.target.value }));
                if (keyTestResult) setKeyTestResult(null);
              }}
              className="w-full px-3.5 py-2.5 pr-28 rounded-[18px] bg-[#171A20] border border-white/[0.06] shadow-neu-inset text-xs text-[#F5F7FA] placeholder-[#98A2B3]/50 focus:outline-none focus:border-[#8EA6C4]/60 transition-all"
            />
            <div className="absolute right-2 flex items-center space-x-1">
              <button
                type="button"
                onClick={() => setShowApiKey(!showApiKey)}
                className="p-1.5 text-[#98A2B3] hover:text-[#F5F7FA] rounded-[10px] hover:bg-[#252A33] transition-colors"
                title={showApiKey ? 'Hide key' : 'Show key'}
              >
                {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={handleTestKey}
                disabled={isTestingKey || !localSettings.apiKey?.trim()}
                className="px-2.5 py-1.5 rounded-[14px] bg-[#1D2128] hover:bg-[#252A33] text-[#F5F7FA] text-[11px] font-medium border border-white/[0.06] shadow-neu-btn active:shadow-neu-inset disabled:opacity-40 transition-all flex items-center space-x-1"
              >
                {isTestingKey ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin text-[#8EA6C4]" />
                    <span>Testing...</span>
                  </>
                ) : (
                  <span>Test Key</span>
                )}
              </button>
            </div>
          </div>

          {keyTestResult && (
            <div
              className={`p-3 rounded-[18px] text-xs space-y-1.5 border shadow-neu-raised animate-fade-in ${
                keyTestResult.success
                  ? 'bg-[#86A88D]/15 text-[#86A88D] border-[#86A88D]/25'
                  : 'bg-[#D97979]/15 text-[#D97979] border-[#D97979]/25'
              }`}
            >
              <div className="flex items-start space-x-2">
                {keyTestResult.success ? (
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-[#86A88D]" />
                ) : (
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-[#D97979]" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-semibold leading-snug">{keyTestResult.message}</p>
                  {!keyTestResult.success && keyTestResult.message.includes('429') && (
                    <div className="mt-2 pt-2 border-t border-[#D97979]/20 text-[11px] text-[#F5F7FA] space-y-1">
                      <p className="text-[#98A2B3]">
                        • <strong>Per-minute limit:</strong> Free tier keys reset every 60 seconds. Wait 1 minute and click "Test Key" again.
                      </p>
                      <p className="text-[#98A2B3]">
                        • <strong>Daily quota:</strong> If today's quota is reached, click{' '}
                        <a
                          href="https://aistudio.google.com/app/apikey"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#8EA6C4] underline font-medium hover:text-[#F5F7FA]"
                        >
                          Google AI Studio → Create API Key
                        </a>{' '}
                        in a new Google Cloud project for an instant fresh free tier quota.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <p className="text-[11px] text-[#98A2B3] leading-relaxed">
            Powers timetable OCR scanning (PDF/JPG images), video parsing, and the AI Doubt Assistant.
          </p>

          <div className="p-2.5 rounded-[14px] bg-blue-950/30 border border-blue-900/30 text-[10px] text-blue-200/90 leading-relaxed">
            <strong>Free-Tier Notice:</strong> Google AI Studio free-tier terms state that prompt content may be processed by Google reviewers and used to improve Google products. Your key is stored only on this phone and is never included in Drive backups.
          </div>
        </div>

        {/* Developer Diagnostics (Hidden behind 5-tap version unlock for debug only) */}
        {devModeUnlocked ? (
          <div className="p-3 rounded-[18px] bg-amber-500/10 border border-amber-500/25 flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-amber-300">Developer Diagnostics</p>
                <p className="text-[10px] text-amber-200/70">On-device Google Drive &amp; OAuth tests</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowDiagnostics(true)}
              className="px-3.5 py-1.5 rounded-[12px] bg-amber-400 hover:bg-amber-300 text-black text-xs font-semibold shrink-0"
            >
              Open
            </button>
          </div>
        ) : (
          <div className="text-center pt-1">
            <button
              type="button"
              onClick={() => {
                const next = devTapCount + 1;
                setDevTapCount(next);
                if (next >= 5) {
                  setDevModeUnlocked(true);
                  try { localStorage.setItem('edutrack_dev_mode', 'true'); } catch {}
                }
              }}
              className="text-[11px] text-[#98A2B3]/60 py-1 px-2 cursor-default"
            >
              EduTrack · Local-First Academic Planner
            </button>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-between pt-3 border-t border-white/[0.05] flex-wrap gap-2">
          {/* Danger: Reset all data */}
          <button
            type="button"
            onClick={() => {
              if (window.confirm('This will permanently delete ALL your classes, tasks, notes, groups, account info, and saved API keys from this device. Continue?')) {
                clearAllAppData(false);
                window.location.reload();
              }
            }}
            className="flex items-center space-x-1.5 px-3.5 py-2 rounded-[18px] text-[#D97979] hover:bg-[#D97979]/10 border border-[#D97979]/25 hover:border-[#D97979]/40 text-xs font-medium shadow-neu-btn active:shadow-neu-inset transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Reset Data</span>
          </button>

          <div className="flex items-center space-x-2.5 flex-wrap gap-2">
            {/* Re-run onboarding */}
            {onResetOnboarding && (
              <button
                type="button"
                onClick={() => {
                  resetOnboarding();
                  onClose();
                  onResetOnboarding();
                }}
                className="flex items-center space-x-1.5 px-3.5 py-2 rounded-[18px] text-[#8EA6C4] hover:bg-[#8EA6C4]/10 border border-[#8EA6C4]/25 text-xs font-medium transition-all"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Re-run Setup</span>
              </button>
            )}
            {/* Privacy Policy */}
            <button
              type="button"
              onClick={() => setShowPrivacyModal(true)}
              className="flex items-center space-x-1.5 px-3.5 py-2 rounded-[18px] text-[#8EA6C4] hover:bg-[#8EA6C4]/10 border border-[#8EA6C4]/25 text-xs font-medium transition-all"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Privacy Policy</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-[18px] bg-[#171A20] hover:bg-[#252A33] text-[#98A2B3] hover:text-[#F5F7FA] font-medium text-xs transition-colors border border-white/[0.05] shadow-neu-btn active:shadow-neu-inset"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-5 py-2 rounded-[18px] bg-[#8EA6C4] hover:bg-[#9eb4cf] text-[#15171C] font-semibold text-xs flex items-center space-x-1.5 shadow-neu-accent active:shadow-neu-inset active:scale-[0.98] transition-all"
            >
              <Check className="w-4 h-4" />
              <span>Save Preferences</span>
            </button>
          </div>
        </div>
      </div>
    </EduModal>

    <DeveloperDiagnosticsModal
      isOpen={showDiagnostics}
      onClose={() => setShowDiagnostics(false)}
      getAllAppData={getAllAppData}
    />

    <PrivacyPolicyModal
      isOpen={showPrivacyModal}
      onClose={() => setShowPrivacyModal(false)}
    />
  </>
  );
};
