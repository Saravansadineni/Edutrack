import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Star,
  Download,
  Trash2,
  Plus,
  UploadCloud,
  Sparkles,
  HelpCircle,
  Loader2,
  BookOpen,
  Search,
  FileText,
  FileCode2,
  CheckCircle2,
  Edit2,
  ExternalLink,
  X,
  Layers,
  AlertTriangle,
  Clock,
  Tag,
  Undo2,
  Eye,
  Folder,
} from 'lucide-react';
import {
  ClassNote,
  QuestionPaper,
  ClassItem,
  SyllabusSubject,
  RevisionCard,
  BankQuestion,
  FileCategoryType,
} from '../types';
import { triggerHaptic } from '../services/soundService';
import { generateWithGemini } from '../services/geminiService';
import {
  getFileAttachment,
  hasFileAttachment,
  saveFileAttachment,
  saveFileBlobToDB,
  getFileBlobFromDB,
  dataUrlToBlob,
} from '../services/storageService';
import { EduModal } from './ui/EduModal';
import { EduInput } from './ui/EduInput';
import { EduSelect } from './ui/EduSelect';
import { QuestionBankView } from './QuestionBankView';
import { RevisionCardsView } from './RevisionCardsView';
import {
  MultiFileUploadModal,
  mapCategoryTypeToCategory,
  mapCategoryToFileCategoryType,
} from './MultiFileUploadModal';
import { UploadSyllabusModal } from './UploadSyllabusModal';
import { CategorizationBottomSheet, UnmatchedFileItem } from './CategorizationBottomSheet';
import {
  coursesFromClassesAndSyllabus,
  learnFromFileName,
  getSubjectColor,
  categorizeFile,
  getLearnedKeywords,
} from '../services/fileCategorizationService';
import { readAsDataUrl, extractTextFromFile } from '../services/fileExtractorService';

interface NotesAndPapersTabProps {
  notes: ClassNote[];
  questionPapers: QuestionPaper[];
  classes?: ClassItem[];
  syllabus?: SyllabusSubject[];
  bankQuestions?: BankQuestion[];
  revisionCards?: RevisionCard[];
  apiKey?: string;
  onAddNote: (note: Omit<ClassNote, 'id'>) => Promise<any> | void;
  onUpdateNote?: (note: ClassNote) => void;
  onToggleStarNote: (id: string) => void;
  onDeleteNote: (id: string) => void;
  onAddQuestionPaper: (paper: Omit<QuestionPaper, 'id'>) => Promise<any> | void;
  onUpdateQuestionPaper?: (paper: QuestionPaper) => void;
  onDeleteQuestionPaper: (id: string) => void;
  onSaveSyllabus?: (subject: SyllabusSubject) => void;
  onDeleteSyllabus?: (idOrCode: string) => void;
  onAddBankQuestion?: (q: Omit<BankQuestion, 'id'>) => void;
  onUpdateBankQuestion?: (q: BankQuestion) => void;
  onDeleteBankQuestion?: (id: string) => void;
  onAddRevisionCard?: (card: Omit<RevisionCard, 'id'>) => void;
  onToggleFavoriteCard?: (id: string) => void;
  onDeleteRevisionCard?: (id: string) => void;
  onCardViewed?: (id: string) => void;
  onSelectTag?: (tag: string) => void;
  onOpenDoubtAssistant?: (
    courseCode?: string,
    initialQuestion?: string,
    options?: { fileId?: string; scopeMode?: 'all' | 'subject' | 'file' }
  ) => void;
  onNavigateToImport?: () => void;
  initialSubTab?: 'files' | 'notes' | 'papers' | 'syllabus' | 'bank' | 'revision';
  initialCourseCode?: string;
}

type FilesSubTab = 'files' | 'syllabus' | 'bank' | 'revision';
type FileCategoryFilter = 'all' | 'recent' | 'notes' | 'papers' | 'starred';

