import React, { useState, useMemo, useRef } from 'react';
import {
  UploadCloud,
  CheckCircle2,
  XCircle,
  Loader2,
  HelpCircle,
  FileText,
  Plus,
  ArrowRight,
  RotateCcw,
  AlertTriangle,
  Check,
  X,
  FileSpreadsheet,
  Image as ImageIcon,
  FileCode,
  Edit2,
  BookOpen,
  Layers,
  Tag,
  Sparkles,
} from 'lucide-react';
import {
  ClassItem,
  SyllabusSubject,
  ClassNote,
  QuestionPaper,
  FileTagPrediction,
  FileCategoryType,
  CategorisedBy,
} from '../types';
import { EduModal } from './ui/EduModal';
import { predictFileTags } from '../services/fileTaggingService';
import { extractTextFromFile, readAsDataUrl } from '../services/fileExtractorService';
import { triggerHaptic } from '../services/soundService';
import { saveFileBlobToDB } from '../services/storageService';
import {
  categorizeFile,
  coursesFromClassesAndSyllabus,
  getLearnedKeywords,
  learnFromFileName,
} from '../services/fileCategorizationService';
import { CategorizationBottomSheet, UnmatchedFileItem } from './CategorizationBottomSheet';

export const mapCategoryTypeToCategory = (type: FileCategoryType | null | undefined): string => {
  switch (type) {
    case 'Notes':
      return 'Notes';
    case 'Past paper':
      return 'Question Paper';
    case 'Assignment':
      return 'Assignment';
    case 'Lab record':
      return 'Lab Material';
    case 'Syllabus':
      return 'Syllabus';
    case 'Other':
    default:
      return 'Study Material';
  }
};

export const mapCategoryToFileCategoryType = (category: string): FileCategoryType => {
  const lower = (category || '').toLowerCase();
  if (lower.includes('paper') || lower.includes('exam') || lower.includes('cat') || lower.includes('fat') || lower.includes('pyq')) return 'Past paper';
  if (lower.includes('assignment') || lower.includes('hw')) return 'Assignment';
  if (lower.includes('lab') || lower.includes('record') || lower.includes('manual')) return 'Lab record';
  if (lower.includes('syllabus') || lower.includes('curriculum')) return 'Syllabus';
  if (lower.includes('note') || lower.includes('lecture') || lower.includes('module') || lower.includes('ppt')) return 'Notes';
  return 'Other';
};

interface FileQueueItem {
  id: string;
  file: File;
  name: string;
  sizeMb: number;
  status: 'pending' | 'uploading' | 'success' | 'failed';
  error?: string;
  isDuplicate?: boolean;
  prediction?: FileTagPrediction;
  chosenCourseCode: string;
  chosenCourseName: string;
  chosenModule?: string;
  chosenCategory: string;
  chosenTopic?: string;
  customTitle: string;
  isConfident: boolean;
  userEdited?: boolean;
  categorisedBy?: CategorisedBy;
  fileCategoryType?: FileCategoryType;
}

interface MultiFileUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  classes: ClassItem[];
  syllabus: SyllabusSubject[];
  existingFiles?: Array<{ fileName?: string; title?: string }>;
  onAddNote: (note: Omit<ClassNote, 'id'>) => Promise<any> | void;
  onAddQuestionPaper: (paper: Omit<QuestionPaper, 'id'>) => Promise<any> | void;
  onUploadSuccessSummary?: (count: number) => void;
  onAutoFileToast?: (info: {
    message: string;
    fileId: string;
    isPaper: boolean;
    courseCode: string;
    courseName?: string;
    category?: string;
  }) => void;
}

const ALLOWED_EXTS = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'txt', 'png', 'jpg', 'jpeg', 'webp', 'md', 'csv'];

const CATEGORY_OPTIONS = [
  'Study Material',
  'Notes',
  'Question Paper',
  'Assignment',
  'Lab Material',
  'Formula Sheet',
  'Syllabus',
];

const MODULE_OPTIONS = [
  'Module 1',
  'Module 2',
  'Module 3',
  'Module 4',
  'Module 5',
  'Module 6',
  'General / No Module',
];

