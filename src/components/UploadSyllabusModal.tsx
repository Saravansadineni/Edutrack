import React, { useState, useEffect, useMemo } from 'react';
import {
  BookOpen,
  UploadCloud,
  FileText,
  Plus,
  Trash2,
  Check,
  Loader2,
  Sparkles,
  Edit2,
  X,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  Layers,
  HelpCircle,
} from 'lucide-react';
import { ClassItem, SyllabusSubject, SyllabusModule } from '../types';
import { EduModal } from './ui/EduModal';
import { EduInput } from './ui/EduInput';
import { EduSelect } from './ui/EduSelect';
import { EduTextArea } from './ui/EduTextArea';
import { readFileForSyllabus } from '../services/fileExtractorService';
import {
  extractSyllabusModules,
  mergeSyllabusModules,
  deduplicateTopics,
  SyllabusExtractionResult,
} from '../services/syllabusService';
import { triggerHaptic } from '../services/soundService';

interface UploadSyllabusModalProps {
  isOpen: boolean;
  onClose: () => void;
  classes: ClassItem[];
  syllabus: SyllabusSubject[];
  initialCourseCode?: string;
  apiKey?: string;
  onSaveSyllabus: (subject: SyllabusSubject) => void;
}

export const UploadSyllabusModal: React.FC<UploadSyllabusModalProps> = ({
  isOpen,
  onClose,
  classes,
  syllabus,
  initialCourseCode,
  apiKey,
  onSaveSyllabus,
}) => {
  const [selectedCourseCode, setSelectedCourseCode] = useState<string>(initialCourseCode || '');
  const [customCourseCode, setCustomCourseCode] = useState<string>('');
  const [customCourseName, setCustomCourseName] = useState<string>('');
  const [syllabusText, setSyllabusText] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [fileData, setFileData] = useState<{ mimeType: string; base64: string } | undefined>(undefined);
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  const [extractedModules, setExtractedModules] = useState<SyllabusModule[]>([]);
  const [extractionResult, setExtractionResult] = useState<SyllabusExtractionResult | null>(null);
  const [step, setStep] = useState<'upload' | 'review'>('upload');
  const [newTopicInputs, setNewTopicInputs] = useState<Record<string, string>>({});
  const [editingTopic, setEditingTopic] = useState<{ modId: string; topicIdx: number; value: string } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showConflictPrompt, setShowConflictPrompt] = useState<boolean>(false);

  // Prepare distinct subject options from timetable and existing syllabi
  const courseOptions = useMemo(() => {
    const map = new Map<string, string>();
    classes.forEach((c) => {
      const code = c.code || c.title;
      if (code) map.set(code.toUpperCase(), c.title);
    });
    syllabus.forEach((s) => {
      if (s.courseCode) map.set(s.courseCode.toUpperCase(), s.courseName);
    });
    const opts = Array.from(map.entries()).map(([code, name]) => ({
      value: code,
      label: `${code} — ${name}`,
    }));
    opts.push({ value: 'NEW', label: '+ Add New Subject' });
    return opts;
  }, [classes, syllabus]);

  // Set initial selected course on open
  useEffect(() => {
    if (initialCourseCode) {
      setSelectedCourseCode(initialCourseCode.toUpperCase());
    } else if (!selectedCourseCode && courseOptions.length > 0 && courseOptions[0].value !== 'NEW') {
      setSelectedCourseCode(courseOptions[0].value);
    }
  }, [initialCourseCode, courseOptions, selectedCourseCode]);

  // Reset internal states when opened
  useEffect(() => {
    if (isOpen) {
      setStep('upload');
      setErrorMessage(null);
      setShowConflictPrompt(false);
      setEditingTopic(null);
    }
  }, [isOpen]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMessage(null);

    // Validate size (max 25MB)
    if (file.size > 25 * 1024 * 1024) {
      setErrorMessage('File size exceeds 25MB limit. Please upload a smaller syllabus document.');
      return;
    }

    // Validate extension
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const allowed = ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'txt', 'doc', 'docx', 'md'];
    if (!allowed.includes(ext)) {
      setErrorMessage(`Unsupported file format (.${ext}). Supported formats: PDF, PNG, JPG, JPEG, WEBP, DOCX, TXT, MD.`);
      return;
    }

    setFileName(file.name);
    try {
      const { text, fileData: b64Data, isImage } = await readFileForSyllabus(file);
      setSyllabusText(text);
      setFileData(b64Data);

      // Auto-suggest subject from filename if present
      const upperName = file.name.toUpperCase();
      for (const opt of courseOptions) {
        if (opt.value !== 'NEW' && upperName.includes(opt.value)) {
          setSelectedCourseCode(opt.value);
          break;
        }
      }

      triggerHaptic('short');
    } catch (err: any) {
      setErrorMessage(`Could not read file: ${err?.message || 'Storage error'}`);
    }
  };

  const handleStartExtraction = async () => {
    setErrorMessage(null);
    const effectiveCode = selectedCourseCode === 'NEW' ? customCourseCode.trim().toUpperCase() : selectedCourseCode;
    const effectiveName =
      selectedCourseCode === 'NEW'
        ? customCourseName.trim() || effectiveCode
        : courseOptions.find((c) => c.value === selectedCourseCode)?.label.split(' — ')[1] || effectiveCode;

    if (!effectiveCode) {
      setErrorMessage('Please select or enter a subject course code.');
      return;
    }
    if (!syllabusText.trim() && !fileData) {
      setErrorMessage('Please choose a syllabus file (PDF/Image) or paste syllabus text.');
      return;
    }

    setIsExtracting(true);
    triggerHaptic('medium');

    try {
      const result = await extractSyllabusModules(
        syllabusText,
        effectiveName,
        effectiveCode,
        apiKey,
        fileData
      );

      if (!result.modules || result.modules.length === 0) {
        throw new Error('No modules or topics could be extracted from this document.');
      }

      setExtractedModules(result.modules);
      setExtractionResult(result);
      setStep('review');
    } catch (err: any) {
      setErrorMessage(`Extraction failed: ${err?.message || 'Check file format or API key'}`);
    } finally {
      setIsExtracting(false);
    }
  };

  // ══════════════ Review Step Handlers ══════════════
  const handleUpdateModuleTitle = (modId: string, newTitle: string) => {
    setExtractedModules((prev) =>
      prev.map((m) => (m.id === modId ? { ...m, title: newTitle } : m))
    );
  };

  const handleMoveModuleUp = (idx: number) => {
    if (idx <= 0) return;
    setExtractedModules((prev) => {
      const copy = [...prev];
      const temp = copy[idx - 1];
      copy[idx - 1] = copy[idx];
      copy[idx] = temp;
      return copy;
    });
  };

  const handleMoveModuleDown = (idx: number) => {
    setExtractedModules((prev) => {
      if (idx >= prev.length - 1) return prev;
      const copy = [...prev];
      const temp = copy[idx + 1];
      copy[idx + 1] = copy[idx];
      copy[idx] = temp;
      return copy;
    });
  };

  const handleDeleteModule = (modId: string) => {
    triggerHaptic('short');
    setExtractedModules((prev) => prev.filter((m) => m.id !== modId));
  };

  const handleAddModule = () => {
    triggerHaptic('short');
    const nextIdx = extractedModules.length + 1;
    const newMod: SyllabusModule = {
      id: `mod-${Date.now()}-${nextIdx}`,
      title: `Module ${nextIdx}: New Unit`,
      completed: false,
      topics: ['Introduction & Overview'],
    };
    setExtractedModules((prev) => [...prev, newMod]);
  };

  const handleRemoveTopic = (modId: string, topicIndex: number) => {
    triggerHaptic('short');
    setExtractedModules((prev) =>
      prev.map((m) =>
        m.id === modId
          ? { ...m, topics: (m.topics || []).filter((_, idx) => idx !== topicIndex) }
          : m
      )
    );
  };

  const handleMoveTopicUp = (modId: string, idx: number) => {
    if (idx <= 0) return;
    setExtractedModules((prev) =>
      prev.map((m) => {
        if (m.id !== modId || !m.topics) return m;
        const copy = [...m.topics];
        const temp = copy[idx - 1];
        copy[idx - 1] = copy[idx];
        copy[idx] = temp;
        return { ...m, topics: copy };
      })
    );
  };

  const handleMoveTopicDown = (modId: string, idx: number) => {
    setExtractedModules((prev) =>
      prev.map((m) => {
        if (m.id !== modId || !m.topics || idx >= m.topics.length - 1) return m;
        const copy = [...m.topics];
        const temp = copy[idx + 1];
        copy[idx + 1] = copy[idx];
        copy[idx] = temp;
        return { ...m, topics: copy };
      })
    );
  };

  const handleAddTopic = (modId: string) => {
    const topicToAdd = (newTopicInputs[modId] || '').trim();
    if (!topicToAdd) return;

    setExtractedModules((prev) =>
      prev.map((m) => {
        if (m.id !== modId) return m;
        const existing = m.topics || [];
        if (existing.some((t) => t.toLowerCase() === topicToAdd.toLowerCase())) {
          return m; // Don't duplicate topic
        }
        return { ...m, topics: [...existing, topicToAdd] };
      })
    );
    setNewTopicInputs((prev) => ({ ...prev, [modId]: '' }));
    triggerHaptic('short');
  };

  const handleSaveEditTopic = (modId: string, idx: number) => {
    if (!editingTopic || !editingTopic.value.trim()) {
      setEditingTopic(null);
      return;
    }
    const cleanVal = editingTopic.value.trim();
    setExtractedModules((prev) =>
      prev.map((m) => {
        if (m.id !== modId || !m.topics) return m;
        const copy = [...m.topics];
        copy[idx] = cleanVal;
        return { ...m, topics: copy };
      })
    );
    setEditingTopic(null);
  };

  // ══════════════ Conflict & Saving Logic ══════════════
  const getEffectiveSubjectInfo = () => {
    const effectiveCode =
      selectedCourseCode === 'NEW' ? customCourseCode.trim().toUpperCase() : selectedCourseCode;
    const effectiveName =
      selectedCourseCode === 'NEW'
        ? customCourseName.trim() || effectiveCode
        : courseOptions.find((c) => c.value === selectedCourseCode)?.label.split(' — ')[1] || effectiveCode;
    return { effectiveCode, effectiveName };
  };

  const handleInitiateSave = () => {
    const { effectiveCode } = getEffectiveSubjectInfo();
    if (!effectiveCode) {
      setErrorMessage('Missing subject code.');
      return;
    }

    if (extractedModules.length === 0) {
      setErrorMessage('Please add at least one module before saving.');
      return;
    }

    // Check if syllabus already exists for this subject
    const existingSubj = syllabus.find(
      (s) => s.courseCode.toUpperCase() === effectiveCode.toUpperCase() && s.modules && s.modules.length > 0
    );

    if (existingSubj) {
      // Prompt conflict resolution
      setShowConflictPrompt(true);
      return;
    }

    // Direct save if no conflict
    commitSave(extractedModules, false);
  };

  const commitSave = (modulesToSave: SyllabusModule[], isUpdateMerge: boolean) => {
    const { effectiveCode, effectiveName } = getEffectiveSubjectInfo();
    const existingSubj = syllabus.find(
      (s) => s.courseCode.toUpperCase() === effectiveCode.toUpperCase()
    );

    const finalSubject: SyllabusSubject = {
      id: existingSubj ? existingSubj.id : `syl-${Date.now()}`,
      courseCode: effectiveCode,
      courseName: effectiveName,
      color: existingSubj?.color || '#3B5BFF',
      modules: modulesToSave,
    };

    onSaveSyllabus(finalSubject);
    triggerHaptic('success');
    setShowConflictPrompt(false);
    onClose();
  };

  const handleConflictReplace = () => {
    commitSave(extractedModules, false);
  };

  const handleConflictMerge = () => {
    const { effectiveCode } = getEffectiveSubjectInfo();
    const existingSubj = syllabus.find(
      (s) => s.courseCode.toUpperCase() === effectiveCode.toUpperCase()
    );
    const existingMods = existingSubj?.modules || [];
    const merged = mergeSyllabusModules(existingMods, extractedModules);
    commitSave(merged, true);
  };

  const activeSubjectTitle = selectedCourseCode === 'NEW'
    ? (customCourseCode || 'New Subject')
    : selectedCourseCode;

  return (
    <EduModal
      isOpen={isOpen}
      onClose={onClose}
      title={step === 'upload' ? 'Upload Syllabus' : 'Review & Edit Syllabus'}
      subtitle={
        step === 'upload'
          ? 'Extract curriculum units & topics for auto-study tracking'
          : `Review extracted modules for ${activeSubjectTitle}`
      }
      icon={<BookOpen className="w-4 h-4 text-[var(--acc)]" />}
      maxWidth="md"
    >
      {/* Error Banner */}
      {errorMessage && (
        <div className="p-3 mb-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs flex items-center justify-between gap-2 animate-fade-in">
          <div className="flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-xs hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {step === 'upload' ? (
        <div className="space-y-4 text-xs font-sans">
          {/* 1. Subject Selector */}
          <div>
            <EduSelect
              label="Select Subject *"
              value={selectedCourseCode}
              onChange={(val) => {
                setSelectedCourseCode(val);
                setErrorMessage(null);
              }}
              options={courseOptions}
            />
          </div>

          {selectedCourseCode === 'NEW' && (
            <div className="grid grid-cols-2 gap-2.5 pt-1 animate-fade-in">
              <EduInput
                label="Course Code *"
                placeholder="e.g. CS201"
                value={customCourseCode}
                onChange={(e) => setCustomCourseCode(e.target.value)}
                required
              />
              <EduInput
                label="Subject Name"
                placeholder="e.g. Data Structures"
                value={customCourseName}
                onChange={(e) => setCustomCourseName(e.target.value)}
              />
            </div>
          )}

          {/* 2. File Upload Zone */}
          <div className="p-4 rounded-xl border border-dashed border-[var(--line)] bg-[var(--card2)]/30 text-center space-y-2 hover:border-[var(--acc)]/40 transition-colors">
            <input
              type="file"
              id="syllabus-file-input"
              onChange={handleFileUpload}
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.doc,.docx,.md"
              className="hidden"
            />
            <label htmlFor="syllabus-file-input" className="cursor-pointer block space-y-1.5">
              <UploadCloud className="w-8 h-8 text-[var(--acc)] mx-auto opacity-80" />
              <span className="block text-xs font-semibold text-[var(--ink)]">
                {fileName ? fileName : 'Choose Syllabus PDF, Image, or Document'}
              </span>
              <span className="block text-[11px] text-[var(--mut)]">
                Supports PDFs, photos of syllabus/blackboard (PNG/JPG), and text documents
              </span>
            </label>
          </div>

          {/* 3. Or Paste Raw Text */}
          <EduTextArea
            label="Or Paste Syllabus Content Directly"
            placeholder="Paste syllabus text, course outline, units, and learning outcomes..."
            value={syllabusText}
            onChange={(e) => setSyllabusText(e.target.value)}
            rows={5}
          />

          <button
            type="button"
            onClick={handleStartExtraction}
            disabled={isExtracting}
            className="w-full py-2.5 rounded-xl bg-[var(--acc)] text-white text-xs font-semibold shadow-sm flex items-center justify-center gap-2 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
          >
            {isExtracting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Reading & Extracting Curriculum Topics...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Extract Syllabus Content</span>
              </>
            )}
          </button>
        </div>
      ) : (
        /* Review & Edit Step */
        <div className="space-y-4 text-xs font-sans">
          {/* Uncertain Extraction Banner (Requirement 7) */}
          {extractionResult?.confidence === 'uncertain' && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-500 text-xs space-y-1.5 animate-fade-in">
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Uncertain Extraction</span>
              </div>
              <p className="text-[11px] text-[var(--ink)] leading-relaxed">
                We couldn't clearly detect standard unit headings in this file. Please verify or edit the module names and subtopics below before saving.
              </p>
            </div>
          )}

          {/* Extraction Summary Header */}
          <div className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--accsoft)] text-[var(--acc)]">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4" />
              <span className="font-semibold text-xs">
                {extractedModules.length} Modules / Units Extracted
              </span>
            </div>
            <button
              type="button"
              onClick={() => setStep('upload')}
              className="text-[11px] text-[var(--ink)] hover:underline cursor-pointer font-medium"
            >
              ← Re-upload File
            </button>
          </div>

          {/* Modules List (Requirement 6 & 8) */}
          <div className="space-y-3 max-h-[52vh] overflow-y-auto pr-1">
            {extractedModules.map((mod, modIdx) => (
              <div
                key={mod.id}
                className="p-3.5 rounded-2xl bg-[var(--card2)] border border-[var(--line)] space-y-2.5"
              >
                {/* Module Title Row with Reorder & Delete */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={modIdx === 0}
                      onClick={() => handleMoveModuleUp(modIdx)}
                      className="p-1 rounded text-[var(--mut)] hover:text-[var(--ink)] disabled:opacity-30 cursor-pointer"
                      title="Move module up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={modIdx === extractedModules.length - 1}
                      onClick={() => handleMoveModuleDown(modIdx)}
                      className="p-1 rounded text-[var(--mut)] hover:text-[var(--ink)] disabled:opacity-30 cursor-pointer"
                      title="Move module down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <input
                    type="text"
                    value={mod.title}
                    onChange={(e) => handleUpdateModuleTitle(mod.id, e.target.value)}
                    className="flex-1 font-bold text-xs text-[var(--ink)] bg-transparent border-b border-transparent focus:border-[var(--acc)] outline-none py-0.5"
                    placeholder="Module Title (e.g. Module 1: Introduction)"
                  />

                  <button
                    type="button"
                    onClick={() => handleDeleteModule(mod.id)}
                    className="p-1 text-[var(--mut)] hover:text-[var(--bad)] transition-colors cursor-pointer"
                    title="Delete Module"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Topics list (Requirement 6: Module -> Topics with checkmark) */}
                <div className="space-y-1.5 pl-1">
                  <div className="text-[10px] uppercase font-bold text-[var(--mut)]">
                    Subtopics & Concepts ({mod.topics?.length || 0}):
                  </div>

                  <div className="flex flex-col gap-1.5">
                    {(mod.topics || []).map((topic, topicIdx) => {
                      const isEditing =
                        editingTopic?.modId === mod.id && editingTopic?.topicIdx === topicIdx;

                      return (
                        <div
                          key={topicIdx}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--line)]"
                        >
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            {isEditing ? (
                              <input
                                type="text"
                                autoFocus
                                value={editingTopic.value}
                                onChange={(e) =>
                                  setEditingTopic({ ...editingTopic, value: e.target.value })
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveEditTopic(mod.id, topicIdx);
                                  if (e.key === 'Escape') setEditingTopic(null);
                                }}
                                className="flex-1 bg-transparent text-[11px] text-[var(--ink)] border-b border-[var(--acc)] outline-none"
                              />
                            ) : (
                              <span className="text-[11px] text-[var(--ink)] truncate font-medium">
                                {topic}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {isEditing ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleSaveEditTopic(mod.id, topicIdx)}
                                  className="text-emerald-500 hover:text-emerald-400 p-0.5 cursor-pointer"
                                  title="Save topic"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingTopic(null)}
                                  className="text-[var(--mut)] hover:text-[var(--ink)] p-0.5 cursor-pointer"
                                  title="Cancel"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={topicIdx === 0}
                                  onClick={() => handleMoveTopicUp(mod.id, topicIdx)}
                                  className="text-[var(--mut)] hover:text-[var(--ink)] disabled:opacity-20 p-0.5 cursor-pointer"
                                  title="Move topic up"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={topicIdx === (mod.topics?.length || 0) - 1}
                                  onClick={() => handleMoveTopicDown(mod.id, topicIdx)}
                                  className="text-[var(--mut)] hover:text-[var(--ink)] disabled:opacity-20 p-0.5 cursor-pointer"
                                  title="Move topic down"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingTopic({ modId: mod.id, topicIdx, value: topic })
                                  }
                                  className="text-[var(--mut)] hover:text-[var(--acc)] p-0.5 cursor-pointer"
                                  title="Edit topic"
                                >
                                  <Edit2 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveTopic(mod.id, topicIdx)}
                                  className="text-[var(--mut)] hover:text-red-500 p-0.5 cursor-pointer"
                                  title="Remove topic"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Add subtopic input */}
                  <div className="flex items-center gap-1.5 pt-1.5">
                    <input
                      type="text"
                      placeholder="Add subtopic..."
                      value={newTopicInputs[mod.id] || ''}
                      onChange={(e) =>
                        setNewTopicInputs((prev) => ({ ...prev, [mod.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTopic(mod.id);
                        }
                      }}
                      className="flex-1 py-1.5 px-2.5 rounded-xl bg-[var(--card)] border border-[var(--line)] text-[11px] text-[var(--ink)] placeholder-[var(--mut)] focus:outline-none focus:border-[var(--acc)]"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddTopic(mod.id)}
                      className="px-3 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--line)] text-[var(--acc)] font-semibold text-[11px] hover:bg-[var(--line)] cursor-pointer"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={handleAddModule}
              className="w-full py-2.5 rounded-2xl border border-dashed border-[var(--line)] text-[var(--acc)] font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-[var(--accsoft)] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Another Module</span>
            </button>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 pt-2 border-t border-[var(--line)]">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl bg-[var(--card2)] text-[var(--ink)] text-xs font-semibold border border-[var(--line)] cursor-pointer hover:bg-[var(--line)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleInitiateSave}
              className="flex-1 py-2.5 rounded-xl bg-[var(--acc)] text-white text-xs font-semibold shadow-sm flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save Syllabus</span>
            </button>
          </div>
        </div>
      )}

      {/* Conflict Resolution Prompt Modal (Requirement 13) */}
      {showConflictPrompt && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in font-sans">
          <div className="p-5 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-xl max-w-sm w-full space-y-4">
            <div className="flex items-center space-x-2 text-amber-500 font-bold text-sm">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>Syllabus Already Exists</span>
            </div>
            <p className="text-xs text-[var(--ink)] leading-relaxed">
              A curriculum syllabus is already recorded for <strong>{getEffectiveSubjectInfo().effectiveCode}</strong>.
              How would you like to handle the newly extracted modules?
            </p>
            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={handleConflictReplace}
                className="w-full py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs text-left flex items-center justify-between cursor-pointer"
              >
                <span>Replace Existing Syllabus</span>
                <span className="text-[10px] opacity-80">Overwrite</span>
              </button>
              <button
                type="button"
                onClick={handleConflictMerge}
                className="w-full py-2.5 px-3 rounded-xl bg-[var(--acc)] text-white font-semibold text-xs text-left flex items-center justify-between cursor-pointer"
              >
                <span>Add / Merge with Existing</span>
                <span className="text-[10px] opacity-80">No Duplicates</span>
              </button>
              <button
                type="button"
                onClick={() => setShowConflictPrompt(false)}
                className="w-full py-2 px-3 rounded-xl bg-[var(--card2)] text-[var(--ink)] border border-[var(--line)] font-medium text-xs text-center cursor-pointer hover:bg-[var(--line)]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </EduModal>
  );
};