export const NotesAndPapersTab: React.FC<NotesAndPapersTabProps> = ({
  notes,
  questionPapers,
  classes = [],
  syllabus = [],
  bankQuestions = [],
  revisionCards = [],
  apiKey,
  onAddNote,
  onUpdateNote,
  onToggleStarNote,
  onDeleteNote,
  onAddQuestionPaper,
  onUpdateQuestionPaper,
  onDeleteQuestionPaper,
  onSaveSyllabus,
  onDeleteSyllabus,
  onAddBankQuestion,
  onUpdateBankQuestion,
  onDeleteBankQuestion,
  onAddRevisionCard,
  onToggleFavoriteCard,
  onDeleteRevisionCard,
  onCardViewed,
  onSelectTag,
  onOpenDoubtAssistant,
  onNavigateToImport,
  initialSubTab,
  initialCourseCode,
}) => {
  const [subTab, setSubTab] = useState<FilesSubTab>(() => {
    if (initialSubTab === 'syllabus' || initialSubTab === 'bank' || initialSubTab === 'revision') {
      return initialSubTab;
    }
    return 'files';
  });
  const [fileFilter, setFileFilter] = useState<FileCategoryFilter>(() => {
    if (initialSubTab === 'notes') return 'notes';
    if (initialSubTab === 'papers') return 'papers';
    return 'all';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFolderCourse, setSelectedFolderCourse] = useState<string | null>(initialCourseCode || null);
  const [selectedFileForPreview, setSelectedFileForPreview] = useState<any | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [previewMimeType, setPreviewMimeType] = useState<string>('application/pdf');
  const [isVerifyingFile, setIsVerifyingFile] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isEditingFileCategory, setIsEditingFileCategory] = useState(false);
  const [editCourseCode, setEditCourseCode] = useState('');
  const [editCourseName, setEditCourseName] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editModule, setEditModule] = useState('');
  const [editCategory, setEditCategory] = useState('Study Material');
  const [editTopic, setEditTopic] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'hierarchy'>('list');

  // Modals
  const [isMultiUploadOpen, setIsMultiUploadOpen] = useState(false);
  const [isUploadSyllabusOpen, setIsUploadSyllabusOpen] = useState(false);

  // Categorization review sheet & Edit category state (Requirement 2, 4, 5, 6)
  const [categorizationQueue, setCategorizationQueue] = useState<UnmatchedFileItem[]>([]);
  const [isCategorizationSheetOpen, setIsCategorizationSheetOpen] = useState(false);

  // Recent searches state (Requirement 1)
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem('edutrack_recent_file_searches');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const saveRecentSearch = (query: string) => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    setRecentSearches((prev) => {
      const filtered = prev.filter((s) => s.toLowerCase() !== trimmed.toLowerCase());
      const updated = [trimmed, ...filtered].slice(0, 5);
      try {
        localStorage.setItem('edutrack_recent_file_searches', JSON.stringify(updated));
      } catch (e) {
        console.warn('Failed to save recent search:', e);
      }
      return updated;
    });
  };

  // Header upload direct file picker ref & loading (Requirement 5)
  const headerFileInputRef = useRef<HTMLInputElement>(null);
  const [isHeaderUploading, setIsHeaderUploading] = useState(false);

  // Re-upload replacement file picker ref & loading
  const reuploadFileInputRef = useRef<HTMLInputElement>(null);
  const [isReuploading, setIsReuploading] = useState(false);

  // Auto-file Toast with Undo (Requirement 2 & 3)
  const [autoFileToast, setAutoFileToast] = useState<{
    message: string;
    fileId: string;
    isPaper: boolean;
    courseCode: string;
    courseName?: string;
    category?: string;
  } | null>(null);

  // AI states
  const [summarizingFileId, setSummarizingFileId] = useState<string | null>(null);
  const [noteSummaryMap, setNoteSummaryMap] = useState<Record<string, string>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const availableCourses = useMemo(() => {
    return coursesFromClassesAndSyllabus(classes, syllabus);
  }, [classes, syllabus]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  useEffect(() => {
    if (initialSubTab) {
      if (initialSubTab === 'notes' || initialSubTab === 'papers') {
        setSubTab('files');
        setFileFilter(initialSubTab);
      } else {
        setSubTab(initialSubTab as FilesSubTab);
      }
    }
  }, [initialSubTab]);

  useEffect(() => {
    if (initialCourseCode) setSelectedFolderCourse(initialCourseCode);
    if (initialSubTab === 'syllabus' && initialCourseCode) {
      const exists = syllabus.some(
        (s) => s.courseCode.toUpperCase() === initialCourseCode.toUpperCase()
      );
      if (!exists) {
        setIsUploadSyllabusOpen(true);
      }
    }
  }, [initialCourseCode, initialSubTab, syllabus]);

  // Combined notes & papers with normalized metadata
  const allFiles = useMemo(() => {
    const list: Array<any> = [
      ...notes.map((n) => ({
        ...n,
        isPaper: false,
        displayCategory: n.category || (n.tags && n.tags[0]) || 'Lecture Note',
        displayDate: n.date || (n.createdAt ? new Date(n.createdAt).toLocaleDateString() : 'Recent'),
        displayType: (n.fileType || 'NOTE').toUpperCase(),
      })),
      ...questionPapers.map((p) => ({
        ...p,
        isPaper: true,
        displayCategory: p.category || (p.examType ? `${p.examType.toUpperCase()} Paper` : 'Question Paper'),
        displayDate: p.date || (p.createdAt ? new Date(p.createdAt).toLocaleDateString() : p.year?.toString() || 'Recent'),
        displayType: (p.fileType || 'PDF').toUpperCase(),
      })),
    ];
    return list.sort((a, b) => {
      const timeA = a.createdAt || (a.date ? new Date(a.date).getTime() : 0);
      const timeB = b.createdAt || (b.date ? new Date(b.date).getTime() : 0);
      return timeB - timeA;
    });
  }, [notes, questionPapers]);

  // Check if a file is unsorted (Requirement 5: Unsorted folder)
  const isFileUnsorted = (f: any) => {
    const code = (f.courseCode || '').toUpperCase();
    return (
      code === 'UNSORTED' ||
      f.categorisedBy === 'unsorted' ||
      !code ||
      (code === 'GENERAL' && f.categorisedBy !== 'user')
    );
  };

  const unsortedFiles = useMemo(() => {
    return allFiles.filter(isFileUnsorted);
  }, [allFiles]);

  const unsortedFilesCount = unsortedFiles.length;

  // Recent files (top 4 latest files)
  const recentFiles = useMemo(() => {
    return allFiles.slice(0, 4);
  }, [allFiles]);

  const starredCount = useMemo(() => {
    return allFiles.filter((f) => f.starred).length;
  }, [allFiles]);

  // Subject folders calculation (Includes Unsorted folder with badge if any exist)
  const subjectFolders = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number; isUnsorted?: boolean }>();
    let unsortedCount = 0;

    allFiles.forEach((f) => {
      if (isFileUnsorted(f)) {
        unsortedCount++;
      } else {
        const code = f.courseCode.toUpperCase();
        const existing = map.get(code);
        if (existing) {
          existing.count++;
        } else {
          const KNOWN_COURSE_NAMES: Record<string, string> = {
            MGT1001: 'Ethics and Values',
            MAT1001: 'Calculus for Engineers',
            ECE1003: 'Digital Logic Design',
            EC1003: 'Digital Logic Design',
            CHY1009: 'Chemistry and Environmental Studies',
            CHE1001: 'Engineering Chemistry',
            CSE1012: 'Problem Solving using Python',
            CSE2001: 'Data Structures & Algorithms',
            CSE1001: 'Python Programming',
            PHY1001: 'Engineering Physics',
          };

          const matchClass = classes.find((c) => c.code?.toUpperCase() === code);
          const matchSyllabus = syllabus.find((s) => s.courseCode?.toUpperCase() === code);
          const rawName = matchClass?.title || matchSyllabus?.courseName || f.courseName;
          const resolvedName =
            rawName && rawName.trim().toUpperCase() !== code
              ? rawName
              : KNOWN_COURSE_NAMES[code] || 'Course Materials';
          map.set(code, { code, name: resolvedName, count: 1 });
        }
      }
    });

    const regularFolders = Array.from(map.values()).sort((a, b) => b.count - a.count);

    if (unsortedCount > 0) {
      return [
        { code: 'UNSORTED', name: 'Unsorted Files', count: unsortedCount, isUnsorted: true },
        ...regularFolders,
      ];
    }
    return regularFolders;
  }, [allFiles, classes, syllabus]);

  // Filtered files
  const filteredFiles = useMemo(() => {
    return allFiles.filter((f) => {
      if (selectedFolderCourse) {
        if (selectedFolderCourse === 'UNSORTED') {
          if (!isFileUnsorted(f)) return false;
        } else {
          if (isFileUnsorted(f) || f.courseCode.toUpperCase() !== selectedFolderCourse.toUpperCase()) {
            return false;
          }
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = f.title.toLowerCase().includes(q);
        const matchesCode = f.courseCode.toLowerCase().includes(q);
        const matchesName = (f.courseName || '').toLowerCase().includes(q);
        const matchesFile = (f.fileName || '').toLowerCase().includes(q);
        const matchesContent = (f.content || '').toLowerCase().includes(q);
        const matchesExtracted = (f.extractedText || '').toLowerCase().includes(q);
        const matchesCategory = (f.displayCategory || '').toLowerCase().includes(q);
        const matchesTags = f.tags?.some((t: string) => t.toLowerCase().includes(q));
        if (
          !matchesTitle &&
          !matchesCode &&
          !matchesName &&
          !matchesFile &&
          !matchesContent &&
          !matchesExtracted &&
          !matchesCategory &&
          !matchesTags
        ) {
          return false;
        }
      }
      if (fileFilter === 'recent') {
        return recentFiles.some((rf) => rf.id === f.id);
      }
      if (fileFilter === 'notes') return !f.isPaper;
      if (fileFilter === 'papers') return f.isPaper;
      if (fileFilter === 'starred') return f.starred;
      return true;
    });
  }, [allFiles, selectedFolderCourse, searchQuery, fileFilter, recentFiles]);

  // Hierarchical grouping: Subject -> Module -> Category -> File (Requirement 9)
  const hierarchicalFiles = useMemo(() => {
    const subjectMap = new Map<
      string,
      {
        courseCode: string;
        courseName: string;
        modules: Map<string, Map<string, any[]>>;
      }
    >();

    filteredFiles.forEach((file) => {
      const code = file.courseCode ? file.courseCode.toUpperCase() : 'GENERAL';
      const name = file.courseName || code;
      const mod = file.module || 'General / Unassigned Module';
      const cat = file.category || file.displayCategory || 'Study Material';

      if (!subjectMap.has(code)) {
        subjectMap.set(code, {
          courseCode: code,
          courseName: name,
          modules: new Map(),
        });
      }

      const subjEntry = subjectMap.get(code)!;
      if (!subjEntry.modules.has(mod)) {
        subjEntry.modules.set(mod, new Map());
      }

      const modEntry = subjEntry.modules.get(mod)!;
      if (!modEntry.has(cat)) {
        modEntry.set(cat, []);
      }

      modEntry.get(cat)!.push(file);
    });

    return Array.from(subjectMap.values());
  }, [filteredFiles]);

  const handleClosePreview = () => {
    if (previewObjectUrl) {
      try {
        URL.revokeObjectURL(previewObjectUrl);
      } catch (_) {}
      setPreviewObjectUrl(null);
    }
    setPreviewDataUrl(null);
    setSelectedFileForPreview(null);
    setFileError(null);
    setIsEditingFileCategory(false);
  };

  const handleOpenFile = async (file: any) => {
    triggerHaptic('short');
    if (previewObjectUrl) {
      try {
        URL.revokeObjectURL(previewObjectUrl);
      } catch (_) {}
      setPreviewObjectUrl(null);
    }
    setSelectedFileForPreview(file);
    setIsVerifyingFile(true);
    setFileError(null);
    setPreviewDataUrl(null);
    setEditCourseCode(file.courseCode || '');
    setEditCourseName(file.courseName || '');
    setEditTitle(file.title || '');
    setEditModule(file.module || '');
    setEditCategory(file.category || file.displayCategory || 'Study Material');
    setEditTopic(file.topic || '');
    setIsEditingFileCategory(false);

    try {
      // 1. Try to fetch raw Blob from IndexedDB
      const blobResult = await getFileBlobFromDB(file.id);
      if (blobResult && blobResult.blob && blobResult.blob.size > 0) {
        const objUrl = URL.createObjectURL(blobResult.blob);
        setPreviewObjectUrl(objUrl);
        setPreviewMimeType(blobResult.mimeType || 'application/pdf');
        setIsVerifyingFile(false);
        return;
      }

      // 2. Check in-memory or saved dataUrl
      const inMemoryUrl = file.fileDataUrl || file.fileUrl;
      if (inMemoryUrl && typeof inMemoryUrl === 'string' && inMemoryUrl.startsWith('data:')) {
        setPreviewDataUrl(inMemoryUrl);
        const blob = dataUrlToBlob(inMemoryUrl);
        const objUrl = URL.createObjectURL(blob);
        setPreviewObjectUrl(objUrl);
        setPreviewMimeType(blob.type || 'application/pdf');
        saveFileBlobToDB(file.id, blob, blob.type);
        setIsVerifyingFile(false);
        return;
      }

      // 3. Fallback to getFileAttachment from IndexedDB (string dataUrl)
      const dataUrl = await getFileAttachment(file.id);
      if (dataUrl && typeof dataUrl === 'string' && dataUrl.startsWith('data:')) {
        setPreviewDataUrl(dataUrl);
        const blob = dataUrlToBlob(dataUrl);
        const objUrl = URL.createObjectURL(blob);
        setPreviewObjectUrl(objUrl);
        setPreviewMimeType(blob.type || 'application/pdf');
        saveFileBlobToDB(file.id, blob, blob.type);
        setIsVerifyingFile(false);
        return;
      }

      // 4. Plain text notes
      if (file.content || file.extractedText) {
        setIsVerifyingFile(false);
        return;
      }

      // 5. Missing record -> calm friendly prompt (no raw DB error)
      setFileError(
        "This file isn't stored on this phone anymore. Re-upload it to restore access without losing your subject tags."
      );
    } catch {
      setFileError(
        "This file couldn't be opened from local storage. Tap Re-upload to attach it again."
      );
    } finally {
      setIsVerifyingFile(false);
    }
  };

  /**
   * Re-upload a replacement file for an existing record whose attachment was missing.
   * Attaches the file directly into IndexedDB without losing subject tags or metadata.
   */
  const handleReuploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFiles = e.target.files;
    if (!rawFiles || rawFiles.length === 0 || !selectedFileForPreview) return;
    const file = rawFiles[0];

    setIsReuploading(true);
    triggerHaptic('short');

    try {
      const dataUrl = await readAsDataUrl(file);
      let extracted = '';
      try {
        extracted = await extractTextFromFile(file);
      } catch (err) {
        console.warn('Text extraction fallback for re-upload:', err);
      }

      const fileExtension = file.name.split('.').pop()?.toLowerCase() || '';
      let fileType: any = 'pdf';
      if (['png', 'jpg', 'jpeg', 'webp'].includes(fileExtension)) fileType = 'image';
      else if (['doc', 'docx'].includes(fileExtension)) fileType = 'docx';
      else if (['ppt', 'pptx'].includes(fileExtension)) fileType = 'pptx';
      else if (['txt', 'md'].includes(fileExtension)) fileType = 'text';

      const sizeStr = `${(file.size / (1024 * 1024)).toFixed(1)} MB`;

      // Persist replacement binary in IndexedDB as both Blob and dataUrl
      await saveFileBlobToDB(selectedFileForPreview.id, file, file.type);
      await saveFileAttachment(selectedFileForPreview.id, dataUrl);

      // Create new Object URL and clean up previous
      if (previewObjectUrl) {
        try {
          URL.revokeObjectURL(previewObjectUrl);
        } catch (_) {}
      }
      const newObjUrl = URL.createObjectURL(file);
      setPreviewObjectUrl(newObjUrl);
      setPreviewMimeType(file.type || 'application/pdf');

      // Update parent state
      if (selectedFileForPreview.isPaper) {
        if (onUpdateQuestionPaper) {
          onUpdateQuestionPaper({
            ...selectedFileForPreview,
            fileName: file.name,
            fileSize: sizeStr,
            fileType,
            fileUrl: dataUrl,
            extractedText: extracted || selectedFileForPreview.extractedText,
            isDataMissing: false,
            updatedAt: Date.now(),
          });
        }
      } else {
        if (onUpdateNote) {
          onUpdateNote({
            ...selectedFileForPreview,
            fileName: file.name,
            fileSize: sizeStr,
            fileType,
            fileDataUrl: dataUrl,
            extractedText: extracted || selectedFileForPreview.extractedText,
            isDataMissing: false,
            updatedAt: Date.now(),
          });
        }
      }

      setPreviewDataUrl(dataUrl);
      setFileError(null);
      setSelectedFileForPreview((prev: any) =>
        prev
          ? {
              ...prev,
              fileName: file.name,
              fileSize: sizeStr,
              fileType,
              isDataMissing: false,
            }
          : null
      );
      showToast(`File re-attached and saved as "${file.name}"`);
      triggerHaptic('success');
    } catch (err: any) {
      console.error('Re-upload failed:', err);
      showToast(`Re-upload failed: ${err?.message || 'Could not read file'}`);
    } finally {
      setIsReuploading(false);
      if (reuploadFileInputRef.current) {
        reuploadFileInputRef.current.value = '';
      }
    }
  };

  const openFullscreenBlob = (dataUrl: string, defaultMime = 'application/pdf') => {
    try {
      const parts = dataUrl.split(',');
      const mimeMatch = parts[0].match(/:(.*?);/);
      const mime = mimeMatch ? mimeMatch[1] : defaultMime;
      const b64 = atob(parts[1]);
      const u8 = new Uint8Array(b64.length);
      for (let i = 0; i < b64.length; i++) {
        u8[i] = b64.charCodeAt(i);
      }
      const blob = new Blob([u8], { type: mime });
      const blobUrl = URL.createObjectURL(blob);
      const win = window.open(blobUrl, '_blank');
      if (!win) {
        window.location.href = blobUrl;
      }
    } catch {
      window.open(dataUrl, '_blank');
    }
  };

  const handleDownload = (dataUrl?: string | null, fileName?: string) => {
    if (!dataUrl) {
      showToast('File data is not available.');
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = fileName || 'download';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSummarizeNote = async (file: any) => {
    if (!apiKey) {
      handleAskAIAboutNote(file);
      return;
    }

    setSummarizingFileId(file.id);
    triggerHaptic('short');

    try {
      const textToSummarize = file.extractedText || file.content || `Course file: ${file.title}`;
      const prompt = `You are a university academic tutor. Provide an executive study summary for this course note/paper:
Course: ${file.courseCode} (${file.courseName || ''})
Title: ${file.title}
Content:
${textToSummarize.slice(0, 4000)}

Format with:
1. **Key Concepts & Takeaways** (3 bullet points)
2. **Exam Relevance & High-Yield Focus**
3. **Key Formulas / Definitions Checklist**`;

      const aiText = await generateWithGemini(apiKey, {
        prompt,
        temperature: 0.2,
        maxOutputTokens: 800,
      });

      if (aiText) {
        setNoteSummaryMap((prev) => ({ ...prev, [file.id]: aiText }));
        showToast('Summary generated successfully!');
      } else {
        showToast('Could not generate summary.');
      }
    } catch (err: any) {
      showToast(`Summary error: ${err?.message || 'Check network / API key'}`);
    } finally {
      setSummarizingFileId(null);
    }
  };

  const handleAskAIAboutNote = (file: any) => {
    if (onOpenDoubtAssistant) {
      triggerHaptic('short');
      onOpenDoubtAssistant(
        file.courseCode,
        `Regarding my uploaded ${file.isPaper ? 'question paper' : 'study file'} "${file.title}" (${file.fileName || 'Document'}) for ${file.courseCode}: can you explain the key concepts and quiz me on the most important points?`,
        { fileId: file.id, scopeMode: 'file' }
      );
    }
  };

  const handleSaveFileCategory = () => {
    if (!selectedFileForPreview) return;
    const newCode = editCourseCode.trim().toUpperCase();
    const newName = editCourseName.trim() || newCode;
    const newTitleVal = editTitle.trim() || selectedFileForPreview.title;
    const newModuleVal = editModule.trim() || undefined;
    const newCategoryVal = editCategory.trim() || 'Study Material';
    const newTopicVal = editTopic.trim() || undefined;

    if (selectedFileForPreview.isPaper) {
      if (onUpdateQuestionPaper) {
        onUpdateQuestionPaper({
          ...selectedFileForPreview,
          courseCode: newCode,
          courseName: newName,
          title: newTitleVal,
          module: newModuleVal,
          category: newCategoryVal,
          topic: newTopicVal,
          userEdited: true, // User corrections override automatic classification (Requirement 8)
        });
      }
    } else {
      if (onUpdateNote) {
        onUpdateNote({
          ...selectedFileForPreview,
          courseCode: newCode,
          courseName: newName,
          title: newTitleVal,
          module: newModuleVal,
          category: newCategoryVal,
          topic: newTopicVal,
          userEdited: true, // User corrections override automatic classification (Requirement 8)
        });
      }
    }

    if (selectedFileForPreview) {
      learnFromFileName(selectedFileForPreview.fileName || selectedFileForPreview.title, newCode);
    }

    setSelectedFileForPreview((prev: any) =>
      prev
        ? {
            ...prev,
            courseCode: newCode,
            courseName: newName,
            title: newTitleVal,
            module: newModuleVal,
            category: newCategoryVal,
            topic: newTopicVal,
            userEdited: true,
          }
        : null
    );
    setIsEditingFileCategory(false);
    showToast('Classification updated & saved locally!');
  };

  // Revert auto-filing when student clicks Undo (Requirement 3)
  const handleUndoAutoFile = (toastData: {
    fileId: string;
    isPaper: boolean;
    courseCode: string;
    courseName?: string;
    category?: string;
  }) => {
    triggerHaptic('medium');
    setAutoFileToast(null);

    const target = allFiles.find((f) => f.id === toastData.fileId);
    if (!target) return;

    if (toastData.isPaper) {
      if (onUpdateQuestionPaper) {
        onUpdateQuestionPaper({
          ...target,
          courseCode: 'UNSORTED',
          courseName: 'Unsorted Files',
          categorisedBy: 'unsorted',
          userEdited: false,
        });
      }
    } else {
      if (onUpdateNote) {
        onUpdateNote({
          ...target,
          courseCode: 'UNSORTED',
          courseName: 'Unsorted Files',
          categorisedBy: 'unsorted',
          userEdited: false,
        });
      }
    }

    // Queue file into review bottom sheet so user can pick the right one
    setCategorizationQueue([
      {
        id: target.id,
        name: target.fileName || target.title,
        selectedSubjectId: null,
        selectedType: mapCategoryToFileCategoryType(target.displayCategory || target.category),
        suggestedSubjectId: toastData.courseCode !== 'UNSORTED' ? toastData.courseCode : null,
      },
    ]);
    setIsCategorizationSheetOpen(true);
    showToast('Auto-filing undone. Where should this go?');
  };

  // Direct header icon file upload handler (Requirement 5)
  const handleTriggerHeaderUpload = () => {
    triggerHaptic('short');
    if (headerFileInputRef.current) {
      headerFileInputRef.current.click();
    }
  };

  const handleHeaderFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    triggerHaptic('short');
    setIsHeaderUploading(true);

    const fileList = Array.from(files);
    const learnedKeywords = getLearnedKeywords();
    const unsureItems: UnmatchedFileItem[] = [];

    for (const f of fileList) {
      try {
        const dataUrl = await readAsDataUrl(f);
        const extractedText = await extractTextFromFile(f);
        const catResult = categorizeFile(f.name, availableCourses, learnedKeywords);
        const isConfident = catResult.confidence === 'high';
        const ext = f.name.split('.').pop()?.toLowerCase() || 'pdf';
        const fileType = ['jpg', 'jpeg', 'png', 'webp'].includes(ext)
          ? 'image'
          : ext === 'pdf'
          ? 'pdf'
          : ['doc', 'docx'].includes(ext)
          ? 'doc'
          : ['ppt', 'pptx'].includes(ext)
          ? 'ppt'
          : 'text';
        const sizeMb = f.size / (1024 * 1024);
        const sizeStr = `${sizeMb < 0.1 ? '< 0.1' : sizeMb.toFixed(1)} MB`;
        const dateStr = new Date().toISOString().slice(0, 10);
        const customTitle = f.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');

        if (isConfident && catResult.subjectId) {
          // File silently and show toast with Undo (Requirement 3)
          const course = availableCourses.find(
            (c) => c.id === catResult.subjectId || c.code === catResult.subjectId
          );
          const courseCode = (catResult.matchedCourseCode || catResult.subjectId).toUpperCase();
          const courseName = catResult.matchedCourseName || (course ? course.name : courseCode);
          const type = catResult.type || 'Notes';
          const typeLabel = type === 'Past paper' ? 'Past papers' : type;
          const isPaper = type === 'Past paper';
          const category = mapCategoryTypeToCategory(type);
          const nowTs = Date.now();

          let created: any = null;
          if (isPaper) {
            created = await onAddQuestionPaper({
              title: customTitle,
              courseCode,
              courseName,
              examType: 'pyq',
              year: new Date().getFullYear(),
              fileName: f.name,
              fileSize: sizeStr,
              fileType: fileType as any,
              fileUrl: dataUrl,
              hasSolutions: false,
              notes: extractedText ? extractedText.slice(0, 1000) : undefined,
              extractedText: extractedText || undefined,
              date: dateStr,
              filePath: f.name,
              localUri: f.name,
              subjectId: courseCode,
              category,
              isAutoClassified: true,
              userEdited: false,
              categorisedBy: 'auto',
              type,
              createdAt: nowTs,
              updatedAt: nowTs,
            });
          } else {
            created = await onAddNote({
              title: customTitle,
              courseCode,
              courseName,
              content: extractedText ? extractedText.slice(0, 3000) : '',
              date: dateStr,
              starred: false,
              tags: [category],
              fileName: f.name,
              fileType: fileType as any,
              fileSize: sizeStr,
              fileDataUrl: dataUrl,
              extractedText: extractedText || undefined,
              filePath: f.name,
              localUri: f.name,
              subjectId: courseCode,
              category,
              isAutoClassified: true,
              userEdited: false,
              categorisedBy: 'auto',
              type,
              createdAt: nowTs,
              updatedAt: nowTs,
            });
          }

          if (created?.id) {
            try {
              await saveFileBlobToDB(created.id, f, f.type);
            } catch (_) {}
            const toastInfo = {
              message: `Filed under ${courseName} > ${typeLabel}`,
              fileId: created.id,
              isPaper,
              courseCode,
              courseName,
              category,
            };
            setAutoFileToast(toastInfo);
            setTimeout(() => {
              setAutoFileToast((prev) => (prev?.fileId === toastInfo.fileId ? null : prev));
            }, 8000);
          }
        } else {
          // Unsure file: queue for one review list (Requirement 3 & 5)
          unsureItems.push({
            id: `unsure-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
            name: f.name,
            file: f,
            dataUrl,
            extractedText,
            selectedSubjectId: null,
            selectedType: catResult.type || 'Notes',
            suggestedSubjectId: catResult.subjectId || null,
          });
        }
      } catch (err) {
        console.error('File reading error:', err);
      }
    }

    setIsHeaderUploading(false);

    // Reset file input so user can pick same file if needed
    if (headerFileInputRef.current) {
      headerFileInputRef.current.value = '';
    }

    if (unsureItems.length > 0) {
      // Bulk uploads show one review list for unsure files
      setCategorizationQueue((prev) => [...prev, ...unsureItems]);
      setIsCategorizationSheetOpen(true);
    }
  };

  // Open "Where should this go?" bottom sheet for any file (Requirement 4: Edit category)
  const handleOpenEditCategory = (file: any) => {
    triggerHaptic('short');
    setCategorizationQueue([
      {
        id: file.id,
        name: file.fileName || file.title,
        selectedSubjectId: isFileUnsorted(file) ? null : file.courseCode,
        selectedType: mapCategoryToFileCategoryType(file.displayCategory || file.category),
      },
    ]);
    setIsCategorizationSheetOpen(true);
  };

  // Categorise all unsorted files at once (Requirement 3)
  const handleCategorizeAllUnsorted = () => {
    triggerHaptic('short');
    if (unsortedFiles.length === 0) return;
    setCategorizationQueue(
      unsortedFiles.map((f) => ({
        id: f.id,
        name: f.fileName || f.title,
        selectedSubjectId: null,
        selectedType: mapCategoryToFileCategoryType(f.displayCategory || f.category),
      }))
    );
    setIsCategorizationSheetOpen(true);
  };

  // Apply user-selected category from bottom sheet & learn keywords (Requirement 3, 4, 5)
  const handleApplyCategorization = async (fileId: string, subjectId: string, type: FileCategoryType) => {
    const queueItem = categorizationQueue.find((f) => f.id === fileId);
    const course = availableCourses.find((c) => c.id === subjectId || c.code === subjectId);
    const courseCode = subjectId.toUpperCase();
    const courseName = course ? course.name : courseCode;
    const typeLabel = type === 'Past paper' ? 'Past papers' : type;
    const newCategory = mapCategoryTypeToCategory(type);
    const isPaper = type === 'Past paper';

    if (queueItem && queueItem.dataUrl) {
      // Direct uploaded file from header
      learnFromFileName(queueItem.name, courseCode);
      const customTitle = queueItem.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
      const ext = queueItem.name.split('.').pop()?.toLowerCase() || 'pdf';
      const fileType = ['jpg', 'jpeg', 'png', 'webp'].includes(ext)
        ? 'image'
        : ext === 'pdf'
        ? 'pdf'
        : ['doc', 'docx'].includes(ext)
        ? 'doc'
        : ['ppt', 'pptx'].includes(ext)
        ? 'ppt'
        : 'text';
      const sizeMb = (queueItem.file?.size || 0) / (1024 * 1024);
      const sizeStr = `${sizeMb < 0.1 ? '< 0.1' : sizeMb.toFixed(1)} MB`;
      const dateStr = new Date().toISOString().slice(0, 10);
      const nowTs = Date.now();

      if (isPaper) {
        const created = await onAddQuestionPaper({
          title: customTitle,
          courseCode,
          courseName,
          examType: 'pyq',
          year: new Date().getFullYear(),
          fileName: queueItem.name,
          fileSize: sizeStr,
          fileType: fileType as any,
          fileUrl: queueItem.dataUrl,
          hasSolutions: false,
          notes: queueItem.extractedText ? queueItem.extractedText.slice(0, 1000) : undefined,
          extractedText: queueItem.extractedText || undefined,
          date: dateStr,
          filePath: queueItem.name,
          localUri: queueItem.name,
          subjectId: courseCode,
          category: newCategory,
          isAutoClassified: false,
          userEdited: true,
          categorisedBy: 'user',
          type,
          createdAt: nowTs,
          updatedAt: nowTs,
        });
        if (created?.id && queueItem.file) {
          try {
            await saveFileBlobToDB(created.id, queueItem.file, queueItem.file.type);
          } catch (_) {}
        }
      } else {
        const created = await onAddNote({
          title: customTitle,
          courseCode,
          courseName,
          content: queueItem.extractedText ? queueItem.extractedText.slice(0, 3000) : '',
          date: dateStr,
          starred: false,
          tags: [newCategory],
          fileName: queueItem.name,
          fileType: fileType as any,
          fileSize: sizeStr,
          fileDataUrl: queueItem.dataUrl,
          extractedText: queueItem.extractedText || undefined,
          filePath: queueItem.name,
          localUri: queueItem.name,
          subjectId: courseCode,
          category: newCategory,
          isAutoClassified: false,
          userEdited: true,
          categorisedBy: 'user',
          type,
          createdAt: nowTs,
          updatedAt: nowTs,
        });
        if (created?.id && queueItem.file) {
          try {
            await saveFileBlobToDB(created.id, queueItem.file, queueItem.file.type);
          } catch (_) {}
        }
      }
    } else {
      const target = allFiles.find((f) => f.id === fileId);
      if (target) {
        learnFromFileName(target.fileName || target.title, courseCode);
        if (target.isPaper) {
          if (onUpdateQuestionPaper) {
            onUpdateQuestionPaper({
              ...target,
              courseCode,
              courseName,
              category: newCategory,
              type,
              userEdited: true,
              categorisedBy: 'user',
            });
          }
        } else {
          if (onUpdateNote) {
            onUpdateNote({
              ...target,
              courseCode,
              courseName,
              category: newCategory,
              type,
              userEdited: true,
              categorisedBy: 'user',
            });
          }
        }
      }
    }

    triggerHaptic('success');
    showToast(`Filed under ${courseName} > ${typeLabel}`);
    setCategorizationQueue((prev) => prev.filter((f) => f.id !== fileId));
    if (categorizationQueue.length <= 1) {
      setIsCategorizationSheetOpen(false);
    }
  };

  const handleSkipCategorization = async (fileId: string) => {
    const queueItem = categorizationQueue.find((f) => f.id === fileId);

    if (queueItem && queueItem.dataUrl) {
      // Direct uploaded file skipped: goes to UNSORTED
      const customTitle = queueItem.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
      const ext = queueItem.name.split('.').pop()?.toLowerCase() || 'pdf';
      const fileType = ['jpg', 'jpeg', 'png', 'webp'].includes(ext)
        ? 'image'
        : ext === 'pdf'
        ? 'pdf'
        : ['doc', 'docx'].includes(ext)
        ? 'doc'
        : ['ppt', 'pptx'].includes(ext)
        ? 'ppt'
        : 'text';
      const sizeMb = (queueItem.file?.size || 0) / (1024 * 1024);
      const sizeStr = `${sizeMb < 0.1 ? '< 0.1' : sizeMb.toFixed(1)} MB`;
      const dateStr = new Date().toISOString().slice(0, 10);
      const nowTs = Date.now();
      const isPaper = queueItem.selectedType === 'Past paper';

      if (isPaper) {
        await onAddQuestionPaper({
          title: customTitle,
          courseCode: 'UNSORTED',
          courseName: 'Unsorted Files',
          examType: 'pyq',
          year: new Date().getFullYear(),
          fileName: queueItem.name,
          fileSize: sizeStr,
          fileType: fileType as any,
          fileUrl: queueItem.dataUrl,
          hasSolutions: false,
          notes: queueItem.extractedText ? queueItem.extractedText.slice(0, 1000) : undefined,
          extractedText: queueItem.extractedText || undefined,
          date: dateStr,
          filePath: queueItem.name,
          localUri: queueItem.name,
          subjectId: 'UNSORTED',
          category: 'Question Paper',
          isAutoClassified: false,
          userEdited: false,
          categorisedBy: 'unsorted',
          type: 'Past paper',
          createdAt: nowTs,
          updatedAt: nowTs,
        });
      } else {
        await onAddNote({
          title: customTitle,
          courseCode: 'UNSORTED',
          courseName: 'Unsorted Files',
          content: queueItem.extractedText ? queueItem.extractedText.slice(0, 3000) : '',
          date: dateStr,
          starred: false,
          tags: ['Unsorted'],
          fileName: queueItem.name,
          fileType: fileType as any,
          fileSize: sizeStr,
          fileDataUrl: queueItem.dataUrl,
          extractedText: queueItem.extractedText || undefined,
          filePath: queueItem.name,
          localUri: queueItem.name,
          subjectId: 'UNSORTED',
          category: 'Study Material',
          isAutoClassified: false,
          userEdited: false,
          categorisedBy: 'unsorted',
          type: 'Other',
          createdAt: nowTs,
          updatedAt: nowTs,
        });
      }
      showToast('Filed under Unsorted');
    } else {
      const target = allFiles.find((f) => f.id === fileId);
      if (target) {
        if (target.isPaper) {
          if (onUpdateQuestionPaper) {
            onUpdateQuestionPaper({
              ...target,
              courseCode: 'UNSORTED',
              courseName: 'Unsorted Files',
              categorisedBy: 'unsorted',
            });
          }
        } else {
          if (onUpdateNote) {
            onUpdateNote({
              ...target,
              courseCode: 'UNSORTED',
              courseName: 'Unsorted Files',
              categorisedBy: 'unsorted',
            });
          }
        }
      }
    }

    setCategorizationQueue((prev) => prev.filter((f) => f.id !== fileId));
    if (categorizationQueue.length <= 1) {
      setIsCategorizationSheetOpen(false);
    }
  };

  return (
    <div className="space-y-4 font-sans">
      {/* Auto-Filed Notification with Undo Button (Requirement 2) */}
      {autoFileToast && (
        <div className="p-3 rounded-2xl bg-[var(--card)] border border-[var(--acc)] text-xs text-[var(--ink)] font-medium flex items-center justify-between shadow-md animate-slide-up">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="truncate">{autoFileToast.message}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 ml-2">
            <button
              type="button"
              onClick={() => handleUndoAutoFile(autoFileToast)}
              className="px-2.5 py-1 rounded-xl bg-amber-500/15 text-amber-500 hover:bg-amber-500/25 border border-amber-500/30 font-bold text-xs flex items-center gap-1 cursor-pointer active:scale-95"
            >
              <Undo2 className="w-3 h-3" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={() => setAutoFileToast(null)}
              className="p-1 text-[var(--mut)] hover:text-[var(--ink)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Regular Toast Alert */}
      {toastMessage && (
        <div className="p-3 rounded-xl bg-[var(--card)] border border-[var(--acc)]/30 text-xs text-[var(--ink)] font-medium flex items-center justify-between shadow-sm">
          <span>{toastMessage}</span>
          <button onClick={() => setToastMessage(null)} className="text-[var(--mut)] hover:text-[var(--ink)] ml-2 p-1 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 1. STICKY HEADER WITH UPLOAD ACTIONS (Requirement 5) */}
      <div className="sticky top-0 z-20 bg-[var(--bg)]/95 backdrop-blur-md pt-1 pb-2.5 -mx-4 px-4 border-b border-[var(--line)]/60 mb-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--ink)] truncate">
              Academic Library
            </h1>
            <p className="text-xs text-[var(--mut)] mt-0.5 truncate">
              {notes.length} notes · {questionPapers.length} papers · {syllabus.length} syllabi
            </p>
          </div>

          {/* Hidden input for direct header upload */}
          <input
            type="file"
            multiple
            ref={headerFileInputRef}
            onChange={handleHeaderFilesSelected}
            className="hidden"
            accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.png,.jpg,.jpeg,.webp"
          />

          {/* Action Buttons: Upload Files (Header icon) & Upload Syllabus */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => {
                triggerHaptic('short');
                setIsUploadSyllabusOpen(true);
              }}
              className="px-3 py-2 min-h-[44px] rounded-2xl bg-[var(--card2)] text-[var(--ink)] border border-[var(--line)] text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer hover:border-[var(--acc)]/40"
              title="Upload Syllabus"
            >
              <BookOpen className="w-3.5 h-3.5 text-[var(--acc)]" />
              <span className="hidden sm:inline">Syllabus</span>
            </button>

            <button
              onClick={handleTriggerHeaderUpload}
              disabled={isHeaderUploading}
              className="px-4 py-2 min-h-[48px] rounded-xl bg-[var(--acc)] text-white text-sm font-semibold flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer hover:opacity-95 disabled:opacity-50"
              title="Add file"
            >
              {isHeaderUploading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>Add</span>
            </button>
          </div>
        </div>

      </div>

      {/* 1. Unified Search Bar at the top (file names and contents) with recent searches */}
      <div className="space-y-2">
        <div className="relative">
          <input
            type="text"
            placeholder="Search file names and contents..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                saveRecentSearch(searchQuery);
              }
            }}
            className="w-full py-2.5 pl-9 pr-9 rounded-2xl bg-[var(--card)] text-xs text-[var(--ink)] placeholder-[var(--mut)] border border-[var(--line)] shadow-sm focus:outline-none focus:border-[var(--acc)]/60 min-h-[44px]"
          />
          <Search className="w-4 h-4 text-[var(--mut)] absolute left-3 top-3.5 pointer-events-none" />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="p-1 rounded-full text-[var(--mut)] hover:text-[var(--ink)] absolute right-2.5 top-3 min-w-[28px] min-h-[28px] flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Recent Searches Chips */}
        {recentSearches.length > 0 && !searchQuery.trim() && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[10px] font-bold text-[var(--mut)] uppercase tracking-wider">
              Recent:
            </span>
            {recentSearches.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setSearchQuery(term);
                }}
                className="px-2.5 py-1 rounded-xl bg-[var(--card)] border border-[var(--line)] text-xs text-[var(--ink)] hover:border-[var(--acc)]/50 active:scale-95 transition-all cursor-pointer flex items-center gap-1 min-h-[32px]"
              >
                <Clock className="w-2.5 h-2.5 text-[var(--mut)]" />
                <span>{term}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setRecentSearches([]);
                localStorage.removeItem('edutrack_recent_file_searches');
              }}
              className="text-[10px] text-[var(--mut)] hover:text-[var(--bad)] font-medium px-1 cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}

        {/* Wrapping Filter Chips Below Search Bar (no horizontal scroll) */}
        <div className="flex flex-wrap gap-1.5 w-full pb-1 pt-0.5">
          {[
            { id: 'all', label: `All Files (${allFiles.length})` },
            { id: 'notes', label: `Notes (${notes.length})` },
            { id: 'papers', label: `Past Papers (${questionPapers.length})` },
            { id: 'syllabus', label: `Syllabus (${syllabus.length})` },
            { id: 'bank', label: `Q-Bank (${bankQuestions.length})` },
            { id: 'revision', label: `Cards (${revisionCards.length})` },
            { id: 'starred', label: `Starred (${starredCount})` },
          ].map((chip) => {
            const isSubTabChip = ['syllabus', 'bank', 'revision'].includes(chip.id);
            const isActive = isSubTabChip
              ? (subTab as string) === chip.id
              : (subTab as string) === 'files' && fileFilter === chip.id;
            return (
              <button
                key={chip.id}
                onClick={() => {
                  triggerHaptic('short');
                  if (isSubTabChip) {
                    setSubTab(chip.id as FilesSubTab);
                  } else {
                    setSubTab('files');
                    setFileFilter(chip.id as FileCategoryFilter);
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer min-h-[36px] shrink-0 ${
                  isActive
                    ? 'bg-[var(--acc)] text-white shadow-sm'
                    : 'bg-[var(--card)] text-[var(--mut)] border border-[var(--line)] hover:text-[var(--ink)]'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ═════════════════ SUB-TAB: FILES (Unified Notes & Papers) ═════════════════ */}
      {subTab === 'files' && (
        <div className="space-y-4">

          {/* 2. Subject Folders in a 2-column grid (Requirement 2) */}
          {subjectFolders.length > 0 && (
            <div>
              <div className="text-[11px] uppercase tracking-wider font-bold text-[var(--mut)] mb-2 px-0.5">
                Subject Folders
              </div>
              <div className="grid grid-cols-2 gap-3">
                {subjectFolders.map((f) => {
                  const isSelected = selectedFolderCourse?.toUpperCase() === f.code;
                  const isUnsorted = f.isUnsorted || f.code === 'UNSORTED';
                  const subjectColor = isUnsorted ? '#f59e0b' : getSubjectColor(f.code, classes, syllabus);

                  return (
                    <div
                      key={f.code}
                      onClick={() => {
                        triggerHaptic('short');
                        setSelectedFolderCourse(isSelected ? null : f.code);
                      }}
                      style={{
                        borderLeftColor: subjectColor,
                        backgroundColor: isSelected
                          ? `color-mix(in srgb, ${subjectColor} 12%, transparent)`
                          : undefined,
                      }}
                      className={`p-3.5 rounded-2xl border border-l-4 transition-all cursor-pointer relative min-h-[72px] flex flex-col justify-between ${
                        isUnsorted
                          ? isSelected
                            ? 'border-amber-500 shadow-sm'
                            : 'bg-amber-500/[0.06] border-amber-500/40 hover:border-amber-500 text-[var(--ink)]'
                          : isSelected
                          ? 'border-[var(--acc)] shadow-sm'
                          : 'bg-[var(--card)] border-[var(--line)] hover:border-[var(--acc)]/40 text-[var(--ink)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          style={{ color: subjectColor }}
                          className="font-mono text-xs font-bold truncate min-w-0"
                        >
                          {f.code}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 font-mono text-[10px] font-semibold shrink-0 whitespace-nowrap shadow-2xs">
                          {f.count} {f.count === 1 ? 'file' : 'files'}
                        </span>
                      </div>
                      <span className="text-xs text-[var(--ink)] font-semibold block truncate mt-1.5" title={f.name}>
                        {f.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Unsorted Files Prompt Banner (Requirement 3: Uncategorised files go to Unsorted) */}
          {selectedFolderCourse === 'UNSORTED' && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                <div className="min-w-0">
                  <span className="font-bold text-xs text-[var(--ink)] block truncate">
                    {unsortedFilesCount} Unsorted {unsortedFilesCount === 1 ? 'File' : 'Files'}
                  </span>
                  <span className="text-[10px] text-[var(--mut)] block truncate">
                    Files without a subject match are kept here. Categorise them to train auto-detection.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCategorizeAllUnsorted}
                className="px-3 py-2 min-h-[40px] rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold shadow-sm active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                Categorise All
              </button>
            </div>
          )}

          {/* Active folder filter indicator */}
          {selectedFolderCourse && selectedFolderCourse !== 'UNSORTED' && (
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--accsoft)] text-[var(--acc)] text-xs">
              <span>Showing files for <strong>{selectedFolderCourse}</strong></span>
              <button
                onClick={() => setSelectedFolderCourse(null)}
                className="text-[11px] font-bold text-[var(--ink)] hover:underline cursor-pointer"
              >
                Clear Filter
              </button>
            </div>
          )}

          {/* 3. Vertical list of recent files with subject colour on each file row (Requirement 2) */}
          {fileFilter === 'all' && !searchQuery.trim() && !selectedFolderCourse && recentFiles.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between px-0.5">
                <div className="text-[11px] uppercase tracking-wider font-bold text-[var(--mut)] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[var(--acc)]" />
                  <span>Recent Files</span>
                </div>
                <button
                  onClick={() => setFileFilter('recent')}
                  className="text-[11px] text-[var(--acc)] font-medium hover:underline cursor-pointer"
                >
                  View all ({recentFiles.length})
                </button>
              </div>
              <div className="flex flex-col gap-2.5 w-full">
                {recentFiles.map((rf) => {
                  const subjectColor = isFileUnsorted(rf)
                    ? '#f59e0b'
                    : getSubjectColor(rf.courseCode, classes, syllabus);
                  return (
                    <div
                      key={`recent-${rf.id}`}
                      onClick={() => handleOpenFile(rf)}
                      style={{ borderLeftColor: subjectColor }}
                      className="p-3.5 rounded-2xl bg-[var(--card)] border border-[var(--line)] border-l-4 hover:border-[var(--acc)]/40 transition-all cursor-pointer flex items-center gap-3 shadow-sm min-h-[48px]"
                    >
                      <div
                        style={{
                          backgroundColor: `color-mix(in srgb, ${subjectColor} 15%, transparent)`,
                          color: subjectColor,
                        }}
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      >
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-[var(--ink)] truncate flex items-center gap-1.5">
                          <span className="truncate">{rf.fileName || rf.title}</span>
                          {rf.isDataMissing && (
                            <span className="text-[9px] font-semibold text-[var(--bad)] bg-[var(--badbg)] px-1.5 py-0.2 rounded border border-[var(--badl)] shrink-0">
                              Missing
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[var(--mut)] truncate flex items-center gap-1.5 mt-0.5">
                          <span
                            style={{
                              backgroundColor: `color-mix(in srgb, ${subjectColor} 15%, transparent)`,
                              color: subjectColor,
                            }}
                            className="px-1.5 py-0.5 rounded font-semibold text-[9px] font-mono"
                          >
                            {rf.courseCode}
                          </span>
                          <span>•</span>
                          <span>{rf.displayDate}</span>
                          {rf.fileSize && <span>• {rf.fileSize}</span>}
                        </div>
                      </div>
                      <div className="shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenFile(rf);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[var(--card2)] text-[var(--acc)] text-xs font-semibold border border-[var(--line)] hover:border-[var(--acc)]/50 transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Open</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Files List Header & View Mode Toggle (Requirement 9: Subject -> Module -> Category -> File) */}
          <div className="flex items-center justify-between px-0.5 pt-1">
            <span className="text-[11px] uppercase tracking-wider font-bold text-[var(--mut)]">
              {fileFilter === 'recent' ? 'Recent Files' : fileFilter === 'starred' ? 'Starred Files' : 'All Files'} ({filteredFiles.length})
            </span>

            <div className="flex items-center gap-1 bg-[var(--card)] p-0.5 rounded-xl border border-[var(--line)]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setViewMode('list');
                }}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-[var(--acc)] text-white shadow-sm'
                    : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                List
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setViewMode('hierarchy');
                }}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                  viewMode === 'hierarchy'
                    ? 'bg-[var(--acc)] text-white shadow-sm'
                    : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                <Layers className="w-3 h-3" />
                <span>Hierarchy</span>
              </button>
            </div>
          </div>

          {/* Files List / Hierarchy View */}
          {filteredFiles.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-center space-y-3">
              <FileText className="w-10 h-10 text-[var(--mut)] mx-auto opacity-40" />
              <div>
                <h3 className="font-bold text-sm text-[var(--ink)]">No files found</h3>
                <p className="text-xs text-[var(--mut)] mt-0.5">
                  Upload lecture notes, past exam papers, or syllabus documents.
                </p>
              </div>
              <button
                onClick={() => setIsMultiUploadOpen(true)}
                className="px-4 py-2 rounded-xl bg-[var(--acc)] text-white text-xs font-semibold shadow-sm inline-flex items-center space-x-1.5 cursor-pointer active:scale-95"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Upload Files</span>
              </button>
            </div>
          ) : viewMode === 'hierarchy' ? (
            /* Requirement 9: Subject -> Module -> Category -> File Hierarchical View */
            <div className="space-y-4">
              {hierarchicalFiles.map((subj) => (
                <div
                  key={subj.courseCode}
                  className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-sm space-y-3"
                >
                  {/* Subject Header */}
                  <div className="flex items-center justify-between pb-2 border-b border-[var(--line)]">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-[var(--accsoft)] flex items-center justify-center text-[var(--acc)]">
                        <BookOpen className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="font-bold text-xs text-[var(--ink)] block">
                          {subj.courseName}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--mut)] block">
                          [{subj.courseCode}]
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Modules in this Subject */}
                  <div className="space-y-3 pl-1">
                    {Array.from(subj.modules.entries()).map(([modTitle, catMap]) => (
                      <div
                        key={modTitle}
                        className="p-3 rounded-xl bg-[var(--card2)]/50 border border-[var(--line)] space-y-2.5"
                      >
                        <div className="flex items-center gap-1.5 font-bold text-xs text-[var(--ink)]">
                          <Layers className="w-3.5 h-3.5 text-[var(--acc)] shrink-0" />
                          <span>{modTitle}</span>
                        </div>

                        {/* Categories inside this Module */}
                        <div className="space-y-2 pl-2 border-l-2 border-[var(--acc)]/25">
                          {Array.from(catMap.entries()).map(([categoryName, files]) => (
                            <div key={categoryName} className="space-y-1.5">
                              <div className="text-[11px] font-semibold text-[var(--mut)] flex items-center gap-1.5">
                                <Folder className="w-3.5 h-3.5 text-indigo-500/70 shrink-0" />
                                <span>{categoryName}</span>
                                <span className="text-[10px] font-mono">({files.length})</span>
                              </div>

                              {/* Files inside this Category */}
                              <div className="space-y-1.5">
                                {files.map((file) => (
                                  <div
                                    key={file.id}
                                    onClick={() => handleOpenFile(file)}
                                    className="p-2.5 rounded-xl bg-[var(--card)] border border-[var(--line)] hover:border-[var(--acc)]/40 transition-all flex items-center justify-between gap-2 cursor-pointer shadow-sm"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5">
                                        <FileText className="w-3.5 h-3.5 text-[var(--acc)] shrink-0" />
                                        <span className="font-semibold text-xs text-[var(--ink)] truncate">
                                          {file.title}
                                        </span>
                                      </div>
                                      <div className="text-[10px] text-[var(--mut)] flex items-center gap-1.5 mt-0.5 pl-5">
                                        <span className="truncate max-w-[160px]">{file.fileName || file.title}</span>
                                        <span>·</span>
                                        <span>{file.fileSize || file.displayDate}</span>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {file.topic && (
                                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 font-medium inline-flex items-center gap-1">
                                          <Tag className="w-2.5 h-2.5" />
                                          <span>{file.topic}</span>
                                        </span>
                                      )}
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleOpenFile(file);
                                        }}
                                        className="p-1 rounded-lg text-[var(--mut)] hover:text-[var(--acc)] hover:bg-[var(--card2)] transition-colors cursor-pointer"
                                        title="Open File"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleOpenEditCategory(file);
                                        }}
                                        className="p-1 rounded-lg text-[var(--mut)] hover:text-[var(--acc)] hover:bg-[var(--card2)] transition-colors cursor-pointer"
                                        title="Edit Category"
                                      >
                                        <Tag className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-3 w-full">
              {filteredFiles.map((file) => {
                const summary = noteSummaryMap[file.id];
                const fileTypeTag = (file.fileType || (file.isPaper ? 'PDF' : 'NOTE')).toUpperCase();
                const isUnsorted = isFileUnsorted(file);
                const subjectColor = isUnsorted ? '#f59e0b' : getSubjectColor(file.courseCode, classes, syllabus);

                return (
                  <div
                    key={file.id}
                    onClick={() => handleOpenFile(file)}
                    style={{ borderLeftColor: subjectColor }}
                    className={`p-4 rounded-2xl border border-l-4 shadow-sm space-y-2.5 transition-all cursor-pointer ${
                      isUnsorted
                        ? 'bg-amber-500/[0.04] border-amber-500/30 hover:border-amber-500'
                        : 'bg-[var(--card)] border-[var(--line)] hover:border-[var(--acc)]/40'
                    }`}
                  >
                    {/* Top Row: Course Code, Module, File Type Badge, Category, Topic, Star, Delete */}
                    <div className="flex items-start justify-between">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {isUnsorted ? (
                          <span className="font-mono text-xs font-bold text-amber-500 bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 rounded-md flex items-center gap-1">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            <span>UNSORTED</span>
                          </span>
                        ) : (
                          <span
                            style={{
                              backgroundColor: `color-mix(in srgb, ${subjectColor} 15%, transparent)`,
                              color: subjectColor,
                              borderColor: `color-mix(in srgb, ${subjectColor} 30%, transparent)`,
                            }}
                            className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-md border"
                          >
                            {file.courseCode}
                          </span>
                        )}
                        {file.module && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-[var(--card2)] text-[var(--ink)] border border-[var(--line)] flex items-center gap-1">
                            <Layers className="w-2.5 h-2.5 text-[var(--mut)]" />
                            <span>{file.module}</span>
                          </span>
                        )}
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[var(--card2)] border border-[var(--line)] text-[var(--ink)]">
                          {fileTypeTag}
                        </span>
                        {file.displayCategory && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-[var(--card2)] text-[var(--mut)] border border-[var(--line)]">
                            {file.displayCategory}
                          </span>
                        )}
                        {file.topic && (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 inline-flex items-center gap-1">
                            <Tag className="w-2.5 h-2.5" />
                            <span>{file.topic}</span>
                          </span>
                        )}
                        {file.isPaper && file.examType && (
                          <span className="text-[10px] font-semibold text-[var(--warn)] bg-[var(--warn)]/15 px-2 py-0.5 rounded-md uppercase">
                            {file.examType} {file.year || ''}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center space-x-1">
                        {!file.isPaper && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleStarNote(file.id);
                            }}
                            className="p-1 rounded-lg text-[var(--mut)] hover:text-amber-400 transition-colors cursor-pointer"
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                file.starred ? 'text-amber-400 fill-amber-400' : ''
                              }`}
                            />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            triggerHaptic('short');
                            if (window.confirm(`Are you sure you want to delete "${file.title}"?`)) {
                              file.isPaper ? onDeleteQuestionPaper(file.id) : onDeleteNote(file.id);
                            }
                          }}
                          className="p-1 rounded-lg text-[var(--mut)] hover:text-[var(--bad)] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Title & Metadata (Filename, Subject, Date, Size) */}
                    <div>
                      <h3 className="font-bold text-sm text-[var(--ink)] truncate flex items-center gap-1.5">
                        <span>{file.title}</span>
                        {file.isDataMissing && (
                          <span className="text-[10px] font-semibold text-[var(--bad)] bg-[var(--badbg)] px-2 py-0.5 rounded-md border border-[var(--badl)] shrink-0">
                            Data missing
                          </span>
                        )}
                      </h3>
                      <p className="text-[11px] text-[var(--mut)] mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="font-medium text-[var(--ink)] truncate max-w-[200px]">{file.fileName || file.title}</span>
                        {file.courseName && file.courseName !== file.courseCode && (
                          <span>· {file.courseName}</span>
                        )}
                        {file.fileSize && <span>· {file.fileSize}</span>}
                        {file.displayDate && <span>· Uploaded {file.displayDate}</span>}
                      </p>
                      {file.isDataMissing && (
                        <div className="text-[11px] font-medium text-[var(--bad)] flex items-center gap-1 mt-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          <span>File data missing on this device · Tap to re-upload</span>
                        </div>
                      )}
                    </div>

                    {/* Content / Extracted Text preview */}
                    {(file.content || file.extractedText) && (
                      <p className="text-xs text-[var(--mut)] line-clamp-2 leading-relaxed bg-[var(--card2)]/40 p-2.5 rounded-xl border border-[var(--line)]">
                        {file.content || file.extractedText}
                      </p>
                    )}

                    {/* AI Summary Drawer if generated */}
                    {summary && (
                      <div className="p-3 rounded-xl bg-[var(--card2)] border border-[var(--acc)]/30 text-xs space-y-1.5 animate-fade-in">
                        <div className="font-semibold text-[var(--acc)] flex items-center space-x-1">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Executive Study Summary</span>
                        </div>
                        <div className="text-[var(--ink)] whitespace-pre-wrap leading-relaxed text-[11px]">
                          {summary}
                        </div>
                      </div>
                    )}

                    {/* Contextual Action Bar */}
                    <div className="pt-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--line)]">
                      {/* Dedicated Open Button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenFile(file);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[var(--acc)] text-white text-xs font-semibold shadow-xs flex items-center space-x-1 hover:opacity-90 active:scale-95 transition-all cursor-pointer"
                        title="Open file preview"
                      >
                        <Eye className="w-3 h-3 text-white" />
                        <span>Open</span>
                      </button>

                      {/* Requirement 6: Edit Category on every file */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenEditCategory(file);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold border flex items-center space-x-1 transition-all cursor-pointer ${
                          isUnsorted
                            ? 'bg-amber-500 text-white border-amber-500 shadow-sm'
                            : 'bg-[var(--card2)] text-[var(--ink)] border-[var(--line)] hover:border-[var(--acc)]/50'
                        }`}
                        title="Edit classification"
                      >
                        <Tag className="w-3 h-3 text-current" />
                        <span>{isUnsorted ? 'Categorise' : 'Edit Category'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSummarizeNote(file);
                        }}
                        disabled={summarizingFileId === file.id}
                        className="px-2.5 py-1 rounded-lg bg-[var(--card2)] text-[var(--acc)] text-xs font-semibold border border-[var(--line)] flex items-center space-x-1 hover:bg-[var(--line)] transition-all cursor-pointer"
                      >
                        {summarizingFileId === file.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Sparkles className="w-3 h-3" />
                        )}
                        <span>Summarize</span>
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAskAIAboutNote(file);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs flex items-center space-x-1.5 active:scale-95 transition-all cursor-pointer ml-auto"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-indigo-200" />
                        <span>Study</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}


      {/* ═════════════════ SUB-TAB: SYLLABUS (Requirement 2) ═════════════════ */}
      {subTab === 'syllabus' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[var(--ink)]">Curriculum & Syllabi</h2>
              <p className="text-xs text-[var(--mut)]">
                {syllabus.length} {syllabus.length === 1 ? 'subject' : 'subjects'} with tracked modules
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('short');
                setIsUploadSyllabusOpen(true);
              }}
              className="px-3.5 py-2 rounded-2xl bg-[var(--acc)] text-white text-xs font-semibold flex items-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Upload Syllabus</span>
            </button>
          </div>

          {syllabus.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-center space-y-3">
              <BookOpen className="w-10 h-10 text-[var(--mut)] mx-auto opacity-40" />
              <div>
                <h3 className="font-bold text-sm text-[var(--ink)]">No syllabi added yet</h3>
                <p className="text-xs text-[var(--mut)] mt-0.5">
                  Upload course syllabus PDFs, images, or outlines to track units & topics.
                </p>
              </div>
              <button
                onClick={() => setIsUploadSyllabusOpen(true)}
                className="px-4 py-2 rounded-xl bg-[var(--acc)] text-white text-xs font-semibold shadow-sm inline-flex items-center space-x-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Upload Syllabus Now</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {syllabus.map((subj) => {
                const completedCount = (subj.modules || []).filter((m) => m.completed).length;
                const totalCount = subj.modules?.length || 0;
                const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

                return (
                  <div
                    key={subj.id || subj.courseCode}
                    className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] shadow-sm space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[var(--acc)] bg-[var(--accsoft)] px-2 py-0.5 rounded-md">
                            {subj.courseCode}
                          </span>
                          <span className="font-bold text-sm text-[var(--ink)]">{subj.courseName}</span>
                        </div>
                        <div className="text-[11px] text-[var(--mut)] mt-1">
                          {completedCount} of {totalCount} modules completed ({pct}%)
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('short');
                            if (onOpenDoubtAssistant) {
                              onOpenDoubtAssistant(
                                subj.courseCode,
                                `Explain the key topics and exam focus areas from my syllabus for ${subj.courseName} (${subj.courseCode}).`
                              );
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-[var(--acc)] hover:bg-[var(--line)] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          title="Ask AI about this syllabus"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Ask AI</span>
                        </button>
                        {onDeleteSyllabus && (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete syllabus for ${subj.courseCode}?`)) {
                                onDeleteSyllabus(subj.id || subj.courseCode);
                              }
                            }}
                            className="p-1.5 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-[var(--mut)] hover:text-[var(--bad)] cursor-pointer"
                            title="Delete Syllabus"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="h-2 rounded-full bg-[var(--card2)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--acc)] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {/* Modules list */}
                    <div className="space-y-2 pt-1">
                      {(subj.modules || []).map((mod, modIdx) => (
                        <div
                          key={mod.id || modIdx}
                          className="p-3 rounded-xl bg-[var(--card2)] border border-[var(--line)] space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={mod.completed}
                                onChange={() => {
                                  if (onSaveSyllabus) {
                                    const updatedMods = subj.modules.map((m) =>
                                      m.id === mod.id ? { ...m, completed: !m.completed } : m
                                    );
                                    onSaveSyllabus({ ...subj, modules: updatedMods });
                                  }
                                }}
                                className="rounded border-[var(--line)] text-[var(--acc)] focus:ring-[var(--acc)] w-4 h-4"
                              />
                              <span
                                className={`font-semibold text-xs ${
                                  mod.completed ? 'line-through text-[var(--mut)]' : 'text-[var(--ink)]'
                                }`}
                              >
                                {mod.title}
                              </span>
                            </label>
                          </div>

                          {/* Topics badges */}
                          {mod.topics && mod.topics.length > 0 && (
                            <div className="flex flex-wrap gap-1 pl-6">
                              {mod.topics.map((t, tIdx) => (
                                <span
                                  key={tIdx}
                                  onClick={() => {
                                    if (onSelectTag) onSelectTag(t);
                                  }}
                                  className="px-2 py-0.5 rounded-md bg-[var(--card)] border border-[var(--line)] text-[10px] text-[var(--ink)] hover:border-[var(--acc)] cursor-pointer"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ═════════════════ SUB-TAB: QUESTION BANK ═════════════════ */}
      {subTab === 'bank' && (
        <QuestionBankView
          questions={bankQuestions}
          classes={classes}
          onAddQuestion={onAddBankQuestion || (() => {})}
          onUpdateQuestion={onUpdateBankQuestion || (() => {})}
          onDeleteQuestion={onDeleteBankQuestion || (() => {})}
          onSelectTag={onSelectTag || (() => {})}
          onAddRevisionCard={onAddRevisionCard || (() => {})}
          apiKey={apiKey}
          onBack={() => setSubTab('files')}
        />
      )}

      {/* ═════════════════ SUB-TAB: FLASHCARDS ═════════════════ */}
      {subTab === 'revision' && (
        <RevisionCardsView
          cards={revisionCards}
          classes={classes}
          syllabus={syllabus}
          notes={notes}
          apiKey={apiKey}
          onAddCard={onAddRevisionCard || (() => {})}
          onToggleFavorite={onToggleFavoriteCard || (() => {})}
          onDeleteCard={onDeleteRevisionCard || (() => {})}
          onCardViewed={onCardViewed || (() => {})}
          onSelectTag={onSelectTag || (() => {})}
          onBack={() => setSubTab('files')}
        />
      )}

      {/* File Preview & Details Modal (Requirement 1 & 4) */}
      {selectedFileForPreview && (() => {
        const activePreviewUrl = previewObjectUrl || previewDataUrl;
        const isPdf = selectedFileForPreview.fileType === 'pdf' ||
                      selectedFileForPreview.isPaper ||
                      previewMimeType?.includes('pdf') ||
                      selectedFileForPreview.fileName?.toLowerCase().endsWith('.pdf');
        const isImage = selectedFileForPreview.fileType === 'image' ||
                        previewMimeType?.startsWith('image/') ||
                        /\.(png|jpe?g|webp|gif|svg)$/i.test(selectedFileForPreview.fileName || '');
        const subjectColor = getSubjectColor(selectedFileForPreview.courseCode, classes, syllabus);

        return (
          <EduModal
            isOpen={!!selectedFileForPreview}
            onClose={handleClosePreview}
            title={selectedFileForPreview.title}
            subtitle={`${selectedFileForPreview.courseCode} · ${
              selectedFileForPreview.isPaper
                ? `${selectedFileForPreview.examType?.toUpperCase() || 'EXAM'} ${selectedFileForPreview.year || ''}`
                : 'Lecture Note'
            }`}
            icon={<FileText className="w-4 h-4 text-[var(--acc)]" />}
          >
            <div className="space-y-4 text-xs font-sans">
              {/* Header Toolbar: Subject Badge, Open in New Tab, Download, Edit Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--line)]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    style={{
                      backgroundColor: `color-mix(in srgb, ${subjectColor} 15%, transparent)`,
                      color: subjectColor,
                      borderColor: `color-mix(in srgb, ${subjectColor} 30%, transparent)`,
                    }}
                    className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg border"
                  >
                    {selectedFileForPreview.courseCode}
                  </span>
                  <span className="text-[11px] font-semibold text-[var(--ink)] bg-[var(--card2)] px-2.5 py-1 rounded-lg border border-[var(--line)]">
                    {(selectedFileForPreview.fileType || (selectedFileForPreview.isPaper ? 'PDF' : 'NOTE')).toUpperCase()}
                  </span>
                  {selectedFileForPreview.fileSize && (
                    <span className="text-[11px] text-[var(--mut)] bg-[var(--card2)] px-2.5 py-1 rounded-lg border border-[var(--line)]">
                      {selectedFileForPreview.fileSize}
                    </span>
                  )}
                  {selectedFileForPreview.date && (
                    <span className="text-[11px] text-[var(--mut)] bg-[var(--card2)] px-2.5 py-1 rounded-lg border border-[var(--line)]">
                      {selectedFileForPreview.date}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 ml-auto">
                  {activePreviewUrl && (
                    <>
                      <a
                        href={activePreviewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-[var(--acc)] text-white text-xs font-semibold flex items-center gap-1 shadow-sm hover:opacity-90 active:scale-95 transition-all cursor-pointer"
                        title="Open in New Tab"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Open in New Tab</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleDownload(activePreviewUrl, selectedFileForPreview.fileName)}
                        className="px-2.5 py-1 rounded-lg bg-[var(--card2)] text-[var(--ink)] text-xs font-semibold border border-[var(--line)] flex items-center gap-1 hover:bg-[var(--line)] active:scale-95 transition-all cursor-pointer"
                        title="Download File"
                      >
                        <Download className="w-3 h-3" />
                        <span>Download</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsEditingFileCategory(!isEditingFileCategory)}
                    className="text-[11px] text-[var(--acc)] font-semibold flex items-center gap-1 hover:underline cursor-pointer px-2 py-1 rounded-lg hover:bg-[var(--card2)] transition-colors"
                  >
                    <Edit2 className="w-3 h-3" />
                    <span>{isEditingFileCategory ? 'Close Edit' : 'Edit Category'}</span>
                  </button>
                </div>
              </div>

              {/* Classification Summary Card */}
              <div className="p-3 rounded-xl bg-[var(--card2)] border border-[var(--line)] space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--mut)]">Subject:</span>
                  <span className="font-semibold text-[var(--ink)]">
                    {selectedFileForPreview.courseName || selectedFileForPreview.courseCode} ({selectedFileForPreview.courseCode})
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--mut)]">Module:</span>
                  <span className="font-semibold text-[var(--ink)]">
                    {selectedFileForPreview.module || 'General / Unassigned'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--mut)]">Category:</span>
                  <span className="font-semibold text-[var(--ink)]">
                    {selectedFileForPreview.category || selectedFileForPreview.displayCategory || 'Study Material'}
                  </span>
                </div>
                {selectedFileForPreview.topic && (
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--mut)]">Topic:</span>
                    <span className="font-semibold text-emerald-400">
                      {selectedFileForPreview.topic}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-[10px] pt-1 border-t border-[var(--line)]">
                  <span className="text-[var(--mut)]">Classification Source:</span>
                  <span className="font-medium text-[var(--acc)]">
                    {selectedFileForPreview.userEdited ? 'User Edited (Manual)' : 'Automatic (Filename)'}
                  </span>
                </div>
              </div>

              {/* Inline Category & Classification Editor */}
              {isEditingFileCategory && (
                <div className="p-3.5 rounded-xl bg-[var(--card2)] border border-[var(--acc)]/40 space-y-2.5 animate-fade-in shadow-sm">
                  <div className="font-bold text-xs text-[var(--ink)] flex items-center gap-1.5">
                    <Edit2 className="w-3.5 h-3.5 text-[var(--acc)]" />
                    <span>Edit File Classification</span>
                  </div>
                  <EduInput
                    label="Title"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <EduInput
                      label="Course Code"
                      value={editCourseCode}
                      onChange={(e) => setEditCourseCode(e.target.value)}
                    />
                    <EduInput
                      label="Subject Name"
                      value={editCourseName}
                      onChange={(e) => setEditCourseName(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-semibold text-[var(--mut)] block mb-1">Module / Unit</label>
                      <input
                        type="text"
                        placeholder="e.g. Module 3"
                        value={editModule}
                        onChange={(e) => setEditModule(e.target.value)}
                        className="w-full py-2 px-3 rounded-xl bg-[var(--card)] border border-[var(--line)] text-xs text-[var(--ink)]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-[var(--mut)] block mb-1">Category</label>
                      <select
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value)}
                        className="w-full py-2 px-2.5 rounded-xl bg-[var(--card)] border border-[var(--line)] text-xs text-[var(--ink)]"
                      >
                        {['Study Material', 'Notes', 'Question Paper', 'Assignment', 'Lab Material', 'Formula Sheet', 'Syllabus'].map((cat) => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-[var(--mut)] block mb-1">Topic (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. Logic Gates"
                      value={editTopic}
                      onChange={(e) => setEditTopic(e.target.value)}
                      className="w-full py-2 px-3 rounded-xl bg-[var(--card)] border border-[var(--line)] text-xs text-[var(--ink)]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveFileCategory}
                    className="w-full py-2 rounded-xl bg-[var(--acc)] text-white font-semibold text-xs cursor-pointer active:scale-95 shadow-sm"
                  >
                    Save Changes (Overrides Auto-Classification)
                  </button>
                </div>
              )}

              {/* File Verification Spinner */}
              {isVerifyingFile && (
                <div className="p-8 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-center space-y-2">
                  <Loader2 className="w-6 h-6 animate-spin text-[var(--acc)] mx-auto" />
                  <div className="text-xs font-semibold text-[var(--ink)]">Loading file from database...</div>
                  <div className="text-[11px] text-[var(--mut)]">Retrieving binary attachment from IndexedDB</div>
                </div>
              )}

              {/* Friendly Re-upload Card for missing local file */}
              {fileError && !isVerifyingFile && (
                <div className="p-4 rounded-2xl bg-[var(--warnbg)] border border-[var(--warn)]/30 text-xs space-y-3">
                  <div className="flex items-center space-x-2 text-[var(--warn)] font-semibold text-sm">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Re-upload needed</span>
                  </div>
                  <p className="text-[13px] text-[var(--ink)] leading-relaxed">
                    {fileError}
                  </p>

                  {/* Hidden input for Re-uploading this file */}
                  <input
                    ref={reuploadFileInputRef}
                    type="file"
                    accept="application/pdf,image/*,.doc,.docx,.ppt,.pptx,.txt"
                    className="hidden"
                    onChange={handleReuploadFile}
                  />

                  <div className="pt-1 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={isReuploading}
                      onClick={() => reuploadFileInputRef.current?.click()}
                      className="min-h-[48px] px-4 py-2 rounded-xl bg-[var(--acc)] text-white font-semibold text-sm hover:opacity-95 transition cursor-pointer flex items-center gap-2 active:scale-95 disabled:opacity-50"
                    >
                      {isReuploading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Uploading...</span>
                        </>
                      ) : (
                        <>
                          <UploadCloud className="w-4 h-4" />
                          <span>Re-upload</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const id = selectedFileForPreview.id;
                        const isPaper = selectedFileForPreview.isPaper;
                        handleClosePreview();
                        isPaper ? onDeleteQuestionPaper(id) : onDeleteNote(id);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold text-[11px] hover:bg-red-700 transition cursor-pointer"
                    >
                      Remove Reference
                    </button>

                    <button
                      type="button"
                      onClick={() => setFileError(null)}
                      className="px-3 py-1.5 rounded-lg bg-[var(--card2)] text-[var(--ink)] text-[11px] border border-[var(--line)] cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              {/* In-App File Preview Area */}
              {!isVerifyingFile && !fileError && (
                <>
                  {isImage && activePreviewUrl ? (
                    <div className="p-2 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-center space-y-2">
                      <img
                        src={activePreviewUrl}
                        alt={selectedFileForPreview.fileName || 'Image preview'}
                        className="max-h-[60vh] w-auto mx-auto object-contain rounded-lg shadow-sm"
                      />
                      <div className="flex justify-end">
                        <a
                          href={activePreviewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-[var(--acc)] font-semibold flex items-center gap-1 hover:underline cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open Fullscreen</span>
                        </a>
                      </div>
                    </div>
                  ) : isPdf && activePreviewUrl ? (
                    <div className="space-y-2">
                      <iframe
                        src={activePreviewUrl}
                        title={selectedFileForPreview.fileName || 'PDF Preview'}
                        className="w-full h-[65vh] rounded-xl border border-[var(--line)] bg-white shadow-inner"
                      />
                      <div className="flex items-center justify-between text-xs px-1">
                        <a
                          href={activePreviewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--acc)] font-medium hover:underline flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Can't view PDF inside app? Tap here to open in external viewer →</span>
                        </a>
                      </div>
                    </div>
                  ) : (selectedFileForPreview.content || selectedFileForPreview.extractedText) ? (
                    <div className="p-3.5 rounded-xl bg-[var(--card2)] border border-[var(--line)] space-y-1.5 max-h-60 overflow-y-auto">
                      <div className="font-semibold text-[11px] text-[var(--ink)]">Content Preview</div>
                      <p className="text-xs text-[var(--ink)] whitespace-pre-wrap leading-relaxed font-sans">
                        {selectedFileForPreview.content || selectedFileForPreview.extractedText}
                      </p>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-center text-xs text-[var(--mut)]">
                      {selectedFileForPreview.fileName
                        ? `Document attached: ${selectedFileForPreview.fileName}`
                        : 'No text preview available for this document.'}
                    </div>
                  )}
                </>
              )}

              {/* AI Summary if present */}
              {noteSummaryMap[selectedFileForPreview.id] && (
                <div className="p-3 rounded-xl bg-[var(--card2)] border border-[var(--acc)]/30 text-xs space-y-1.5">
                  <div className="font-semibold text-[var(--acc)] flex items-center space-x-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Executive Study Summary</span>
                  </div>
                  <div className="text-[var(--ink)] whitespace-pre-wrap leading-relaxed text-[11px]">
                    {noteSummaryMap[selectedFileForPreview.id]}
                  </div>
                </div>
              )}

              {/* Action Buttons (Requirement 4) */}
              <div className="pt-2 flex flex-col gap-2 border-t border-[var(--line)]">
                <button
                  type="button"
                  onClick={() => {
                    const file = selectedFileForPreview;
                    handleClosePreview();
                    handleAskAIAboutNote(file);
                  }}
                  className="w-full py-3 min-h-[48px] rounded-xl bg-[var(--acc)] text-white text-xs font-bold shadow-md flex items-center justify-center space-x-2 cursor-pointer hover:opacity-95 active:scale-95 transition-all"
                >
                  <Sparkles className="w-4 h-4 text-indigo-300" />
                  <span>Study with Gemini</span>
                </button>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const file = selectedFileForPreview;
                      handleClosePreview();
                      handleOpenEditCategory(file);
                    }}
                    className="py-2.5 min-h-[44px] rounded-xl bg-[var(--card2)] border border-[var(--line)] text-[var(--ink)] text-xs font-semibold flex items-center justify-center space-x-1.5 hover:border-[var(--acc)]/50 transition-all cursor-pointer active:scale-95"
                  >
                    <Tag className="w-3.5 h-3.5 text-[var(--acc)]" />
                    <span>Edit category</span>
                  </button>

                  <button
                    type="button"
                    disabled={summarizingFileId === selectedFileForPreview.id}
                    onClick={() => handleSummarizeNote(selectedFileForPreview)}
                    className="py-2.5 min-h-[44px] rounded-xl bg-[var(--card2)] border border-[var(--line)] text-[var(--ink)] text-xs font-semibold flex items-center justify-center space-x-1.5 hover:bg-[var(--line)] transition-all cursor-pointer active:scale-95"
                  >
                    {summarizingFileId === selectedFileForPreview.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-[var(--acc)]" />
                    )}
                    <span>Summarize</span>
                  </button>

                  {activePreviewUrl && (
                    <button
                      type="button"
                      onClick={() => handleDownload(activePreviewUrl, selectedFileForPreview.fileName)}
                      className="py-2.5 min-h-[44px] rounded-xl bg-[var(--card2)] border border-[var(--line)] text-[var(--ink)] text-xs font-semibold flex items-center justify-center space-x-1.5 hover:bg-[var(--line)] transition-all cursor-pointer active:scale-95"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('short');
                      if (window.confirm(`Are you sure you want to delete "${selectedFileForPreview.title}"?`)) {
                        const id = selectedFileForPreview.id;
                        const isPaper = selectedFileForPreview.isPaper;
                        handleClosePreview();
                        isPaper ? onDeleteQuestionPaper(id) : onDeleteNote(id);
                      }
                    }}
                    className="py-2.5 min-h-[44px] rounded-xl bg-[var(--card2)] border border-[var(--bad)]/30 text-[var(--bad)] hover:bg-[var(--bad)]/10 transition-all cursor-pointer active:scale-95 flex items-center justify-center space-x-1"
                    title="Delete File"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </div>
          </EduModal>
        );
      })()}

      {/* Multiple File Upload Modal */}
      <MultiFileUploadModal
        isOpen={isMultiUploadOpen}
        onClose={() => setIsMultiUploadOpen(false)}
        classes={classes}
        syllabus={syllabus}
        existingFiles={allFiles}
        onAddNote={onAddNote}
        onAddQuestionPaper={onAddQuestionPaper}
        onAutoFileToast={(info) => {
          setAutoFileToast(info);
          // Auto-dismiss after 8 seconds
          setTimeout(() => {
            setAutoFileToast((prev) => (prev?.fileId === info.fileId ? null : prev));
          }, 8000);
        }}
        onUploadSuccessSummary={(count) => {
          showToast(`Successfully uploaded ${count} ${count === 1 ? 'file' : 'files'}!`);
        }}
      />

      {/* Upload Syllabus Modal */}
      <UploadSyllabusModal
        isOpen={isUploadSyllabusOpen}
        onClose={() => setIsUploadSyllabusOpen(false)}
        classes={classes}
        syllabus={syllabus}
        initialCourseCode={selectedFolderCourse || initialCourseCode}
        apiKey={apiKey}
        onSaveSyllabus={(subj) => {
          if (onSaveSyllabus) onSaveSyllabus(subj);
          showToast(`Syllabus saved for ${subj.courseCode}!`);
        }}
      />

      {/* "Where should this go?" Categorization Bottom Sheet (Requirement 2, 4, 5, 6) */}
      <CategorizationBottomSheet
        isOpen={isCategorizationSheetOpen}
        onClose={() => setIsCategorizationSheetOpen(false)}
        files={categorizationQueue}
        courses={availableCourses}
        onApplyCategory={handleApplyCategorization}
        onSkipFile={handleSkipCategorization}
      />
    </div>
  );
};