export const MultiFileUploadModal: React.FC<MultiFileUploadModalProps> = ({
  isOpen,
  onClose,
  classes,
  syllabus,
  existingFiles = [],
  onAddNote,
  onAddQuestionPaper,
  onUploadSuccessSummary,
  onAutoFileToast,
}) => {
  const [queue, setQueue] = useState<FileQueueItem[]>([]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [editingItem, setEditingItem] = useState<FileQueueItem | null>(null);
  const [customCourseInput, setCustomCourseInput] = useState<string>('');
  const [uploadStarted, setUploadStarted] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isReviewSheetOpen, setIsReviewSheetOpen] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const availableCourses = useMemo(() => {
    return coursesFromClassesAndSyllabus(classes, syllabus);
  }, [classes, syllabus]);

  // Collect distinct known subjects from timetable and syllabus, plus standard fallbacks
  const availableSubjects = useMemo(() => {
    const map = new Map<string, string>();
    classes.forEach((c) => {
      const code = (c.code || c.title).trim();
      if (code) map.set(code.toUpperCase(), c.title);
    });
    syllabus.forEach((s) => {
      if (s.courseCode) map.set(s.courseCode.toUpperCase(), s.courseName);
    });

    // Provide default fallbacks if timetable is empty
    if (map.size === 0) {
      map.set('CSE1001', 'Python Programming');
      map.set('PHY1001', 'Engineering Physics');
      map.set('EC1003', 'Digital Logic');
      map.set('MAT1001', 'Calculus and Linear Algebra');
    }

    return Array.from(map.entries()).map(([code, name]) => ({ code, name }));
  }, [classes, syllabus]);

  // Reset queue when modal is closed
  const handleModalClose = () => {
    if (isProcessing) return; // Prevent closing mid-upload
    setQueue([]);
    setUploadStarted(false);
    setEditingItem(null);
    setValidationError(null);
    onClose();
  };

  const getFileIcon = (fileName: string) => {
    const ext = fileName.split('.').pop()?.toLowerCase() || '';
    if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
      return <ImageIcon className="w-4 h-4 text-purple-400 shrink-0" />;
    }
    if (['csv', 'xls', 'xlsx'].includes(ext)) {
      return <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />;
    }
    if (['txt', 'md'].includes(ext)) {
      return <FileCode className="w-4 h-4 text-slate-400 shrink-0" />;
    }
    return <FileText className="w-4 h-4 text-[var(--acc)] shrink-0" />;
  };

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    triggerHaptic('short');
    setValidationError(null);

    const newItems: FileQueueItem[] = [];

    Array.from(files).forEach((f) => {
      const ext = f.name.split('.').pop()?.toLowerCase() || '';
      const isAllowed = ALLOWED_EXTS.includes(ext);
      const sizeMb = f.size / (1024 * 1024);

      // Check if already in current queue to prevent accidental duplicates
      const alreadyInQueue = queue.some((qi) => qi.file.name === f.name && qi.file.size === f.size);
      if (alreadyInQueue) return;

      // Check if already in existing library
      const isDuplicateInDb = existingFiles.some(
        (ef) => (ef.fileName || '').toLowerCase() === f.name.toLowerCase()
      );

      let finalName = f.name;
      if (isDuplicateInDb) {
        const dotIdx = f.name.lastIndexOf('.');
        const base = dotIdx > 0 ? f.name.slice(0, dotIdx) : f.name;
        const extension = dotIdx > 0 ? f.name.slice(dotIdx) : '';
        finalName = `${base} (1)${extension}`;
      }

      if (!isAllowed) {
        newItems.push({
          id: `file-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          file: f,
          name: f.name,
          sizeMb,
          status: 'failed',
          error: `Unsupported file format (.${ext || 'unknown'}). Supported: PDF, Images, Word, PPT, TXT.`,
          isDuplicate: false,
          chosenCourseCode: 'GENERAL',
          chosenCourseName: 'General Study',
          chosenCategory: 'Study Material',
          customTitle: f.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '),
          isConfident: false,
        });
        return;
      }

      if (sizeMb > 25) {
        newItems.push({
          id: `file-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          file: f,
          name: f.name,
          sizeMb,
          status: 'failed',
          error: 'File exceeds 25 MB size limit.',
          isDuplicate: false,
          chosenCourseCode: 'GENERAL',
          chosenCourseName: 'General Study',
          chosenCategory: 'Study Material',
          customTitle: f.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '),
          isConfident: false,
        });
        return;
      }

      // Predict tags and classification using pure categorizeFile function based on filename first
      const learnedKeywords = getLearnedKeywords();
      const catResult = categorizeFile(finalName, availableCourses, learnedKeywords);
      const isConfident = catResult.confidence === 'high';
      const prediction = predictFileTags(finalName, classes, syllabus);

      const targetCategory = catResult.type
        ? mapCategoryTypeToCategory(catResult.type)
        : prediction.fileCategory || 'Study Material';

      newItems.push({
        id: `file-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        file: f,
        name: finalName,
        sizeMb,
        status: 'pending',
        isDuplicate: isDuplicateInDb,
        prediction,
        chosenCourseCode: isConfident && catResult.matchedCourseCode ? catResult.matchedCourseCode : '',
        chosenCourseName:
          isConfident && catResult.matchedCourseName
            ? catResult.matchedCourseName
            : catResult.matchedCourseCode || '',
        chosenModule: prediction.module,
        chosenCategory: targetCategory,
        chosenTopic: prediction.topic,
        customTitle: finalName.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' '),
        isConfident,
        userEdited: false,
        categorisedBy: isConfident ? 'auto' : undefined,
        fileCategoryType: catResult.type || mapCategoryToFileCategoryType(targetCategory),
      });
    });

    setQueue((prev) => [...prev, ...newItems]);

    // Reset native input so the user can re-select files if desired
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveFromQueue = (id: string) => {
    triggerHaptic('short');
    setQueue((prev) => prev.filter((item) => item.id !== id));
    if (editingItem?.id === id) setEditingItem(null);
  };

  // Direct subject assignment for ambiguous / low-confidence files (Requirement 5)
  const handleAssignSubject = (fileId: string, courseCode: string, courseName: string) => {
    triggerHaptic('short');
    const targetItem = queue.find((i) => i.id === fileId);
    if (targetItem) {
      learnFromFileName(targetItem.name, courseCode.toUpperCase());
    }
    setQueue((prev) =>
      prev.map((item) => {
        if (item.id !== fileId) return item;
        return {
          ...item,
          chosenCourseCode: courseCode.toUpperCase(),
          chosenCourseName: courseName,
          isConfident: true,
          userEdited: true, // User manual assignment overrides auto classification (Requirement 8)
          categorisedBy: 'user',
        };
      })
    );
    setValidationError(null);
  };

  // Save manual edit for Subject, Module, Category, and Topic (Requirement 6, 7, 8)
  const handleSaveItemEdit = (updatedItem: FileQueueItem) => {
    triggerHaptic('short');
    if (updatedItem.chosenCourseCode) {
      learnFromFileName(updatedItem.name, updatedItem.chosenCourseCode.toUpperCase());
    }
    setQueue((prev) =>
      prev.map((item) =>
        item.id === updatedItem.id
          ? {
              ...updatedItem,
              userEdited: true,
              isConfident: Boolean(updatedItem.chosenCourseCode),
              categorisedBy: 'user',
            }
          : item
      )
    );
    setEditingItem(null);
  };

  // Unmatched items that need user classification review (Requirement 4: bulk upload queue)
  const unmatchedReviewFiles: UnmatchedFileItem[] = useMemo(() => {
    return queue
      .filter((item) => item.status === 'pending' && !item.isConfident && !item.chosenCourseCode)
      .map((item) => ({
        id: item.id,
        name: item.name,
        file: item.file,
        selectedSubjectId: item.chosenCourseCode || null,
        selectedType: item.fileCategoryType || mapCategoryToFileCategoryType(item.chosenCategory),
      }));
  }, [queue]);

  const handleApplyReviewCategory = (fileId: string, subjectId: string, type: FileCategoryType) => {
    const course = availableCourses.find((c) => c.id === subjectId || c.code === subjectId);
    const courseName = course ? course.name : subjectId;
    const cat = mapCategoryTypeToCategory(type);
    const target = queue.find((i) => i.id === fileId);
    if (target) {
      learnFromFileName(target.name, subjectId);
    }
    setQueue((prev) =>
      prev.map((item) =>
        item.id === fileId
          ? {
              ...item,
              chosenCourseCode: subjectId,
              chosenCourseName: courseName,
              chosenCategory: cat,
              fileCategoryType: type,
              isConfident: true,
              userEdited: true,
              categorisedBy: 'user',
            }
          : item
      )
    );
  };

  const handleSkipReviewFile = (fileId: string) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.id === fileId
          ? {
              ...item,
              chosenCourseCode: 'UNSORTED',
              chosenCourseName: 'Unsorted Files',
              chosenCategory: item.chosenCategory || 'Study Material',
              isConfident: true,
              userEdited: false,
              categorisedBy: 'unsorted',
            }
          : item
      )
    );
  };

  // Upload files independently
  const handleUploadAll = async () => {
    // Requirement 4: Bulk uploads - auto-file confident ones, queue the rest into one review sheet
    const unconfirmedItems = queue.filter(
      (item) => item.status === 'pending' && !item.isConfident && !item.chosenCourseCode
    );

    if (unconfirmedItems.length > 0) {
      triggerHaptic('medium');
      setIsReviewSheetOpen(true);
      return;
    }

    setValidationError(null);
    setUploadStarted(true);
    setIsProcessing(true);
    let successfulCount = 0;

    // Process each file independently (Requirement 4 in multiple upload)
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      if (item.status === 'success') continue;

      // Mark item as uploading
      setQueue((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, status: 'uploading', error: undefined } : it))
      );

      try {
        const dataUrl = await readAsDataUrl(item.file);
        if (!dataUrl) {
          throw new Error('Failed to read file from local storage.');
        }

        const extractedText = await extractTextFromFile(item.file);
        const ext = item.name.split('.').pop()?.toLowerCase() || 'pdf';
        const fileType = ['jpg', 'jpeg', 'png', 'webp'].includes(ext)
          ? 'image'
          : ext === 'pdf'
          ? 'pdf'
          : ['doc', 'docx'].includes(ext)
          ? 'doc'
          : ['ppt', 'pptx'].includes(ext)
          ? 'ppt'
          : 'text';

        const code = item.chosenCourseCode || 'UNSORTED';
        const name = item.chosenCourseName || (code === 'UNSORTED' ? 'Unsorted Files' : code);
        const isPaper = item.chosenCategory === 'Question Paper' || item.fileCategoryType === 'Past paper';
        const nowTs = Date.now();
        const dateStr = new Date().toISOString().slice(0, 10);
        let createdResult: any = null;

        if (isPaper) {
          createdResult = await onAddQuestionPaper({
            title: item.customTitle || item.name,
            courseCode: code,
            courseName: name,
            examType: item.chosenTopic?.toLowerCase().includes('cat') ? 'pyq' : 'pyq',
            year: new Date().getFullYear(),
            fileName: item.name,
            fileSize: `${item.sizeMb < 0.1 ? '< 0.1' : item.sizeMb.toFixed(1)} MB`,
            fileType: fileType as any,
            fileUrl: dataUrl,
            hasSolutions: false,
            notes: extractedText ? extractedText.slice(0, 1000) : undefined,
            extractedText: extractedText || undefined,
            date: dateStr,
            filePath: item.name,
            localUri: item.name,
            subjectId: code,
            category: item.chosenCategory,
            module: item.chosenModule,
            topic: item.chosenTopic,
            isAutoClassified: !item.userEdited,
            classificationConfidence: item.prediction?.confidence,
            userEdited: item.userEdited || false,
            categorisedBy: item.categorisedBy || (item.userEdited ? 'user' : item.isConfident ? 'auto' : 'unsorted'),
            type: item.fileCategoryType,
            createdAt: nowTs,
            updatedAt: nowTs,
          });
        } else {
          createdResult = await onAddNote({
            title: item.customTitle || item.name,
            courseCode: code,
            courseName: name,
            content: extractedText ? extractedText.slice(0, 3000) : '',
            date: dateStr,
            starred: false,
            tags: item.prediction?.suggestedTags || [item.chosenCategory || 'Study Material'],
            fileName: item.name,
            fileType: fileType as any,
            fileSize: `${item.sizeMb < 0.1 ? '< 0.1' : item.sizeMb.toFixed(1)} MB`,
            fileDataUrl: dataUrl,
            extractedText: extractedText || undefined,
            filePath: item.name,
            localUri: item.name,
            subjectId: code,
            category: item.chosenCategory || 'Study Material',
            module: item.chosenModule,
            topic: item.chosenTopic,
            isAutoClassified: !item.userEdited,
            classificationConfidence: item.prediction?.confidence,
            userEdited: item.userEdited || false,
            categorisedBy: item.categorisedBy || (item.userEdited ? 'user' : item.isConfident ? 'auto' : 'unsorted'),
            type: item.fileCategoryType,
            createdAt: nowTs,
            updatedAt: nowTs,
          });
        }

        if (createdResult?.id) {
          try {
            await saveFileBlobToDB(createdResult.id, item.file, item.file.type);
          } catch (blobErr) {
            console.warn('[MultiFileUploadModal] Could not persist blob to IndexedDB:', blobErr);
          }
        }

        successfulCount++;
        setQueue((prev) =>
          prev.map((it) => (it.id === item.id ? { ...it, status: 'success' } : it))
        );

        // Toast with Undo when an item was auto-classified with high confidence (Requirement 3)
        if (onAutoFileToast && item.isConfident && !item.userEdited && createdResult?.id) {
          const typeStr = item.fileCategoryType === 'Past paper' ? 'Past papers' : item.fileCategoryType || item.chosenCategory;
          onAutoFileToast({
            message: `Filed under ${name} > ${typeStr}`,
            fileId: createdResult.id,
            isPaper,
            courseCode: code,
            courseName: name,
            category: item.chosenCategory,
          });
        }
      } catch (err: any) {
        // Individual file failure does NOT cancel the others
        setQueue((prev) =>
          prev.map((it) =>
            it.id === item.id
              ? { ...it, status: 'failed', error: err?.message || 'Storage write failed' }
              : it
          )
        );
      }
    }

    setIsProcessing(false);
    triggerHaptic('success');

    if (onUploadSuccessSummary && successfulCount > 0) {
      onUploadSuccessSummary(successfulCount);
    }
  };

  // Retry only failed items
  const handleRetryFailed = async () => {
    setQueue((prev) =>
      prev.map((it) => (it.status === 'failed' ? { ...it, status: 'pending', error: undefined } : it))
    );
    setTimeout(() => {
      handleUploadAll();
    }, 100);
  };

  const totalCount = queue.length;
  const successCount = queue.filter((i) => i.status === 'success').length;
  const failedCount = queue.filter((i) => i.status === 'failed').length;
  const pendingCount = queue.filter((i) => i.status === 'pending').length;
  const isAllComplete = uploadStarted && !isProcessing && pendingCount === 0;

  return (
    <EduModal
      isOpen={isOpen}
      onClose={handleModalClose}
      title="Upload & Categorize Files"
      subtitle={
        queue.length === 0
          ? 'Automatic categorization from filename'
          : `${queue.length} ${queue.length === 1 ? 'file' : 'files'} selected`
      }
      icon={<UploadCloud className="w-4 h-4 text-[var(--acc)]" />}
      maxWidth="md"
    >
      <div className="space-y-4 text-xs font-sans">
        {/* Hidden Multi-file Input */}
        <input
          ref={fileInputRef}
          type="file"
          id="multi-file-input"
          onChange={handleFilesSelected}
          multiple
          accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.png,.jpg,.jpeg,.webp,.md,.csv"
          className="hidden"
        />

        {/* 1. Selection Area */}
        {queue.length === 0 ? (
          <div className="p-8 rounded-2xl border-2 border-dashed border-[var(--line)] bg-[var(--card2)]/20 text-center space-y-3 hover:border-[var(--acc)]/60 transition-all">
            <label htmlFor="multi-file-input" className="cursor-pointer block space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[var(--accsoft)] flex items-center justify-center mx-auto text-[var(--acc)]">
                <UploadCloud className="w-6 h-6" />
              </div>
              <div>
                <span className="block text-sm font-bold text-[var(--ink)]">
                  Tap to Select Files
                </span>
                <span className="block text-xs text-[var(--mut)] mt-1">
                  Upload multiple PDFs, lecture slides, notes, or past papers. EduTrack automatically identifies Subject, Module & Category.
                </span>
              </div>
              <span className="inline-block px-3.5 py-1.5 rounded-xl bg-[var(--acc)] text-white text-xs font-semibold shadow-sm active:scale-95 transition-all mt-2">
                Browse Files
              </span>
            </label>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Header with counts and Add More button */}
            <div className="flex items-center justify-between px-0.5">
              <div className="font-bold text-xs text-[var(--ink)]">
                {uploadStarted ? (
                  <span>
                    {isProcessing ? 'Uploading files...' : `${successCount} of ${totalCount} uploaded`}
                  </span>
                ) : (
                  <span>Review & Classification ({totalCount})</span>
                )}
              </div>

              {!isProcessing && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="multi-file-input"
                    className="text-[11px] font-semibold text-[var(--acc)] hover:underline cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add More</span>
                  </label>
                  {!uploadStarted && (
                    <button
                      type="button"
                      onClick={() => setQueue([])}
                      className="text-[11px] text-[var(--mut)] hover:text-red-500 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Validation Error Banner */}
            {validationError && (
              <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                <span>{validationError}</span>
              </div>
            )}

            {/* Modal Drawer: Manual Edit of Subject, Module, Category, Topic (Requirement 6, 7, 8) */}
            {editingItem && (
              <div className="p-3.5 rounded-2xl bg-[var(--card2)] border border-[var(--acc)]/40 space-y-3 animate-fade-in shadow-md">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-[var(--ink)]">
                    <Edit2 className="w-3.5 h-3.5 text-[var(--acc)]" />
                    <span>Edit Classification:</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="p-1 text-[var(--mut)] hover:text-[var(--ink)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p className="text-[11px] text-[var(--mut)] font-mono truncate">
                  {editingItem.name}
                </p>

                {/* Subject Selector */}
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-[var(--mut)]">Subject</label>
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {availableSubjects.map((sub) => (
                      <button
                        key={sub.code}
                        type="button"
                        onClick={() =>
                          setEditingItem({
                            ...editingItem,
                            chosenCourseCode: sub.code,
                            chosenCourseName: sub.name,
                          })
                        }
                        className={`px-2 py-1 rounded-lg text-[11px] font-medium border transition-all ${
                          editingItem.chosenCourseCode === sub.code
                            ? 'bg-[var(--acc)] text-white border-[var(--acc)]'
                            : 'bg-[var(--card)] text-[var(--ink)] border-[var(--line)] hover:border-[var(--acc)]/50'
                        }`}
                      >
                        {sub.name}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 mt-1.5">
                    <input
                      type="text"
                      placeholder="Or enter custom course code (e.g. CS101)..."
                      value={customCourseInput}
                      onChange={(e) => setCustomCourseInput(e.target.value)}
                      className="flex-1 py-1 px-2.5 rounded-lg bg-[var(--card)] border border-[var(--line)] text-xs text-[var(--ink)] placeholder-[var(--mut)]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customCourseInput.trim()) {
                          setEditingItem({
                            ...editingItem,
                            chosenCourseCode: customCourseInput.trim().toUpperCase(),
                            chosenCourseName: customCourseInput.trim(),
                          });
                          setCustomCourseInput('');
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[var(--acc)] text-white text-[11px] font-semibold"
                    >
                      Set
                    </button>
                  </div>
                </div>

                {/* Module Selector */}
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-[var(--mut)]">Module / Unit</label>
                  <div className="flex flex-wrap gap-1">
                    {MODULE_OPTIONS.map((mod) => (
                      <button
                        key={mod}
                        type="button"
                        onClick={() =>
                          setEditingItem({
                            ...editingItem,
                            chosenModule: mod === 'General / No Module' ? undefined : mod,
                          })
                        }
                        className={`px-2 py-0.5 rounded text-[10px] font-medium border ${
                          editingItem.chosenModule === mod ||
                          (!editingItem.chosenModule && mod === 'General / No Module')
                            ? 'bg-[var(--acc)] text-white border-[var(--acc)]'
                            : 'bg-[var(--card)] text-[var(--ink)] border-[var(--line)]'
                        }`}
                      >
                        {mod}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Category & Topic */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-[var(--mut)]">Category</label>
                    <select
                      value={editingItem.chosenCategory}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, chosenCategory: e.target.value })
                      }
                      className="w-full py-1 px-2 rounded-lg bg-[var(--card)] border border-[var(--line)] text-xs text-[var(--ink)]"
                    >
                      {CATEGORY_OPTIONS.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] uppercase font-bold text-[var(--mut)]">Topic (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. Logic Gates, K-Maps"
                      value={editingItem.chosenTopic || ''}
                      onChange={(e) =>
                        setEditingItem({ ...editingItem, chosenTopic: e.target.value })
                      }
                      className="w-full py-1 px-2 rounded-lg bg-[var(--card)] border border-[var(--line)] text-xs text-[var(--ink)] placeholder-[var(--mut)]"
                    />
                  </div>
                </div>

                {/* Save Edit Button */}
                <div className="flex justify-end gap-2 pt-1 border-t border-[var(--line)]">
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="px-3 py-1 rounded-lg bg-[var(--card)] text-[var(--mut)] text-xs font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveItemEdit(editingItem)}
                    className="px-3.5 py-1 rounded-lg bg-[var(--acc)] text-white text-xs font-semibold shadow-sm"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            )}

            {/* Review List with Automatic Categorization Results & Low-Confidence Prompts */}
            <div className="space-y-2.5 max-h-[50vh] overflow-y-auto pr-1">
              {queue.map((item) => {
                const needsPrompt = !item.isConfident && !item.chosenCourseCode && !item.userEdited;

                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-2xl border transition-all ${
                      needsPrompt
                        ? 'bg-amber-500/[0.07] border-amber-500/40 shadow-sm'
                        : 'bg-[var(--card2)] border-[var(--line)]'
                    }`}
                  >
                    {/* Top Row: Icon, Filename, Status, Action */}
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {item.status === 'success' ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                        ) : item.status === 'failed' ? (
                          <XCircle className="w-5 h-5 text-red-500 shrink-0" />
                        ) : item.status === 'uploading' ? (
                          <Loader2 className="w-5 h-5 text-[var(--acc)] animate-spin shrink-0" />
                        ) : (
                          getFileIcon(item.name)
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-xs text-[var(--ink)] truncate">
                              {item.name}
                            </span>
                            {item.isDuplicate && item.status === 'pending' && (
                              <span className="text-[9px] font-bold text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded shrink-0">
                                Copy
                              </span>
                            )}
                          </div>

                          <div className="text-[11px] text-[var(--mut)] flex items-center gap-1.5 mt-0.5">
                            <span>{item.sizeMb < 0.1 ? '< 0.1' : item.sizeMb.toFixed(1)} MB</span>
                            {item.status === 'failed' && (
                              <span className="text-red-500 truncate">· {item.error || 'Failed'}</span>
                            )}
                            {item.status === 'uploading' && (
                              <span className="text-[var(--acc)] font-medium">· Uploading...</span>
                            )}
                            {item.status === 'success' && (
                              <span className="text-emerald-500 font-medium">· Uploaded</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right Action: Edit or Remove */}
                      {!uploadStarted && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingItem(item)}
                            className="p-1.5 text-[var(--mut)] hover:text-[var(--acc)] hover:bg-[var(--card)] rounded-lg cursor-pointer transition-colors"
                            title="Edit classification"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveFromQueue(item.id)}
                            className="p-1.5 text-[var(--mut)] hover:text-red-500 hover:bg-[var(--card)] rounded-lg cursor-pointer transition-colors"
                            title="Remove file"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Classification Badges (Requirement 1, 7, 8) */}
                    {!needsPrompt && (
                      <div className="mt-2 pt-2 border-t border-[var(--line)] flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--accsoft)] text-[var(--acc)] font-semibold text-[10px]">
                          <BookOpen className="w-3 h-3" />
                          <span>{item.chosenCourseName || item.chosenCourseCode}</span>
                        </span>

                        {item.chosenModule && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--card)] border border-[var(--line)] text-[var(--ink)] text-[10px] font-medium">
                            <Layers className="w-3 h-3 text-[var(--mut)]" />
                            <span>{item.chosenModule}</span>
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[var(--card)] border border-[var(--line)] text-[var(--ink)] text-[10px] font-medium">
                          <span>{item.chosenCategory}</span>
                        </span>

                        {item.chosenTopic && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-400 text-[10px] font-medium">
                            <Tag className="w-3 h-3" />
                            <span>{item.chosenTopic}</span>
                          </span>
                        )}

                        {item.userEdited ? (
                          <span className="text-[9px] text-[var(--mut)] ml-auto">User adjusted</span>
                        ) : (
                          <span className="text-[9px] text-emerald-500 ml-auto flex items-center gap-0.5">
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>Auto-categorized</span>
                          </span>
                        )}
                      </div>
                    )}

                    {/* Low-Confidence / Ambiguous Prompt (Requirement 5: Ask user instead of guessing!) */}
                    {needsPrompt && (
                      <div className="mt-2.5 p-2.5 rounded-xl bg-[var(--card)] border border-amber-500/30 space-y-2 animate-fade-in">
                        <div className="flex items-center gap-1.5 text-amber-400 font-semibold text-xs">
                          <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>We couldn't identify this file. What subject is it for?</span>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {availableSubjects.map((sub) => (
                            <button
                              key={sub.code}
                              type="button"
                              onClick={() => handleAssignSubject(item.id, sub.code, sub.name)}
                              className="px-2.5 py-1 rounded-lg bg-[var(--card2)] hover:bg-[var(--acc)] hover:text-white border border-[var(--line)] text-xs font-medium text-[var(--ink)] transition-all cursor-pointer active:scale-95"
                            >
                              [{sub.name}]
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setEditingItem(item)}
                            className="px-2.5 py-1 rounded-lg bg-[var(--accsoft)] text-[var(--acc)] text-xs font-semibold hover:underline cursor-pointer"
                          >
                            [Other / Custom]
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Results / Status Summary Bar */}
            {uploadStarted && (
              <div className="p-3 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-xs flex items-center justify-between">
                <span className="text-[var(--ink)] font-medium">
                  {successCount} uploaded successfully
                  {failedCount > 0 && <span className="text-red-500 ml-1.5">· {failedCount} failed</span>}
                </span>

                {failedCount > 0 && !isProcessing && (
                  <button
                    type="button"
                    onClick={handleRetryFailed}
                    className="px-2.5 py-1 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-[11px] flex items-center gap-1 cursor-pointer transition-all active:scale-95"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Retry Failed</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="pt-2 flex items-center gap-2 border-t border-[var(--line)]">
          <button
            type="button"
            onClick={handleModalClose}
            className="flex-1 py-2.5 rounded-xl bg-[var(--card2)] text-[var(--ink)] text-xs font-semibold border border-[var(--line)] hover:bg-[var(--line)] cursor-pointer"
          >
            {isAllComplete ? 'Close' : 'Cancel'}
          </button>

          {queue.length > 0 && !uploadStarted && unmatchedReviewFiles.length > 0 && (
            <button
              type="button"
              onClick={() => setIsReviewSheetOpen(true)}
              className="py-2.5 px-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-500 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:bg-amber-500/20 active:scale-95"
              title="Review unclassified files"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Review ({unmatchedReviewFiles.length})</span>
            </button>
          )}

          {queue.length > 0 && !uploadStarted && (
            <button
              type="button"
              disabled={isProcessing || queue.length === 0}
              onClick={handleUploadAll}
              className="flex-1 py-2.5 rounded-xl bg-[var(--acc)] text-white text-xs font-semibold shadow-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-95"
            >
              <span>Upload All ({queue.length})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          {isAllComplete && (
            <button
              type="button"
              onClick={handleModalClose}
              className="flex-1 py-2.5 rounded-xl bg-[var(--acc)] text-white text-xs font-semibold shadow-sm flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Check className="w-3.5 h-3.5" />
              <span>View in Files</span>
            </button>
          )}
        </div>
      </div>

      {/* Review Bottom Sheet for Unmatched / Low-Confidence Bulk Files (Requirement 4) */}
      <CategorizationBottomSheet
        isOpen={isReviewSheetOpen}
        onClose={() => setIsReviewSheetOpen(false)}
        files={unmatchedReviewFiles}
        courses={availableCourses}
        onApplyCategory={handleApplyReviewCategory}
        onSkipFile={handleSkipReviewFile}
      />
    </EduModal>
  );
};
