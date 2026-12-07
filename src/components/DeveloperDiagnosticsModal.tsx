import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  Play,
  CheckCircle2,
  XCircle,
  Copy,
  RefreshCw,
  LogOut,
  FolderSync,
  Key,
  Clock,
  RotateCcw,
  AlertTriangle,
  Database,
  Trash2,
} from 'lucide-react';
import { EduModal } from './ui/EduModal';
import { applyDemoDataset, checkIsDebugBuild } from '../data/demoData';
import { clearAllAppData } from '../services/storageService';
import {
  runSpikeSignIn,
  runSpikeDriveCRUD,
  testSilentTokenRefresh,
  testSignOutAndRestore,
  getEffectiveWebClientId,
  setCustomWebClientId,
  resetCustomWebClientId,
  SpikeStepResult,
  OAuthDiagnosticsInfo,
} from '../services/driveSyncService';

interface DeveloperDiagnosticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  getAllAppData?: () => Record<string, unknown>;
}

export const DeveloperDiagnosticsModal: React.FC<DeveloperDiagnosticsModalProps> = ({
  isOpen,
  onClose,
  getAllAppData,
}) => {
  const [webClientId, setWebClientId] = useState(() => getEffectiveWebClientId());
  const [isClientOverrideOpen, setIsClientOverrideOpen] = useState(false);
  const [isRunningAll, setIsRunningAll] = useState(false);
  const [activeStep, setActiveStep] = useState<string | null>(null);
  const [results, setResults] = useState<SpikeStepResult[]>([]);
  const [latestDiagnostics, setLatestDiagnostics] = useState<OAuthDiagnosticsInfo | null>(null);
  const [copyFeedback, setCopyFeedback] = useState(false);
  const [isDebugBuild, setIsDebugBuild] = useState(false);
  const [isApplyingDemo, setIsApplyingDemo] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    checkIsDebugBuild().then((flag) => {
      if (active) setIsDebugBuild(flag);
    });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const handleLoadDemoData = async () => {
    setIsApplyingDemo(true);
    try {
      await applyDemoDataset();
      window.location.reload();
    } finally {
      setIsApplyingDemo(false);
    }
  };

  const handleClearDemoData = () => {
    clearAllAppData(false);
    window.location.reload();
  };

  // Helper to upsert a step result into state table
  const addOrUpdateResult = (res: SpikeStepResult) => {
    setResults((prev) => {
      const idx = prev.findIndex((r) => r.step === res.step);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = res;
        return next;
      }
      return [...prev, res];
    });
  };

  // Step 1: Sign-in spike
  const handleStep1SignIn = async () => {
    setActiveStep('Step 1: Sign In');
    const res = await runSpikeSignIn(webClientId);
    if (res.diagnostics) {
      setLatestDiagnostics(res.diagnostics);
    } else if (res.success) {
      setLatestDiagnostics(null);
    }
    addOrUpdateResult(res.stepResult);
    setActiveStep(null);
    return res.success;
  };

  // Step 2: Google Drive CRUD on spike_test.json
  const handleStep2DriveCRUD = async () => {
    setActiveStep('Step 2: Drive CRUD');
    const crudResults = await runSpikeDriveCRUD();
    for (const r of crudResults) {
      addOrUpdateResult(r);
    }
    setActiveStep(null);
    return crudResults.every((r) => r.status === 'PASS');
  };

  // Step 3: Token expiry and silent refresh
  const handleStep3TokenRefresh = async () => {
    setActiveStep('Step 3: Token Refresh');
    const res = await testSilentTokenRefresh();
    addOrUpdateResult(res.stepResult);
    setActiveStep(null);
    return res.success;
  };

  // Step 4: Sign-out, re-auth, and restore
  const handleStep4SignOutRestore = async () => {
    setActiveStep('Step 4: Re-Auth & Restore');
    const sample = getAllAppData ? getAllAppData() : { spikeSample: true, ts: Date.now() };
    const res = await testSignOutAndRestore(sample);
    addOrUpdateResult(res.stepResult);
    setActiveStep(null);
    return res.success;
  };

  // Run full suite sequentially
  const handleRunFullSpike = async () => {
    setIsRunningAll(true);
    setResults([]);

    try {
      // 1. Sign In
      const signinOk = await handleStep1SignIn();
      if (!signinOk) {
        setIsRunningAll(false);
        return;
      }

      // 2. Drive CRUD
      await handleStep2DriveCRUD();

      // 3. Token silent refresh
      await handleStep3TokenRefresh();

      // 4. Sign-out and restore
      await handleStep4SignOutRestore();
    } finally {
      setIsRunningAll(false);
      setActiveStep(null);
    }
  };

  const handleSaveClientId = () => {
    setCustomWebClientId(webClientId);
    alert('Web Client ID saved for diagnostics.');
  };

  const handleResetClientId = () => {
    resetCustomWebClientId();
    setWebClientId(getEffectiveWebClientId());
    alert('Reset Web Client ID to default authConfig.');
  };

  const handleCopyResults = () => {
    if (results.length === 0) return;
    const text = [
      '# EduTrack On-Device Drive Spike Results',
      `Date: ${new Date().toISOString()}`,
      `Web Client ID: ${webClientId}`,
      '',
      '| Step | Operation | Target | HTTP Status | Time (ms) | Status | Notes |',
      '| :--- | :--- | :--- | :--- | :--- | :--- | :--- |',
      ...results.map(
        (r) =>
          `| ${r.step} | ${r.operation} | ${r.target} | ${r.httpStatus} | ${r.durationMs}ms | ${r.status} | ${r.details} |`
      ),
    ].join('\n');

    navigator.clipboard?.writeText(text);
    setCopyFeedback(true);
    setTimeout(() => setCopyFeedback(false), 2000);
  };

  return (
    <EduModal
      isOpen={isOpen}
      onClose={onClose}
      title="Developer Spike Diagnostics"
      subtitle="Live on-device Google Drive & OAuth tests (Debug Only)"
      icon={<ShieldAlert className="w-5 h-5 text-amber-400" />}
      maxWidth="lg"
    >
      <div className="space-y-4 text-[#F5F7FA]">
        {/* Notice Banner */}
        <div className="p-3 rounded-[16px] bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300 flex items-start space-x-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
          <div className="space-y-0.5">
            <p className="font-semibold">Live Hardware & Network Testing Mode</p>
            <p className="text-[11px] text-amber-200/80 leading-relaxed">
              These tests execute real HTTP calls from your handset against Google Drive v3 REST API. No tokens are ever displayed or logged.
            </p>
          </div>
        </div>

        {/* Debug-Only Demo Data Loader (Hidden in release builds) */}
        {isDebugBuild && (
          <div className="p-3 bg-[#171A20] border border-[#5B8DEF]/30 rounded-[16px] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#A8C5FF] flex items-center space-x-1.5">
                <Database className="w-3.5 h-3.5" />
                <span>Sample Demo Data (Debug Only)</span>
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#5B8DEF]/15 text-[#A8C5FF]">
                DEBUG
              </span>
            </div>
            <p className="text-[11px] text-[#98A2B3] leading-relaxed">
              Populate synthetic timetable, attendance, tasks, notes, widget data, and study groups for testing or screenshots. Hidden in release APKs.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleLoadDemoData}
                disabled={isApplyingDemo}
                className="py-2 px-3 rounded-[12px] bg-[#5B8DEF] hover:bg-[#4B7CE0] text-white text-xs font-semibold flex items-center justify-center space-x-1.5 disabled:opacity-50"
              >
                <Database className="w-3.5 h-3.5" />
                <span>{isApplyingDemo ? 'Loading...' : 'Load Demo Data'}</span>
              </button>
              <button
                type="button"
                onClick={handleClearDemoData}
                className="py-2 px-3 rounded-[12px] bg-[#3F1D22] hover:bg-[#4F242A] text-[#FCA5A5] text-xs font-semibold flex items-center justify-center space-x-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All Data</span>
              </button>
            </div>
          </div>
        )}

        {/* Developer Client ID Override Toggle */}
        <div className="p-3 bg-[#171A20] border border-white/[0.06] rounded-[16px] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#8EA6C4] flex items-center space-x-1.5">
              <Key className="w-3.5 h-3.5" />
              <span>OAuth Web Client ID Config</span>
            </span>
            <button
              type="button"
              onClick={() => setIsClientOverrideOpen(!isClientOverrideOpen)}
              className="text-[11px] text-[#8EA6C4] hover:underline"
            >
              {isClientOverrideOpen ? 'Hide Override' : 'Edit Override'}
            </button>
          </div>

          <p className="text-[10px] text-[#98A2B3] font-mono break-all">
            Active: {webClientId}
          </p>

          {isClientOverrideOpen && (
            <div className="pt-2 space-y-2 border-t border-white/[0.05]">
              <input
                type="text"
                value={webClientId}
                onChange={(e) => setWebClientId(e.target.value)}
                placeholder="e.g. 123456789-xyz.apps.googleusercontent.com"
                className="w-full px-3 py-2 rounded-[12px] bg-[#15171C] border border-white/[0.08] text-xs font-mono text-[#F5F7FA] focus:outline-none focus:border-[#8EA6C4]"
              />
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleSaveClientId}
                  className="px-3 py-1.5 rounded-[12px] bg-[#8EA6C4] text-[#15171C] text-xs font-semibold hover:bg-[#9eb4cf]"
                >
                  Save Override
                </button>
                <button
                  type="button"
                  onClick={handleResetClientId}
                  className="px-3 py-1.5 rounded-[12px] bg-[#1D2128] text-[#98A2B3] text-xs font-medium hover:text-[#F5F7FA] border border-white/[0.05]"
                >
                  Reset to authConfig
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Main Action Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleRunFullSpike}
            disabled={isRunningAll || !!activeStep}
            className="w-full py-3 px-4 rounded-[16px] bg-emerald-500 hover:bg-emerald-600 text-black font-semibold text-xs flex items-center justify-center space-x-2 shadow-lg disabled:opacity-40 transition-all active:scale-[0.98]"
          >
            {isRunningAll ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Running Complete Suite...</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>▶ Run Complete Spike Suite</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyResults}
            disabled={results.length === 0}
            className="w-full py-3 px-4 rounded-[16px] bg-[#1D2128] hover:bg-[#252A33] border border-white/[0.08] text-xs font-medium text-[#F5F7FA] flex items-center justify-center space-x-2 disabled:opacity-40 transition-all"
          >
            <Copy className="w-4 h-4 text-[#8EA6C4]" />
            <span>{copyFeedback ? 'Copied Markdown!' : 'Copy Diagnostics Table'}</span>
          </button>
        </div>

        {/* Individual Step Action Chips */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold text-[#8EA6C4] uppercase tracking-wider">
            Individual Step Triggers
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={handleStep1SignIn}
              disabled={isRunningAll || !!activeStep}
              className="p-2.5 rounded-[14px] bg-[#171A20] hover:bg-[#252A33] border border-white/[0.05] text-left text-xs font-medium text-[#F5F7FA] disabled:opacity-40"
            >
              <div className="flex items-center space-x-1.5 text-[#8EA6C4] mb-1">
                <Key className="w-3.5 h-3.5" />
                <span className="font-semibold text-[10px]">Step 1</span>
              </div>
              <span className="text-[11px] block truncate">Sign-In Spike</span>
            </button>

            <button
              type="button"
              onClick={handleStep2DriveCRUD}
              disabled={isRunningAll || !!activeStep}
              className="p-2.5 rounded-[14px] bg-[#171A20] hover:bg-[#252A33] border border-white/[0.05] text-left text-xs font-medium text-[#F5F7FA] disabled:opacity-40"
            >
              <div className="flex items-center space-x-1.5 text-[#8EA6C4] mb-1">
                <FolderSync className="w-3.5 h-3.5" />
                <span className="font-semibold text-[10px]">Step 2</span>
              </div>
              <span className="text-[11px] block truncate">Drive CRUD</span>
            </button>

            <button
              type="button"
              onClick={handleStep3TokenRefresh}
              disabled={isRunningAll || !!activeStep}
              className="p-2.5 rounded-[14px] bg-[#171A20] hover:bg-[#252A33] border border-white/[0.05] text-left text-xs font-medium text-[#F5F7FA] disabled:opacity-40"
            >
              <div className="flex items-center space-x-1.5 text-amber-400 mb-1">
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="font-semibold text-[10px]">Step 3</span>
              </div>
              <span className="text-[11px] block truncate">Force Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleStep4SignOutRestore}
              disabled={isRunningAll || !!activeStep}
              className="p-2.5 rounded-[14px] bg-[#171A20] hover:bg-[#252A33] border border-white/[0.05] text-left text-xs font-medium text-[#F5F7FA] disabled:opacity-40"
            >
              <div className="flex items-center space-x-1.5 text-[#8EA6C4] mb-1">
                <LogOut className="w-3.5 h-3.5" />
                <span className="font-semibold text-[10px]">Step 4</span>
              </div>
              <span className="text-[11px] block truncate">Sign-Out & Restore</span>
            </button>
          </div>
        </div>

        {/* Live Running Indicator */}
        {activeStep && (
          <div className="p-2.5 bg-blue-950/40 border border-blue-800/40 rounded-[14px] flex items-center space-x-2 text-xs text-blue-200">
            <RefreshCw className="w-4 h-4 animate-spin text-blue-400" />
            <span>Currently executing: <strong>{activeStep}</strong>...</span>
          </div>
        )}

        {/* Results Table */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold text-[#8EA6C4] uppercase tracking-wider">
              Diagnostic Execution Results
            </p>
            <span className="text-[10px] text-[#98A2B3] font-mono">
              {results.length} steps recorded
            </span>
          </div>

          {results.length === 0 ? (
            <div className="p-8 border border-dashed border-white/10 rounded-[18px] text-center space-y-1">
              <Clock className="w-6 h-6 text-[#98A2B3] mx-auto opacity-60" />
              <p className="text-xs text-[#98A2B3]">No diagnostic tests executed yet.</p>
              <p className="text-[10px] text-[#98A2B3]/60">Tap "Run Complete Spike Suite" above on your Android handset.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[18px] border border-white/[0.06] bg-[#171A20]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-[#1D2128]/80 text-[#98A2B3] text-[10px] uppercase font-mono">
                    <th className="py-2.5 px-3">Step</th>
                    <th className="py-2.5 px-3">HTTP</th>
                    <th className="py-2.5 px-3">Time</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {results.map((r, idx) => (
                    <tr key={idx} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-2.5 px-3 font-semibold text-[#F5F7FA] whitespace-nowrap">
                        {r.step}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#8EA6C4] whitespace-nowrap">
                        {r.httpStatus}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[#98A2B3] whitespace-nowrap">
                        {r.durationMs}ms
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {r.status === 'PASS' ? (
                          <span className="inline-flex items-center space-x-1 text-emerald-400 font-mono text-[11px] font-semibold bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>PASS</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center space-x-1 text-rose-400 font-mono text-[11px] font-semibold bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/20">
                            <XCircle className="w-3 h-3" />
                            <span>FAIL</span>
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-[11px] text-[#98A2B3] leading-relaxed">
                        {r.details}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Detailed Diagnosis Breakdown for Error 28444 and other failures */}
          {latestDiagnostics && (
            <div className="p-4 rounded-[18px] bg-rose-500/10 border border-rose-500/25 space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-1">
                <div className="flex items-center space-x-2 text-rose-400 font-semibold text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{latestDiagnostics.title}</span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-950/60 text-rose-300 border border-rose-800/40 font-semibold">
                  {latestDiagnostics.code}
                </span>
              </div>

              <p className="text-[11px] text-rose-200/90 leading-relaxed">
                {latestDiagnostics.explanation}
              </p>

              <div className="pt-2 border-t border-rose-500/20 space-y-1.5">
                <p className="text-[10px] uppercase font-mono font-bold text-rose-300 tracking-wider">
                  Checklist to resolve in Google Cloud Console:
                </p>
                <ul className="space-y-1 text-[11px] text-[#F5F7FA]">
                  {latestDiagnostics.actionSteps.map((step, sIdx) => (
                    <li key={sIdx} className="flex items-start space-x-1.5">
                      <span className="text-rose-400 font-bold leading-none mt-1">•</span>
                      <span className="leading-snug">{step}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end pt-2 border-t border-white/[0.05]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-[14px] bg-[#1D2128] hover:bg-[#252A33] text-xs font-semibold text-[#F5F7FA] border border-white/[0.06]"
          >
            Close Diagnostics
          </button>
        </div>
      </div>
    </EduModal>
  );
};

export default DeveloperDiagnosticsModal;
