import React, { useState } from 'react';
import {
  FileText,
  HelpCircle,
  Check,
  X,
  Trophy,
  ArrowRight,
  AlertTriangle,
  RefreshCw,
  Sparkles,
  Users,
  ChevronRight,
  Send,
} from 'lucide-react';
import { EduModal } from './ui/EduModal';
import type {
  SharedQuizSession,
  SharedQuizQuestion,
  ClassNote,
  QuestionPaper,
} from '../types';
import {
  createSharedQuizFromMaterial,
  submitQuizAnswers,
} from '../services/buddyAiService';
import { getCurrentUserId, getCurrentUserName } from '../services/pairingService';
import { triggerHaptic } from '../services/soundService';

interface SharedQuizModalProps {
  isOpen: boolean;
  onClose: () => void;
  pairId: string;
  buddyName: string;
  notes: ClassNote[];
  questionPapers: QuestionPaper[];
  activeQuizSession?: SharedQuizSession | null;
  onQuizUpdated?: () => void;
}

export const SharedQuizModal: React.FC<SharedQuizModalProps> = ({
  isOpen,
  onClose,
  pairId,
  buddyName,
  notes,
  questionPapers,
  activeQuizSession,
  onQuizUpdated,
}) => {
  const currentUid = getCurrentUserId();
  const currentName = getCurrentUserName();

  // Mode: 'pick_file' | 'generating' | 'taking_quiz' | 'results'
  const [selectedFileId, setSelectedFileId] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<SharedQuizSession | null>(
    activeQuizSession || null
  );

  // Quiz Taking State
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<{ [qIdx: number]: string }>({});
  const [isSubmitted, setIsSubmitted] = useState(false);

  // Available files user can choose from (Strict privacy: user chooses which file to use)
  const availableFiles = [
    ...notes.map((n) => ({
      id: `note_${n.id}`,
      title: n.title,
      source: n.courseCode || 'Notes',
      text: n.extractedText || n.content,
    })),
    ...questionPapers.map((qp) => ({
      id: `qp_${qp.id}`,
      title: qp.title,
      source: qp.courseCode || 'Paper',
      text: qp.extractedText || qp.notes || qp.topics || '',
    })),
  ].filter((f) => f.text && f.text.trim().length > 10);

  const handleStartGeneration = async () => {
    const file = availableFiles.find((f) => f.id === selectedFileId);
    if (!file) {
      setGenError('Please select a study file to generate the 5 questions.');
      return;
    }

    setIsGenerating(true);
    setGenError(null);
    triggerHaptic('medium');

    try {
      const quiz = await createSharedQuizFromMaterial({
        pairId,
        fileName: file.title,
        fileContent: file.text,
      });

      setActiveQuiz(quiz);
      setCurrentQuestionIndex(0);
      setSelectedAnswers({});
      setIsSubmitted(false);
      triggerHaptic('success');
      if (onQuizUpdated) onQuizUpdated();
    } catch (err: any) {
      setGenError(err?.message || 'Failed to generate quiz. Tap retry.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSelectOption = (option: string) => {
    triggerHaptic('short');
    setSelectedAnswers({
      ...selectedAnswers,
      [currentQuestionIndex]: option,
    });
  };

  const handleSubmitQuiz = () => {
    if (!activeQuiz) return;
    triggerHaptic('success');
    const updated = submitQuizAnswers(activeQuiz.id, selectedAnswers);
    setActiveQuiz(updated);
    setIsSubmitted(true);
    if (onQuizUpdated) onQuizUpdated();
  };

  // Determine current user and buddy submissions
  const isCreator = activeQuiz?.creatorId === currentUid;
  const mySubmission = isCreator
    ? activeQuiz?.userA_submission
    : activeQuiz?.userB_submission;
  const buddySubmission = isCreator
    ? activeQuiz?.userB_submission
    : activeQuiz?.userA_submission;

  const showResults = isSubmitted || !!mySubmission;

  return (
    <EduModal
      isOpen={isOpen}
      onClose={onClose}
      title="Shared 5-Question Quiz"
      maxWidth="md"
    >
      <div className="space-y-4 py-1 text-[var(--ink)]">
        {/* State 1: Pick File to Generate Quiz */}
        {!activeQuiz && !isGenerating && (
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] text-[11px] font-bold">
                <Sparkles className="w-3.5 h-3.5" />
                <span>AI Study Challenge</span>
              </div>
              <h3 className="text-base font-bold text-[var(--ink)]">
                Challenge {buddyName} to a 5-Question Quiz
              </h3>
              <p className="text-xs text-[var(--mut)] leading-relaxed">
                Pick one of your uploaded notes or past papers. The AI will build a 5-question multiple choice quiz for both of you to take.
              </p>
            </div>

            {genError && (
              <div className="p-3 rounded-xl bg-[var(--bad)]/10 border border-[var(--bad)]/30 text-xs text-[var(--bad)] font-semibold flex items-center justify-between gap-2">
                <span>{genError}</span>
                <button
                  onClick={handleStartGeneration}
                  className="px-2.5 py-1 rounded-lg bg-[var(--bad)] text-white text-[11px] font-bold flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              <label className="text-[11px] font-bold text-[var(--mut)] block">
                Choose Study File:
              </label>
              {availableFiles.length === 0 ? (
                <div className="p-4 rounded-2xl bg-[var(--card2)] text-center text-xs text-[var(--mut)]">
                  No notes or papers with extracted text found. Upload a file in Notes first.
                </div>
              ) : (
                availableFiles.map((file) => {
                  const isSelected = selectedFileId === file.id;
                  return (
                    <div
                      key={file.id}
                      onClick={() => {
                        triggerHaptic('short');
                        setSelectedFileId(file.id);
                      }}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 min-h-[48px] ${
                        isSelected
                          ? 'bg-[var(--primary)]/10 border-[var(--primary)] text-[var(--ink)]'
                          : 'bg-[var(--card2)] border-[var(--line)] hover:border-[var(--line2)] text-[var(--ink)]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <FileText className="w-4 h-4 text-[var(--primary)] shrink-0" />
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold truncate">{file.title}</h4>
                          <span className="text-[10px] text-[var(--mut)]">{file.source}</span>
                        </div>
                      </div>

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
                  );
                })
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={onClose}
                className="button secondary px-4 py-2 text-xs font-semibold rounded-xl min-h-[48px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleStartGeneration}
                disabled={!selectedFileId}
                className="button primary px-5 py-2 text-xs font-bold rounded-xl min-h-[48px] flex items-center gap-2 shadow-sm disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                <span>Generate 5-Question Quiz</span>
              </button>
            </div>
          </div>
        )}

        {/* State 2: Generating */}
        {isGenerating && (
          <div className="py-12 text-center space-y-3" role="status" aria-live="polite">
            <div className="w-10 h-10 border-3 border-[var(--primary)] border-t-transparent rounded-full animate-spin mx-auto" />
            <h4 className="text-sm font-bold text-[var(--ink)]">
              Drafting 5 Questions with AI...
            </h4>
            <p className="text-xs text-[var(--mut)] max-w-xs mx-auto">
              Extracting core definitions, boundary conditions, and conceptual checks.
            </p>
          </div>
        )}

        {/* State 3: Taking Quiz */}
        {activeQuiz && !showResults && !isGenerating && (
          <div className="space-y-4 animate-fade-in">
            {/* Header / Question counter */}
            <div className="flex items-center justify-between pb-2 border-b border-[var(--line)]">
              <span className="text-xs font-bold text-[var(--primary)]">
                Question {currentQuestionIndex + 1} of {activeQuiz.questions.length}
              </span>
              <span className="text-[11px] text-[var(--mut)] truncate max-w-[200px]">
                {activeQuiz.title}
              </span>
            </div>

            {/* Question Text */}
            <div className="p-3.5 rounded-2xl bg-[var(--card2)] border border-[var(--line)]">
              <p className="text-xs font-bold text-[var(--ink)] leading-relaxed">
                {activeQuiz.questions[currentQuestionIndex].question}
              </p>
            </div>

            {/* 4 Options */}
            <div className="space-y-2">
              {activeQuiz.questions[currentQuestionIndex].options.map((option, idx) => {
                const isSelected = selectedAnswers[currentQuestionIndex] === option;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectOption(option)}
                    className={`w-full p-3.5 rounded-2xl border text-left text-xs font-semibold transition-all min-h-[48px] flex items-center justify-between gap-3 cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--ink)]'
                        : 'bg-[var(--card2)] border-[var(--line)] hover:border-[var(--line2)] text-[var(--ink)]'
                    }`}
                  >
                    <span>{option}</span>
                    <div
                      className={`w-4 h-4 rounded-full border shrink-0 flex items-center justify-center ${
                        isSelected
                          ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                          : 'border-[var(--line)]'
                      }`}
                    >
                      {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Quiz Navigation */}
            <div className="flex items-center justify-between pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
                disabled={currentQuestionIndex === 0}
                className="button secondary px-4 py-2 text-xs font-semibold rounded-xl min-h-[48px] disabled:opacity-40"
              >
                Previous
              </button>

              {currentQuestionIndex < activeQuiz.questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentQuestionIndex((prev) =>
                      Math.min(activeQuiz.questions.length - 1, prev + 1)
                    )
                  }
                  className="button primary px-5 py-2 text-xs font-bold rounded-xl min-h-[48px] flex items-center gap-1.5"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmitQuiz}
                  className="button primary px-6 py-2 text-xs font-bold rounded-xl min-h-[48px] bg-[var(--ok)] text-white flex items-center gap-1.5 shadow-sm"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>Submit Quiz</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* State 4: Side-by-Side Results */}
        {activeQuiz && showResults && !isGenerating && (
          <div className="space-y-4 animate-fade-in">
            <div className="text-center space-y-1 py-1">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500/20 to-orange-500/20 text-amber-500 mx-auto flex items-center justify-center">
                <Trophy className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[var(--ink)]">
                Quiz Results & Score Comparison
              </h3>
              <p className="text-xs text-[var(--mut)]">
                {activeQuiz.title}
              </p>
            </div>

            {/* Side-by-side Score Cards */}
            <div className="grid grid-cols-2 gap-3">
              {/* My Score */}
              <div className="p-3.5 rounded-2xl bg-[var(--primary)]/10 border border-[var(--primary)]/30 text-center space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--primary)]">
                  You ({currentName})
                </span>
                <div className="text-2xl font-mono font-black text-[var(--ink)]">
                  {mySubmission ? `${mySubmission.score} / 5` : 'Taking...'}
                </div>
                <span className="text-[10px] text-[var(--mut)]">
                  {mySubmission ? 'Completed' : 'Pending'}
                </span>
              </div>

              {/* Buddy Score */}
              <div className="p-3.5 rounded-2xl bg-[var(--card2)] border border-[var(--line)] text-center space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--mut)]">
                  {buddyName}
                </span>
                <div className="text-2xl font-mono font-black text-[var(--ink)]">
                  {buddySubmission ? `${buddySubmission.score} / 5` : 'Pending'}
                </div>
                <span className="text-[10px] text-[var(--mut)]">
                  {buddySubmission ? 'Completed' : 'Waiting for buddy'}
                </span>
              </div>
            </div>

            {/* Answer review breakdown */}
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-[var(--mut)]">
                Answer Key & Explanations
              </h4>
              {activeQuiz.questions.map((q, idx) => {
                const userAns = mySubmission?.answers?.[idx] || selectedAnswers[idx];
                const isCorrect = userAns === q.answer;

                return (
                  <div
                    key={idx}
                    className="p-3 rounded-2xl bg-[var(--card2)] border border-[var(--line)] space-y-1.5"
                  >
                    <div className="flex items-start gap-2">
                      <div
                        className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                          isCorrect
                            ? 'bg-[var(--ok)] text-white'
                            : 'bg-[var(--bad)] text-white'
                        }`}
                      >
                        {isCorrect ? <Check className="w-2.5 h-2.5 stroke-[3]" /> : <X className="w-2.5 h-2.5 stroke-[3]" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[var(--ink)]">
                          {idx + 1}. {q.question}
                        </p>
                        <p className="text-[11px] text-[var(--mut)] mt-0.5">
                          <strong>Correct answer:</strong> {q.answer}
                        </p>
                        <p className="text-[10px] text-[var(--mut)] italic mt-0.5">
                          {q.explanation}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end pt-2 border-t border-[var(--line)]">
              <button
                type="button"
                onClick={onClose}
                className="button primary px-6 py-2.5 text-xs font-bold rounded-xl min-h-[48px]"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>
    </EduModal>
  );
};
