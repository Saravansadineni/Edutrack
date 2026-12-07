import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Calendar,
  Clock,
  AlertTriangle,
  Lightbulb,
  X,
  ShieldCheck,
  ArrowRight,
  TrendingUp,
  Sparkles,
  Loader2,
  Copy,
  Check,
} from 'lucide-react';
import { WorkloadMetrics, WorkloadSuggestion } from '../types';
import { EduModal } from './ui/EduModal';
import { generateWithGemini } from '../services/geminiService';
import { triggerHaptic } from '../services/soundService';

interface WorkloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  metrics: WorkloadMetrics;
  apiKey?: string;
  onDismissSuggestion?: (suggestionId: string) => void;
  onNavigateToTab?: (tab: any) => void;
}

export const WorkloadModal: React.FC<WorkloadModalProps> = ({
  isOpen,
  onClose,
  metrics,
  apiKey,
  onDismissSuggestion,
  onNavigateToTab,
}) => {
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [aiPlan, setAiPlan] = useState<string | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [thresholdSetting, setThresholdSetting] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('klas_workload_threshold') || '9';
    }
    return '9';
  });
  const [isSnoozed, setIsSnoozed] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const snoozed = localStorage.getItem('klas_workload_snoozed_until');
      return snoozed === new Date().toISOString().slice(0, 10);
    }
    return false;
  });

  const handleDismiss = (id: string) => {
    setDismissedIds((prev) => new Set(prev).add(id));
    if (onDismissSuggestion) onDismissSuggestion(id);
  };

  const handleThresholdChange = (val: string) => {
    setThresholdSetting(val);
    if (typeof window !== 'undefined') {
      localStorage.setItem('klas_workload_threshold', val);
    }
  };

  const handleSnoozeToday = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (typeof window !== 'undefined') {
      localStorage.setItem('klas_workload_snoozed_until', today);
    }
    setIsSnoozed(true);
    setTimeout(() => onClose(), 600);
  };

  const handleGenerateAIPlan = async () => {
    if (!apiKey) {
      setPlanError('Please configure your Gemini API Key in Settings first.');
      return;
    }
    setIsGeneratingPlan(true);
    setPlanError(null);
    triggerHaptic('short');

    try {
      const prompt = `You are an empathetic, tactical academic coach and student mental wellness mentor.
Analyze the student's current workload telemetry and create an immediate, realistic 3-step action plan to prevent burnout and ace upcoming deadlines:

Current Academic Pace: ${metrics.level.toUpperCase()}
Total Stress/Workload Score: ${metrics.score} points
Upcoming Urgent Assignments: ${metrics.urgentAssignmentsCount}
Exams in next 7 days: ${metrics.upcomingExamsCount}
Classes Today: ${metrics.classesToday} (This Week: ${metrics.classesThisWeek})
Low Attendance / Warning Subjects: ${metrics.attendanceWarningCount}
Workload Formula Breakdown: ${metrics.breakdown ? metrics.breakdown.formula : 'Classes + Deadlines + Exams + Attendance'}
Current System Suggestions:
${metrics.suggestions.map((s) => `- ${s.title}: ${s.description}`).join('\n')}

Format your response as a friendly, reassuring, concise guide with 3 clear sections:
1. **Priority Triage (Next 24 Hours)**: What 1 or 2 specific tasks must be done first vs what can wait.
2. **Energy & Attendance Balancing**: Practical advice on which classes/assignments need absolute presence and where safe energy conservation is possible.
3. **Focus Sprint Strategy**: A 25/5 or 45/15 Pomodoro study structure with scheduled hydration/rest breaks.

Keep the tone encouraging, calm, structured, and under 250 words.`;

      const response = await generateWithGemini(apiKey, {
        prompt,
        temperature: 0.3,
      });

      if (response && response.trim()) {
        setAiPlan(response.trim());
        triggerHaptic('medium');
      } else {
        setPlanError('Could not generate plan. Please try again.');
      }
    } catch (err: any) {
      console.error('AI Study Coach error:', err);
      setPlanError(err?.message || 'Failed to generate plan. Check API key.');
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  const activeSuggestions = metrics.suggestions.filter((s) => !dismissedIds.has(s.id));

  const levelColorMap = {
    light: { text: 'text-[#86A88D]', bg: 'bg-[#86A88D]/15', border: 'border-[#86A88D]/30', label: 'Light / Balanced' },
    moderate: { text: 'text-[#8EA6C4]', bg: 'bg-[#8EA6C4]/15', border: 'border-[#8EA6C4]/30', label: 'Moderate Workload' },
    heavy: { text: 'text-amber-400', bg: 'bg-amber-500/15', border: 'border-amber-500/30', label: 'Heavy Academic Load' },
    overload: { text: 'text-[#D97979]', bg: 'bg-[#D97979]/15', border: 'border-[#D97979]/30', label: 'Intense Workload Week' },
  }[metrics.level];

  return (
    <EduModal
      isOpen={isOpen}
      onClose={onClose}
      title="Academic Workload Check-In"
      subtitle="Schedule balancing and workload awareness"
      icon={<Activity className="w-4 h-4 text-[#8EA6C4]" />}
      maxWidth="md"
    >
      <div className="space-y-4 font-sans text-xs">
        {/* Workload Index Gauge Card */}
        <div className="p-4 rounded-[22px] bg-[#171A20] border border-white/[0.05] shadow-neu-inset space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#98A2B3] font-medium">Current Academic Pace</span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider border ${levelColorMap.bg} ${levelColorMap.text} ${levelColorMap.border}`}
            >
              {levelColorMap.label}
            </span>
          </div>

          {/* Meter Bar */}
          <div className="space-y-1">
            <div className="w-full h-3 rounded-full bg-[#15171C] border border-white/[0.05] overflow-hidden shadow-neu-inset">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  metrics.level === 'light'
                    ? 'bg-[#86A88D]'
                    : metrics.level === 'moderate'
                    ? 'bg-[#8EA6C4]'
                    : metrics.level === 'heavy'
                    ? 'bg-amber-400'
                    : 'bg-[#D97979]'
                }`}
                style={{ width: `${Math.min(100, (metrics.score / 20) * 100)}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] text-[#98A2B3] font-mono px-0.5">
              <span>Low strain</span>
              <span>Moderate</span>
              <span>Heavy</span>
              <span>Overload</span>
            </div>
          </div>

          {/* Quick Metrics Breakdown Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-center">
            <div className="p-2 rounded-[14px] bg-[#15171C] border border-white/[0.04]">
              <span className="text-sm font-bold font-mono text-[#F5F7FA] block">
                {metrics.classesThisWeek}
              </span>
              <span className="text-[10px] text-[#98A2B3]">Classes This Wk</span>
            </div>

            <div className="p-2 rounded-[14px] bg-[#15171C] border border-white/[0.04]">
              <span className="text-sm font-bold font-mono text-amber-300 block">
                {metrics.urgentAssignmentsCount}
              </span>
              <span className="text-[10px] text-[#98A2B3]">Tight Deadlines</span>
            </div>

            <div className="p-2 rounded-[14px] bg-[#15171C] border border-white/[0.04]">
              <span className="text-sm font-bold font-mono text-[#8EA6C4] block">
                {metrics.upcomingExamsCount}
              </span>
              <span className="text-[10px] text-[#98A2B3]">Upcoming Exams</span>
            </div>

            <div className="p-2 rounded-[14px] bg-[#15171C] border border-white/[0.04]">
              <span
                className={`text-sm font-bold font-mono block ${
                  metrics.attendanceWarningCount > 0 ? 'text-[#D97979]' : 'text-[#86A88D]'
                }`}
              >
                {metrics.attendanceWarningCount}
              </span>
              <span className="text-[10px] text-[#98A2B3]">At-Risk Attendance</span>
            </div>
          </div>

          {/* Explainable Score Breakdown - AC-6.2 */}
          {metrics.breakdown && (
            <div className="p-3 rounded-[16px] bg-[#15171C] border border-white/[0.04] space-y-1.5 mt-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#98A2B3] font-medium">Explainable Score Breakdown</span>
                <span className="font-mono font-bold text-[#8EA6C4]">{metrics.score} / 20 pts</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] text-[#98A2B3] font-mono">
                <div className="p-1.5 rounded-lg bg-[#171A20] text-center border border-white/[0.03]">
                  <div className="text-[#F5F7FA] font-bold">+{metrics.breakdown.classesPoints}</div>
                  <div>Classes</div>
                </div>
                <div className="p-1.5 rounded-lg bg-[#171A20] text-center border border-white/[0.03]">
                  <div className="text-amber-300 font-bold">+{metrics.breakdown.deadlinesPoints}</div>
                  <div>Deadlines</div>
                </div>
                <div className="p-1.5 rounded-lg bg-[#171A20] text-center border border-white/[0.03]">
                  <div className="text-[#8EA6C4] font-bold">+{metrics.breakdown.examsPoints}</div>
                  <div>Exams</div>
                </div>
                <div className="p-1.5 rounded-lg bg-[#171A20] text-center border border-white/[0.03]">
                  <div className="text-[#D97979] font-bold">+{metrics.breakdown.attendancePoints}</div>
                  <div>Attendance</div>
                </div>
              </div>
              <p className="text-[10px] text-[#98A2B3]/70 pt-0.5">
                Formula: {metrics.breakdown.formula} • Heavy threshold: {metrics.breakdown.threshold} pts
              </p>
            </div>
          )}
        </div>

        {/* Configurable Sensitivity Setting - AC-6.2 */}
        <div className="flex items-center justify-between p-3 rounded-[18px] bg-[#171A20] border border-white/[0.05] shadow-neu-inset">
          <div>
            <span className="text-xs font-medium text-[#F5F7FA] block">Alert Sensitivity</span>
            <span className="text-[10px] text-[#98A2B3]">Adjust workload trigger threshold</span>
          </div>
          <select
            value={thresholdSetting}
            onChange={(e) => handleThresholdChange(e.target.value)}
            aria-label="Workload Alert Sensitivity"
            className="p-1.5 rounded-[12px] bg-[#15171C] text-xs text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn focus:outline-none cursor-pointer"
          >
            <option value="7">Sensitive (7 pts)</option>
            <option value="9">Standard (9 pts)</option>
            <option value="12">High Tolerance (12 pts)</option>
          </select>
        </div>

        {/* Actionable Suggestions */}
        <div className="space-y-2">
          <div className="flex items-center space-x-1.5 text-xs text-[#8EA6C4] font-semibold">
            <Lightbulb className="w-3.5 h-3.5 text-[#8EA6C4]" />
            <span>Pacing Recommendations</span>
          </div>

          {activeSuggestions.length === 0 ? (
            <p className="p-4 rounded-[18px] bg-[#171A20] text-center text-[#98A2B3] italic">
              All suggestions reviewed or dismissed. Keep up the steady progress!
            </p>
          ) : (
            <div className="space-y-2">
              {activeSuggestions.map((sug) => (
                <div
                  key={sug.id}
                  className="p-3 rounded-[18px] bg-[#171A20] border border-white/[0.05] shadow-neu-inset flex items-start justify-between space-x-2"
                >
                  <div className="space-y-1 flex-1">
                    <h4 className="font-semibold text-xs text-[#F5F7FA]">{sug.title}</h4>
                    <p className="text-[11px] text-[#98A2B3] leading-relaxed">
                      {sug.description}
                    </p>
                    {sug.actionableContext && onNavigateToTab && (
                      <button
                        onClick={() => {
                          onClose();
                          if (sug.actionableContext?.includes('Tasks')) onNavigateToTab('tasks');
                          else if (sug.actionableContext?.includes('Schedule')) onNavigateToTab('schedule');
                          else if (sug.actionableContext?.includes('Revision')) onNavigateToTab('revision');
                          else if (sug.actionableContext?.includes('Attendance')) onNavigateToTab('attendance');
                        }}
                        className="text-[10px] text-[#8EA6C4] hover:underline font-medium inline-flex items-center space-x-1 mt-1"
                      >
                        <span>Open {sug.actionableContext}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <button
                    onClick={() => handleDismiss(sug.id)}
                    className="p-1 rounded-md text-[#98A2B3] hover:text-[#F5F7FA] shrink-0"
                    title="Dismiss recommendation"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* AI Study & Burnout Recovery Coach */}
        <div className="p-3.5 rounded-[20px] bg-[#171A20] border border-[#86A88D]/25 shadow-neu-inset space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-1.5 text-xs text-[#86A88D] font-semibold">
              <Sparkles className="w-3.5 h-3.5 text-[#86A88D]" />
              <span>AI Study & Recovery Coach</span>
            </div>
            {aiPlan && (
              <button
                onClick={() => {
                  navigator.clipboard.writeText(aiPlan);
                  setIsCopied(true);
                  setTimeout(() => setIsCopied(false), 2000);
                }}
                className="text-[10px] text-[#98A2B3] hover:text-[#F5F7FA] flex items-center space-x-1"
              >
                {isCopied ? <Check className="w-3 h-3 text-[#86A88D]" /> : <Copy className="w-3 h-3" />}
                <span>{isCopied ? 'Copied' : 'Copy Plan'}</span>
              </button>
            )}
          </div>

          {planError && (
            <div className="p-2.5 rounded-[12px] bg-[#D97979]/15 border border-[#D97979]/30 text-xs text-[#D97979] flex items-center space-x-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{planError}</span>
            </div>
          )}

          {aiPlan ? (
            <div className="space-y-2">
              <div className="text-xs text-[#F5F7FA] whitespace-pre-wrap leading-relaxed p-2.5 rounded-[14px] bg-[#15171C] border border-white/[0.04] shadow-neu-inset">
                {aiPlan}
              </div>
              <button
                type="button"
                onClick={handleGenerateAIPlan}
                disabled={isGeneratingPlan}
                className="text-[11px] text-[#86A88D] hover:underline flex items-center space-x-1 disabled:opacity-50"
              >
                <Sparkles className="w-3 h-3" />
                <span>Regenerate Action Plan</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between">
              <p className="text-[11px] text-[#98A2B3] leading-relaxed max-w-[70%]">
                Generate a personalized 3-step triage and study rhythm based on your current deadlines.
              </p>
              <button
                type="button"
                onClick={handleGenerateAIPlan}
                disabled={isGeneratingPlan}
                className="px-3 py-1.5 rounded-[14px] bg-[#86A88D] hover:bg-[#9EC4A5] text-[#15171C] text-xs font-semibold shadow-neu-accent flex items-center space-x-1.5 disabled:opacity-50 transition-all shrink-0"
              >
                {isGeneratingPlan ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Analyzing...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Get AI Plan</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Dismiss / Snooze Controls - AC-6.4 */}
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={handleSnoozeToday}
            className="text-[11px] text-[#98A2B3] hover:text-[#F5F7FA] underline transition-colors"
          >
            {isSnoozed ? (
              <span className="inline-flex items-center gap-1">
                <Check className="w-3 h-3 text-[#86A88D]" />
                <span>Snoozed for today</span>
              </span>
            ) : (
              'Snooze check-in for today'
            )}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-[16px] bg-[#8EA6C4] hover:bg-[#9DB4D1] text-[#15171C] text-xs font-semibold shadow-neu-accent"
          >
            Done
          </button>
        </div>

        {/* Disclaimer Note */}
        <p className="text-[10px] text-[#98A2B3]/70 italic text-center pt-1 border-t border-white/[0.04]">
          Workload Check-In estimates your academic schedule load based strictly on your calendar and deadlines. It does not provide medical or psychological diagnoses.
        </p>
      </div>
    </EduModal>
  );
};
