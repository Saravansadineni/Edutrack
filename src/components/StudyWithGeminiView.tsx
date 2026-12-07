import React, { useState, useMemo, useEffect } from 'react';
import {
  Sparkles,
  Copy,
  Check,
  Share2,
  ExternalLink,
  BookOpen,
  HelpCircle,
  FileText,
  Layers,
  ArrowRight,
  Info,
  CheckCircle2,
  FileCheck,
} from 'lucide-react';
import { Share } from '@capacitor/share';
import { ClassNote, QuestionPaper, SyllabusSubject, TabType } from '../types';
import { triggerHaptic } from '../services/soundService';

interface StudyWithGeminiViewProps {
  notes?: ClassNote[];
  questionPapers?: QuestionPaper[];
  syllabus?: SyllabusSubject[];
  initialCourseCode?: string;
  initialFileId?: string;
  initialPrompt?: string;
  onNavigate?: (tab: TabType) => void;
}

type StudyTaskType = 'summarise' | 'quiz' | 'flashcards' | 'exam_prep';

interface TaskOption {
  id: StudyTaskType;
  label: string;
  description: string;
  icon: React.ReactNode;
  instructionTemplate: (subject: string, title: string) => string;
}

const STUDY_TASKS: TaskOption[] = [
  {
    id: 'summarise',
    label: 'Summarise Notes',
    description: 'High-yield exam summary with formulas & 3 key takeaways',
    icon: <FileText className="w-4 h-4 text-blue-400" />,
    instructionTemplate: (subject, title) =>
      `You are an expert university academic tutor. Provide an executive revision summary for this study material for ${subject || 'my coursework'} ("${title}").
Format your response as:
1. **Core Concept Overview** (concise explanation)
2. **Top 3 High-Yield Exam Takeaways**
3. **Key Definitions, Theorems, or Formulas Checklist**
4. **Common Pitfalls or Exam Traps to Avoid**`,
  },
  {
    id: 'quiz',
    label: 'Quiz Me',
    description: '5 practice multiple-choice questions with explanations',
    icon: <HelpCircle className="w-4 h-4 text-amber-400" />,
    instructionTemplate: (subject, title) =>
      `Act as an academic examiner for ${subject || 'this course'}. Based strictly on the attached notes ("${title}"), generate a 5-question multiple-choice practice quiz.
For each question:
- State the question clearly
- Provide 4 options (A, B, C, D)
- Include the correct answer with a brief explanation explaining why it is correct and why other choices are wrong.`,
  },
  {
    id: 'flashcards',
    label: 'Create Flashcards',
    description: 'Front/back flashcards for definitions & formulas',
    icon: <Layers className="w-4 h-4 text-emerald-400" />,
    instructionTemplate: (subject, title) =>
      `Create 8 high-impact flashcards for active recall revision from this material ("${title}") for ${subject || 'this subject'}.
Format each flashcard as:
Card [Number]:
- Front (Question / Term / Formula prompt):
- Back (Concise Answer / Definition / Derivation key):`,
  },
  {
    id: 'exam_prep',
    label: 'Past-Paper Prep',
    description: 'Extract probable exam questions & step-by-step solutions',
    icon: <BookOpen className="w-4 h-4 text-purple-400" />,
    instructionTemplate: (subject, title) =>
      `Review this course material ("${title}") for ${subject || 'this course'} and predict the top 4 most probable long-answer university exam questions.
For each question, provide:
1. Expected marks weightage (e.g. 5 marks / 10 marks)
2. Key points and diagram/step checklist required to score full marks
3. A model solution outline.`,
  },
];

