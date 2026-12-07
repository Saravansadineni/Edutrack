import React, { useState } from 'react';
import {
  FileText,
  Check,
  ChevronRight,
  HelpCircle,
  X,
  BookOpen,
  Layers,
  ArrowDown,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { Course, FileCategoryType } from '../types';
import { EduModal } from './ui/EduModal';
import { triggerHaptic } from '../services/soundService';

export interface UnmatchedFileItem {
  id: string;
  name: string;
  file?: File;
  previewUrl?: string;
  dataUrl?: string;
  extractedText?: string;
  selectedSubjectId: string | null;
  selectedType: FileCategoryType;
  suggestedSubjectId?: string | null;
}

interface CategorizationBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  files: UnmatchedFileItem[];
  courses: Course[];
  onApplyCategory: (fileId: string, subjectId: string, type: FileCategoryType) => void;
  onSkipFile: (fileId: string) => void;
  onApplyAllRemaining?: () => void;
}

const TYPE_OPTIONS: FileCategoryType[] = [
  'Notes',
  'Past paper',
  'Assignment',
  'Lab record',
  'Syllabus',
  'Other',
];

export const CategorizationBottomSheet: React.FC<CategorizationBottomSheetProps> = ({
  isOpen,
  onClose,
  files,
  courses,
  onApplyCategory,
  onSkipFile,
  onApplyAllRemaining,
}) => {
  const [localFiles, setLocalFiles] = useState<UnmatchedFileItem[]>(files);
  const [customCourseInput, setCustomCourseInput] = useState<string>('');
  const [activeCustomFileId, setActiveCustomFileId] = useState<string | null>(null);

  // Sync with incoming files
  React.useEffect(() => {
    setLocalFiles(files);
  }, [files]);

  if (!isOpen || localFiles.length === 0) return null;

  const currentFile = localFiles[0]; // Process files in review queue or vertical review

  const handleSelectSubject = (fileId: string, subjectId: string) => {
    triggerHaptic('short');
    setLocalFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, selectedSubjectId: subjectId } : f))
    );
  };

  const handleSelectType = (fileId: string, type: FileCategoryType) => {
    triggerHaptic('short');
    setLocalFiles((prev) =>
      prev.map((f) => (f.id === fileId ? { ...f, selectedType: type } : f))
    );
  };

  const handleSaveCurrent = (item: UnmatchedFileItem) => {
    if (!item.selectedSubjectId) {
      triggerHaptic('medium');
      return;
    }
    triggerHaptic('success');
    onApplyCategory(item.id, item.selectedSubjectId, item.selectedType);
    setLocalFiles((prev) => prev.filter((f) => f.id !== item.id));
  };

  const handleSkipCurrent = (fileId: string) => {
    triggerHaptic('short');
    onSkipFile(fileId);
    setLocalFiles((prev) => prev.filter((f) => f.id !== fileId));
  };

  return (
    <EduModal
      isOpen={isOpen}
      onClose={onClose}
      title="Where should this go?"
      subtitle={`${localFiles.length} ${localFiles.length === 1 ? 'file needs' : 'files need'} your classification`}
      icon={<HelpCircle className="w-4 h-4 text-amber-400" />}
      maxWidth="md"
    >
      <div className="space-y-4 font-sans text-xs">
        {/* Single-Column Vertical List (Requirement 4: Vertical list only, no horizontal scroll) */}
        <div className="space-y-4 max-h-[68vh] overflow-y-auto pr-1">
          {localFiles.map((item, idx) => {
            const selectedCourse = courses.find((c) => c.id === item.selectedSubjectId);

            return (
              <div
                key={item.id}
                className="p-4 rounded-2xl bg-[var(--card2)] border border-[var(--line)] shadow-sm space-y-3.5"
              >
                {/* File Header */}
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-400 shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="font-bold text-xs text-[var(--ink)] block truncate">
                      {item.name}
                    </span>
                    <span className="text-[10px] text-[var(--mut)] block mt-0.5">
                      Item {idx + 1} of {localFiles.length} · Select a subject & type below
                    </span>
                  </div>
                </div>

                {/* 1. Subject Selector: Tappable Chips (Vertical Flow) */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[var(--mut)] block">
                    Choose Subject
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {courses.map((course) => {
                      const isSelected = item.selectedSubjectId === course.id;
                      const isSuggested = item.suggestedSubjectId === course.id;
                      return (
                        <button
                          key={course.id}
                          type="button"
                          onClick={() => handleSelectSubject(item.id, course.id)}
                          className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer min-h-[44px] active:scale-95 flex items-center gap-1 ${
                            isSelected
                              ? 'bg-[var(--acc)] text-white border-[var(--acc)] shadow-sm'
                              : isSuggested
                              ? 'bg-[var(--accsoft)] text-[var(--acc)] border-[var(--acc)]/60'
                              : 'bg-[var(--card)] text-[var(--ink)] border-[var(--line)] hover:border-[var(--acc)]/50'
                          }`}
                        >
                          {isSuggested && <Sparkles className="w-3 h-3 text-[var(--acc)]" />}
                          <span>{course.name} ({course.code})</span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() =>
                        setActiveCustomFileId(activeCustomFileId === item.id ? null : item.id)
                      }
                      className="px-3 py-2 rounded-xl text-xs font-semibold border border-dashed border-[var(--line)] bg-[var(--card)] text-[var(--acc)] hover:bg-[var(--card2)] min-h-[44px] cursor-pointer"
                    >
                      + Custom Code
                    </button>
                  </div>

                  {/* Custom Subject Entry */}
                  {activeCustomFileId === item.id && (
                    <div className="flex items-center gap-1.5 pt-1">
                      <input
                        type="text"
                        placeholder="e.g. CS201 or Web Tech"
                        value={customCourseInput}
                        onChange={(e) => setCustomCourseInput(e.target.value)}
                        className="flex-1 py-2 px-3 rounded-xl bg-[var(--card)] border border-[var(--line)] text-xs text-[var(--ink)] placeholder-[var(--mut)] min-h-[44px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (customCourseInput.trim()) {
                            handleSelectSubject(item.id, customCourseInput.trim().toUpperCase());
                            setCustomCourseInput('');
                            setActiveCustomFileId(null);
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[var(--acc)] text-white font-semibold text-xs min-h-[44px]"
                      >
                        Set
                      </button>
                    </div>
                  )}
                </div>

                {/* 2. Type Selector: Tappable Chips */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[var(--mut)] block">
                    Choose Type
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {TYPE_OPTIONS.map((type) => {
                      const isSelected = item.selectedType === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => handleSelectType(item.id, type)}
                          className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer min-h-[44px] active:scale-95 ${
                            isSelected
                              ? 'bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)] shadow-sm'
                              : 'bg-[var(--card)] text-[var(--mut)] border-[var(--line)] hover:text-[var(--ink)]'
                          }`}
                        >
                          {type}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Action Buttons for this item (Accessible 48px tap targets) */}
                <div className="pt-2 flex items-center gap-2 border-t border-[var(--line)]">
                  <button
                    type="button"
                    onClick={() => handleSkipCurrent(item.id)}
                    className="flex-1 py-2.5 rounded-xl bg-[var(--card)] border border-[var(--line)] text-[var(--mut)] hover:text-[var(--ink)] text-xs font-semibold cursor-pointer min-h-[48px] active:scale-95 transition-all"
                  >
                    Skip for now
                  </button>
                  <button
                    type="button"
                    disabled={!item.selectedSubjectId}
                    onClick={() => handleSaveCurrent(item)}
                    className="flex-1 py-2.5 rounded-xl bg-[var(--acc)] text-white text-xs font-semibold shadow-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-95 min-h-[48px] transition-all"
                  >
                    <Check className="w-4 h-4" />
                    <span>File as {item.selectedType}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Modal Footer */}
        <div className="pt-2 flex items-center justify-between border-t border-[var(--line)]">
          <button
            type="button"
            onClick={onClose}
            className="py-2 px-3 text-xs text-[var(--mut)] hover:text-[var(--ink)] font-medium cursor-pointer"
          >
            Close Sheet
          </button>
          <span className="text-[11px] text-[var(--mut)]">
            Skipped files go to <strong className="text-amber-400">Unsorted</strong> folder
          </span>
        </div>
      </div>
    </EduModal>
  );
};
