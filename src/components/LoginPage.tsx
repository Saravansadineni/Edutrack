import React, { useState } from 'react';
import {
  Loader2,
  AlertCircle,
  GraduationCap,
  Cloud,
  RefreshCw,
  UploadCloud,
} from 'lucide-react';
import {
  connectGoogleDrive,
  checkCloudBackupExists,
  restoreFromDrive,
  backupToDrive,
  mergeAppData,
  diagnoseOAuthError,
  markLoginSkipped,
  markLoginPromptShown,
  OAuthDiagnosticsInfo,
} from '../services/driveSyncService';
import { triggerHaptic } from '../services/soundService';

interface LoginPageProps {
  onSignInSuccess: () => void;
  onNotNow: () => void;
  getAllAppData?: () => Record<string, unknown>;
  onDataRestored?: (data: Record<string, unknown>) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  onSignInSuccess,
  onNotNow,
  getAllAppData,
  onDataRestored,
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [errorInfo, setErrorInfo] = useState<OAuthDiagnosticsInfo | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Cloud conflict resolution: If an existing cloud backup is found on first login
  const [cloudPrompt, setCloudPrompt] = useState<{
    show: boolean;
    modifiedTime?: string;
  }>({ show: false });
  const [isResolvingConflict, setIsResolvingConflict] = useState(false);

  const handleSignIn = async () => {
    if (isLoading) return; // Prevent repeated taps while connecting
    setIsLoading(true);
    setErrorMessage(null);
    setErrorInfo(null);
    triggerHaptic('medium');

    try {
      const res = await connectGoogleDrive(undefined, { skipAdultCheck: true });

      if (!res.success) {
        setIsLoading(false);
        const diag = diagnoseOAuthError(res.error || 'Sign in failed');
        setErrorInfo(diag);
        setErrorMessage(res.error || 'Sign in failed');
        triggerHaptic('alarm');
        return;
      }

      // Check if existing cloud backup exists in Google Drive
      const cloudCheck = await checkCloudBackupExists();
      if (cloudCheck.exists) {
        setIsLoading(false);
        setCloudPrompt({
          show: true,
          modifiedTime: cloudCheck.modifiedTime,
        });
        return;
      }

      // No cloud backup yet -> upload initial local data to Drive
      if (getAllAppData) {
        const localData = getAllAppData();
        await backupToDrive(localData).catch(() => {});
      }

      // Mark user choice as made so login page does not reappear
      await markLoginPromptShown();
      setIsLoading(false);
      triggerHaptic('success');
      onSignInSuccess();
    } catch (err: unknown) {
      setIsLoading(false);
      const msg = err instanceof Error ? err.message : String(err);
      const diag = diagnoseOAuthError(msg);
      setErrorInfo(diag);
      setErrorMessage(msg);
      triggerHaptic('alarm');
    }
  };

  const handleRestoreCloud = async () => {
    setIsResolvingConflict(true);
    try {
      const restoreRes = await restoreFromDrive();
      if (restoreRes.success && restoreRes.data) {
        const localData = getAllAppData ? getAllAppData() : {};
        const merged = mergeAppData(localData, restoreRes.data);
        if (onDataRestored) {
          onDataRestored(merged);
        }
      }
      await markLoginPromptShown();
      triggerHaptic('success');
      onSignInSuccess();
    } catch {
      onSignInSuccess();
    } finally {
      setIsResolvingConflict(false);
      setCloudPrompt({ show: false });
    }
  };

  const handleKeepLocal = async () => {
    setIsResolvingConflict(true);
    try {
      if (getAllAppData) {
        const localData = getAllAppData();
        await backupToDrive(localData);
      }
      await markLoginPromptShown();
      triggerHaptic('success');
      onSignInSuccess();
    } catch {
      onSignInSuccess();
    } finally {
      setIsResolvingConflict(false);
      setCloudPrompt({ show: false });
    }
  };