export const StudyWithGeminiView: React.FC<StudyWithGeminiViewProps> = ({
  notes = [],
  questionPapers = [],
  syllabus = [],
  initialCourseCode,
  initialFileId,
  initialPrompt,
  onNavigate,
}) => {
  // Combine all study resources
  const allResources = useMemo(() => {
    const list: Array<{
      id: string;
      title: string;
      courseCode: string;
      text: string;
      type: 'note' | 'paper';
    }> = [];

    notes.forEach((n) => {
      list.push({
        id: n.id,
        title: n.title || n.fileName || 'Untitled Note',
        courseCode: n.courseCode || 'GENERAL',
        text: n.extractedText || n.content || `Course Note: ${n.title}`,
        type: 'note',
      });
    });

    questionPapers.forEach((p) => {
      list.push({
        id: p.id,
        title: p.title || p.fileName || 'Question Paper',
        courseCode: p.courseCode || 'GENERAL',
        text: p.extractedText || `Question Paper: ${p.title} (${p.examType})`,
        type: 'paper',
      });
    });

    return list;
  }, [notes, questionPapers]);

  // Selected resource state
  const [selectedResourceId, setSelectedResourceId] = useState<string>(() => {
    if (initialFileId) return initialFileId;
    if (initialCourseCode) {
      const match = allResources.find((r) => r.courseCode === initialCourseCode);
      if (match) return match.id;
    }
    return allResources[0]?.id || '';
  });

  // Selected task state
  const [selectedTaskId, setSelectedTaskId] = useState<StudyTaskType>('summarise');
  const [customInstructions, setCustomInstructions] = useState<string>('');
  const [copied, setCopied] = useState<boolean>(false);
  const [copiedNotebook, setCopiedNotebook] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (initialFileId) setSelectedResourceId(initialFileId);
  }, [initialFileId]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const currentResource = useMemo(
    () => allResources.find((r) => r.id === selectedResourceId),
    [allResources, selectedResourceId]
  );

  const currentTask = useMemo(
    () => STUDY_TASKS.find((t) => t.id === selectedTaskId) || STUDY_TASKS[0],
    [selectedTaskId]
  );

  // Build the complete study prompt
  const generatedPrompt = useMemo(() => {
    const subject = currentResource?.courseCode || 'My University Course';
    const title = currentResource?.title || 'Selected Notes';
    const baseInstruction = currentTask.instructionTemplate(subject, title);
    const custom = customInstructions.trim() ? `\nAdditional Focus: ${customInstructions.trim()}` : '';
    const textExcerpt = currentResource?.text
      ? `\n\n--- STUDY MATERIAL EXCERPT (${subject}: ${title}) ---\n${currentResource.text.slice(0, 4500)}`
      : '';

    return `${baseInstruction}${custom}${textExcerpt}`;
  }, [currentResource, currentTask, customInstructions]);

  // Action 1: Copy prompt with notes
  const handleCopyPrompt = async () => {
    try {
      triggerHaptic('short');
      await navigator.clipboard.writeText(generatedPrompt);
      setCopied(true);
      showToast('Copied prompt with notes to clipboard!');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      showToast('Could not copy to clipboard.');
    }
  };

  // Action 2: Share to Gemini (Android Share Sheet)
  const handleShareToGemini = async () => {
    triggerHaptic('medium');
    const shareTitle = `Study with Gemini: ${currentResource?.courseCode || 'Notes'}`;

    try {
      const canShareResult = await Share.canShare();
      if (canShareResult?.value) {
        await Share.share({
          title: shareTitle,
          text: generatedPrompt,
          dialogTitle: 'Share to Gemini or your study app',
        });
        showToast('Shared to study app!');
        return;
      }
    } catch {
      // Fallback to web share or clipboard
    }

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: generatedPrompt,
        });
        showToast('Shared successfully!');
        return;
      } catch (_) {}
    }

    // Direct fallback: copy to clipboard and open Gemini web
    await handleCopyPrompt();
    window.open('https://gemini.google.com/', '_blank');
  };

  // Action 3: Send to Gemini Notebook (formerly NotebookLM)
  const handleSendToGeminiNotebook = async () => {
    triggerHaptic('medium');
    const textToExport = currentResource?.text || generatedPrompt;

    try {
      await navigator.clipboard.writeText(textToExport);
      setCopiedNotebook(true);
      setTimeout(() => setCopiedNotebook(false), 3000);
    } catch (_) {}

    showToast('Notes copied! Add as a source in Gemini Notebook.');

    // Try sharing note as file/text or open NotebookLM website
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `Gemini Notebook Source: ${currentResource?.title || 'Notes'}`,
          text: textToExport,
        });
        return;
      } catch (_) {}
    }

    // Open official Gemini Notebook (formerly NotebookLM)
    window.open('https://notebooklm.google.com/', '_blank');
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] font-sans pb-24 overflow-y-auto">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-full shadow-lg flex items-center gap-2 animate-fade-in pointer-events-none">
          <CheckCircle2 className="w-4 h-4 text-emerald-300" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="p-4 sm:p-6 bg-gradient-to-b from-indigo-950/40 via-slate-900/60 to-transparent border-b border-[var(--line)]">
        <div className="max-w-2xl mx-auto space-y-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-[var(--ink)]">
                Study with Gemini
              </h1>
              <p className="text-xs text-[var(--mut)]">
                Build study prompts from your notes & export to Google Gemini or Gemini Notebook
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto p-4 space-y-5">
        {/* Step 1: Choose Source Note / Document */}
        <section className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold uppercase tracking-wider text-[var(--mut)] flex items-center gap-1.5">
              <span className="w-4 h-4 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-[10px] font-mono">
                1
              </span>
              Select Study Material
            </label>
            {currentResource && (
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-400 font-semibold border border-blue-500/20">
                {currentResource.courseCode}
              </span>
            )}
          </div>

          {allResources.length > 0 ? (
            <select
              value={selectedResourceId}
              onChange={(e) => {
                setSelectedResourceId(e.target.value);
                triggerHaptic('short');
              }}
              className="w-full py-2.5 px-3 bg-[var(--card2)] rounded-xl border border-[var(--line)] text-xs text-[var(--ink)] focus:outline-none focus:border-blue-500 transition-all cursor-pointer font-medium"
            >
              {allResources.map((res) => (
                <option key={res.id} value={res.id}>
                  [{res.courseCode}] {res.title} ({res.type === 'paper' ? 'Past Paper' : 'Note'})
                </option>
              ))}
            </select>
          ) : (
            <div className="p-3 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-center text-xs text-[var(--mut)] space-y-1">
              <p>No notes or past papers uploaded yet.</p>
              <button
                type="button"
                onClick={() => onNavigate && onNavigate('notes')}
                className="text-blue-400 font-semibold hover:underline inline-flex items-center gap-1"
              >
                Upload a document in Files tab <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          )}
        </section>

        {/* Step 2: Choose Study Task */}
        <section className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-3">
          <label className="text-xs font-bold uppercase tracking-wider text-[var(--mut)] flex items-center gap-1.5">
            <span className="w-4 h-4 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-[10px] font-mono">
              2
            </span>
            Choose What You Want to Do
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {STUDY_TASKS.map((task) => {
              const active = selectedTaskId === task.id;
              return (
                <div
                  key={task.id}
                  onClick={() => {
                    setSelectedTaskId(task.id);
                    triggerHaptic('short');
                  }}
                  className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                    active
                      ? 'bg-blue-600/10 border-blue-500/60 shadow-xs'
                      : 'bg-[var(--card2)] border-[var(--line)] hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    {task.icon}
                    <span className="text-xs font-bold text-[var(--ink)]">{task.label}</span>
                  </div>
                  <p className="text-[11px] text-[var(--mut)] leading-relaxed">{task.description}</p>
                </div>
              );
            })}
          </div>

          <div className="pt-2">
            <label className="text-[11px] font-medium text-[var(--mut)] mb-1 block">
              Optional custom focus (e.g. "Focus on Unit 3 recursion and time complexity"):
            </label>
            <input
              type="text"
              value={customInstructions}
              onChange={(e) => setCustomInstructions(e.target.value)}
              placeholder="Add specific instructions for Gemini..."
              className="w-full py-2 px-3 bg-[var(--card2)] rounded-xl border border-[var(--line)] text-xs text-[var(--ink)] placeholder-[var(--mut)] focus:outline-none focus:border-blue-500 transition-all"
            />
          </div>
        </section>

        {/* Step 3: Action Buttons */}
        <section className="space-y-3">
          <label className="text-xs font-bold uppercase tracking-wider text-[var(--mut)] flex items-center gap-1.5 px-1">
            <span className="w-4 h-4 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-[10px] font-mono">
              3
            </span>
            Export & Study
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {/* Action 1: Copy prompt with notes */}
            <button
              type="button"
              onClick={handleCopyPrompt}
              className="py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer active:scale-98"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied!' : 'Copy prompt with notes'}</span>
            </button>

            {/* Action 2: Share to Gemini */}
            <button
              type="button"
              onClick={handleShareToGemini}
              className="py-3 px-4 rounded-xl bg-[var(--card)] hover:bg-[var(--card2)] border border-[var(--line)] text-[var(--ink)] font-semibold text-xs flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer active:scale-98"
            >
              <Share2 className="w-4 h-4 text-blue-400" />
              <span>Share to Gemini</span>
            </button>

            {/* Action 3: Send to Gemini Notebook */}
            <button
              type="button"
              onClick={handleSendToGeminiNotebook}
              className="py-3 px-4 rounded-xl bg-[var(--card)] hover:bg-[var(--card2)] border border-[var(--line)] text-[var(--ink)] font-semibold text-xs flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer active:scale-98"
            >
              <ExternalLink className="w-4 h-4 text-purple-400" />
              <span>Send to Gemini Notebook</span>
            </button>
          </div>

          {/* Gemini Notebook Clarification Notice */}
          <div className="p-3.5 rounded-xl bg-purple-950/20 border border-purple-900/30 text-[11px] text-purple-200/90 leading-relaxed space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-purple-300">
              <Info className="w-3.5 h-3.5" />
              <span>Gemini Notebook (formerly NotebookLM)</span>
            </div>
            <p>
              Gemini Notebook (formerly NotebookLM) has no public consumer API. When you tap <strong>Send to Gemini Notebook</strong>, your notes text is automatically copied to your clipboard and the notebook opens in your browser. You can then paste the text or add the shared file as a source yourself in your notebook.
            </p>
          </div>
        </section>

        {/* Live Prompt Preview */}
        <section className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--mut)] uppercase tracking-wider">
              Generated Prompt Preview
            </span>
            <button
              type="button"
              onClick={handleCopyPrompt}
              className="text-[11px] text-blue-400 font-semibold hover:underline flex items-center gap-1"
            >
              <Copy className="w-3 h-3" /> Copy
            </button>
          </div>

          <pre className="p-3 rounded-xl bg-[var(--card2)] border border-[var(--line)] font-mono text-[11px] text-[var(--ink)] whitespace-pre-wrap max-h-60 overflow-y-auto leading-relaxed select-all">
            {generatedPrompt}
          </pre>
        </section>
      </div>
    </div>
  );
};
