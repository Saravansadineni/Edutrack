import React from 'react';
import {
  CheckSquare,
  UploadCloud,
  FileText,
  CheckCircle2,
  Calendar,
  Clock,
  Sparkles,
  X,
} from 'lucide-react';
import { triggerHaptic } from '../services/soundService';

interface QuickActionSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onAddTask: () => void;
  onUploadFile: () => void;
  onScanNotes?: () => void;
  onMarkAttendance: () => void;
  onAddAssignment?: () => void;
  onAddNote?: () => void;
  onAddExam?: () => void;
  onStartFocus?: () => void;
  onAskAI?: () => void;
}

export const QuickActionSheet: React.FC<QuickActionSheetProps> = ({
  isOpen,
  onClose,
  onAddTask,
  onUploadFile,
  onScanNotes,
  onMarkAttendance,
  onAddAssignment,
  onAddNote,
  onAddExam,
  onStartFocus,
  onAskAI,
}) => {
  if (!isOpen) return null;

  const actions = [
    {
      id: 'task',
      label: 'Add assignment or task',
      desc: 'Set deadline and priority',
      icon: <CheckSquare className="w-5 h-5 text-[var(--accT)]" />,
      action: onAddTask || onAddAssignment,
    },
    {
      id: 'attendance',
      label: 'Mark attendance',
      desc: 'Log present or absent',
      icon: <CheckCircle2 className="w-5 h-5 text-[var(--ok)]" />,
      action: onMarkAttendance,
    },
    {
      id: 'note',
      label: 'Add lecture note',
      desc: 'Capture topic notes or formulas',
      icon: <FileText className="w-5 h-5 text-[var(--accT)]" />,
      action: onAddNote || onUploadFile,
    },
    {
      id: 'upload',
      label: 'Upload timetable or PDF',
      desc: 'Import notes or schedule',
      icon: <UploadCloud className="w-5 h-5 text-[var(--accT)]" />,
      action: onUploadFile || onScanNotes,
    },
    {
      id: 'exam',
      label: 'Add exam or test',
      desc: 'Schedule CAT, midterm or quiz',
      icon: <Calendar className="w-5 h-5 text-[var(--amber)]" />,
      action: onAddExam || onAddTask,
    },
    {
      id: 'focus',
      label: 'Focus study session',
      desc: 'Start study timer and log time',
      icon: <Clock className="w-5 h-5 text-[var(--accT)]" />,
      action: onStartFocus || (() => {}),
    },
    {
      id: 'ai',
      label: 'Study with Gemini',
      desc: 'Build prompts, summaries, or flashcards',
      icon: <Sparkles className="w-5 h-5 text-[var(--accT)]" />,
      action: onAskAI || (() => {}),
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/60 backdrop-blur-sm animate-fade-in font-sans"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          triggerHaptic('short');
          onClose();
        }
      }}
    >
      <div
        className="w-full max-w-sm sm:max-w-md rounded-t-[28px] sm:rounded-[24px] p-5 space-y-2 relative max-h-[90vh] overflow-y-auto scrollbar-none transition-all"
        style={{
          background: 'var(--sheet)',
          borderTop: '1px solid var(--line)',
          borderLeft: '1px solid var(--line)',
          borderRight: '1px solid var(--line)',
          boxShadow: '0 -8px 32px rgba(0,0,0,0.4)',
        }}
      >
        {/* Grab handle */}
        <div className="grab" />

        {/* Sheet Header */}
        <div className="sh">
          <div className="flex-1 min-w-0">
            <h3 className="font-bold text-[20px] leading-tight text-[var(--ink)]">Quick actions</h3>
            <p className="text-[13px] text-[var(--mut)] mt-1">What would you like to do?</p>
          </div>
          <button
            onClick={() => {
              triggerHaptic('short');
              onClose();
            }}
            className="xb"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action List */}
        <div className="pt-2 space-y-1">
          {actions.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                triggerHaptic('medium');
                onClose();
                item.action();
              }}
              className="qa"
            >
              <div className="qi">
                {item.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="t text-[16px] text-[var(--ink)]">{item.label}</div>
                <div className="m text-[13px] text-[var(--mut)]">{item.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