  const handleNotNow = async () => {
    triggerHaptic('short');
    // Persistent guest mode flag: will not show login screen again on app launch
    await markLoginSkipped();
    onNotNow();
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-[#15171C] text-[#F5F7FA] font-sans px-6 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] overflow-y-auto box-border select-none">
      <div className="w-full max-w-sm sm:max-w-md mx-auto my-auto flex flex-col justify-center space-y-8 py-6">

        {/* ── Top section ────────────────────────────────────────────── */}
        <div className="flex flex-col items-center text-center space-y-3">
          {/* EduTrack App Logo */}
          <div className="w-20 h-20 rounded-[26px] bg-gradient-to-tr from-[#1D2128] via-[#252A33] to-[#1D2128] border border-white/10 flex items-center justify-center shadow-2xl p-2.5 overflow-hidden">
            <img
              src="/edutrack-logo.jpg"
              alt="EduTrack Logo"
              className="w-full h-full object-cover rounded-[18px]"
              onError={(e) => {
                (e.currentTarget as HTMLElement).style.display = 'none';
                const fallback = e.currentTarget.parentElement?.querySelector('.logo-fallback');
                if (fallback) (fallback as HTMLElement).style.display = 'flex';
              }}
            />
            <div className="logo-fallback hidden w-full h-full items-center justify-center text-[#8EA6C4]">
              <GraduationCap className="w-10 h-10 stroke-[1.8]" />
            </div>
          </div>

          {/* App Name & Tagline */}
          <div className="space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F7FA] font-sans">
              EduTrack
            </h1>
            <p className="text-xs sm:text-sm text-[#8EA6C4] font-medium tracking-wide">
              Your academics, organised.
            </p>
          </div>
        </div>

        {/* ── Middle section ─────────────────────────────────────────── */}
        {cloudPrompt.show ? (
          <div className="p-6 rounded-[24px] bg-[#1D2128] border border-white/[0.08] shadow-2xl space-y-4 text-left animate-fade-in">
            <div className="flex items-center space-x-2 text-[#8EA6C4]">
              <Cloud className="w-5 h-5" />
              <h3 className="text-sm font-bold text-[#F5F7FA]">Cloud Backup Found</h3>
            </div>
            <p className="text-xs text-[#98A2B3] leading-relaxed">
              We found an existing EduTrack backup on your Google Drive
              {cloudPrompt.modifiedTime
                ? ` (saved ${new Date(cloudPrompt.modifiedTime).toLocaleDateString()})`
                : ''}
              . Choose how to synchronize:
            </p>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={handleRestoreCloud}
                disabled={isResolvingConflict}
                className="w-full h-12 rounded-[16px] bg-[#8EA6C4] hover:bg-[#9eb4cf] active:scale-[0.98] text-[#15171C] text-xs font-semibold flex items-center justify-center space-x-2 shadow-neu-accent transition-all cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${isResolvingConflict ? 'animate-spin' : ''}`} />
                <span>Restore & Merge from Drive</span>
              </button>

              <button
                type="button"
                onClick={handleKeepLocal}
                disabled={isResolvingConflict}
                className="w-full h-12 rounded-[16px] bg-[#252A33] hover:bg-[#2D333E] active:scale-[0.98] border border-white/[0.06] text-[#F5F7FA] text-xs font-medium flex items-center justify-center space-x-2 shadow-neu-btn transition-all cursor-pointer disabled:opacity-50"
              >
                <UploadCloud className="w-4 h-4 text-[#8EA6C4]" />
                <span>Keep Local Data & Overwrite Cloud</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6 sm:p-7 rounded-[24px] bg-[#1D2128] border border-white/[0.06] shadow-2xl text-center space-y-2.5">
            <h2 className="text-lg sm:text-xl font-bold text-[#F5F7FA] tracking-tight">
              Welcome to EduTrack
            </h2>
            <p className="text-xs sm:text-sm text-[#98A2B3] leading-relaxed max-w-xs mx-auto">
              Stay organised, track your progress, and make every study session count.
            </p>
          </div>
        )}

        {/* ── Login section ──────────────────────────────────────────── */}
        {!cloudPrompt.show && (
          <div className="flex flex-col items-center space-y-3 w-full">
            {/* Error Message banner if sign-in fails */}
            {errorMessage && (
              <div className="w-full p-3.5 rounded-[18px] bg-[#D97979]/15 border border-[#D97979]/30 text-left space-y-1.5 animate-fade-in text-xs text-[#D97979]">
                <div className="flex items-center space-x-2 font-semibold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorInfo?.title || 'Sign-In Failed'}</span>
                </div>
                <p className="text-[11px] text-[#F5F7FA]/90 leading-relaxed pl-6">
                  {errorInfo?.explanation || errorMessage}
                </p>
                {errorInfo?.actionSteps && errorInfo.actionSteps.length > 0 && (
                  <ul className="text-[10px] text-[#8EA6C4] pt-1.5 border-t border-[#D97979]/20 font-mono space-y-0.5 list-disc pl-6">
                    {errorInfo.actionSteps.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Prominent button with Google logo: Continue with Google */}
            <button
              type="button"
              onClick={handleSignIn}
              disabled={isLoading}
              className="w-full h-13 min-h-[52px] px-5 rounded-[18px] bg-white hover:bg-[#F0F2F5] active:scale-[0.98] text-[#15171C] font-semibold text-sm flex items-center justify-center space-x-3 shadow-lg transition-all cursor-pointer disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-gray-700" />
                  <span>Signing in with Google...</span>
                </>
              ) : (
                <>
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </>
              )}
            </button>

            {/* Secondary text button: Skip for now */}
            <button
              type="button"
              onClick={handleNotNow}
              disabled={isLoading}
              className="w-full py-3 text-center text-sm font-medium text-[#98A2B3] hover:text-[#F5F7FA] active:scale-[0.98] transition-colors cursor-pointer"
            >
              Skip for now
            </button>
          </div>
        )}

        {/* ── Bottom section ─────────────────────────────────────────── */}
        <div className="text-center pt-2">
          <p className="text-[12px] text-[#98A2B3] font-normal tracking-wide">
            Backups go to your own Google Drive.
          </p>
        </div>

      </div>
    </div>
  );
};
