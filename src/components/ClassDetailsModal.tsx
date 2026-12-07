import React from 'react';
import {
  MapPin,
  User,
  Clock,
  CheckCircle2,
  XCircle,
  Trash2,
  BookOpen,
  Mail,
  ShieldCheck,
  ShieldAlert,
  Layers,
} from 'lucide-react';
import { ClassItem } from '../types';
import { calculateAttendanceStats } from '../services/attendanceService';
import { EduModal } from './ui/EduModal';
import { EduTextArea } from './ui/EduTextArea';
import { triggerHaptic } from '../services/soundService';

interface ClassDetailsModalProps {
  classItem: ClassItem | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdateClass: (updated: ClassItem) => void;
  onDeleteClass: (id: string) => void;
  onNavigateToNotes: () => void;
  onOpenEmailDrafter?: (courseCode: string, facultyName?: string) => void;
  onOpenSubjectHub?: (courseCode: string) => void;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const ClassDetailsModal: React.FC<ClassDetailsModalProps> = ({
  classItem,
  isOpen,
  onClose,
  onUpdateClass,
  onDeleteClass,
  onNavigateToNotes,
  onOpenEmailDrafter,
  onOpenSubjectHub,
}) => {
  if (!classItem) return null;

  const present = classItem.attendancePresent ?? 0;
  const total = classItem.attendanceTotal ?? 0;
  const attStats = calculateAttendanceStats(present, total, 75);

  const handleMarkPresent = () => {
    triggerHaptic('short');
    onUpdateClass({
      ...classItem,
      attendancePresent: present + 1,
      attendanceTotal: total + 1,
    });
  };

  const handleMarkAbsent = () => {
    triggerHaptic('short');
    onUpdateClass({
      ...classItem,
      attendanceTotal: total + 1,
    });
  };

  const handleDecrementPresent = () => {
    if (present <= 0 || total <= 0) return;
    triggerHaptic('short');
    onUpdateClass({
      ...classItem,
      attendancePresent: Math.max(0, present - 1),
      attendanceTotal: Math.max(0, total - 1),
    });
  };

  const handleDecrementAbsent = () => {
    const missed = total - present;
    if (missed <= 0 || total <= 0) return;
    triggerHaptic('short');
    onUpdateClass({
      ...classItem,
      attendanceTotal: Math.max(present, total - 1),
    });
  };

  const handleNotesChange = (notes: string) => {
    onUpdateClass({
      ...classItem,
      notes,
    });
  };

  return (
    <EduModal
      isOpen={isOpen}
      onClose={onClose}
      title={classItem.title}
      subtitle={`${classItem.code} • ${DAYS[classItem.dayOfWeek]}${classItem.classType ? ` • ${classItem.classType.toUpperCase()}` : ''}`}
      icon={<BookOpen className="w-4 h-4 text-[#8EA6C4]" />}
      maxWidth="sm"
    >
      <div className="space-y-4">
        {/* Schedule & Location details card */}
        <div className="p-4 rounded-[22px] bg-[#171A20] border border-white/[0.05] shadow-neu-inset space-y-2 text-xs">
          <div className="flex items-center space-x-2.5 text-[#F5F7FA]">
            <Clock className="w-4 h-4 text-[#8EA6C4] shrink-0" />
            <span className="font-mono font-medium">
              {classItem.startTime} – {classItem.endTime}
            </span>
            <span className="text-[#98A2B3]">•</span>
            <span className="text-[#98A2B3]">
              {DAYS[classItem.dayOfWeek]}
            </span>
            {classItem.classType && (
              <>
                <span className="text-[#98A2B3]">•</span>
                <span
                  className={`text-[9px] uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full ${
                    classItem.classType.toLowerCase() === 'lab'
                      ? 'bg-[#86A88D]/15 text-[#86A88D] border border-[#86A88D]/25'
                      : classItem.classType.toLowerCase() === 'tutorial'
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-500/25'
                      : 'bg-[#8EA6C4]/15 text-[#8EA6C4] border border-[#8EA6C4]/25'
                  }`}
                >
                  {classItem.classType}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center space-x-2.5 text-[#F5F7FA]">
            <MapPin className="w-4 h-4 text-[#8EA6C4] shrink-0" />
            <span>{classItem.room || 'Room TBD'}</span>
          </div>

          {classItem.instructor && (
            <div className="flex items-center space-x-2.5 text-[#F5F7FA]">
              <User className="w-4 h-4 text-[#8EA6C4] shrink-0" />
              <span>{classItem.instructor}</span>
            </div>
          )}
        </div>

        {/* Attendance Percentage Tracker */}
        <div className="p-4 rounded-[22px] bg-[#171A20] border border-white/[0.05] shadow-neu-inset space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#86A88D]" />
              <span className="text-xs font-semibold text-[#F5F7FA] font-sans">Attendance Rate</span>
            </div>
            <div className="flex items-baseline space-x-1.5">
              <span
                className={`text-base font-semibold font-mono ${
                  attStats.isSafe ? 'text-[#86A88D]' : 'text-[#D97979]'
                }`}
              >
                {attStats.percentage}%
              </span>
              <span className="text-[10px] text-[#98A2B3] font-mono">
                ({present}/{total} attended)
              </span>
            </div>
          </div>

          {/* Progress bar */}
          <div className="w-full h-2 rounded-full bg-[#15171C] border border-white/[0.05] overflow-hidden shadow-neu-inset">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                attStats.isSafe ? 'bg-[#86A88D]' : 'bg-[#D97979]'
              }`}
              style={{ width: `${Math.min(100, attStats.percentage)}%` }}
            />
          </div>

          {/* Safe to miss / Need to attend callout */}
          <div
            className={`p-2.5 rounded-[16px] border text-xs flex items-center space-x-2 ${
              attStats.isSafe
                ? 'bg-[#86A88D]/10 border-[#86A88D]/25 text-[#86A88D]'
                : 'bg-[#D97979]/10 border-[#D97979]/25 text-[#D97979]'
            }`}
          >
            {attStats.isSafe ? (
              <>
                <ShieldCheck className="w-4 h-4 shrink-0 text-[#86A88D]" />
                <span>
                  Safe standing: You can miss <strong>{attStats.safeToMiss} class{attStats.safeToMiss !== 1 ? 'es' : ''}</strong> and stay ≥75%.
                </span>
              </>
            ) : (
              <>
                <ShieldAlert className="w-4 h-4 shrink-0 text-[#D97979]" />
                <span>
                  Below target: Must attend next <strong>{attStats.needToAttend} class{attStats.needToAttend !== 1 ? 'es' : ''}</strong> consecutively.
                </span>
              </>
            )}
          </div>

          {/* Attendance Action Buttons with Undo */}
          <div className="flex items-center space-x-2 pt-1">
            <div className="flex-1 flex items-center space-x-1">
              <button
                type="button"
                onClick={handleMarkPresent}
                className="flex-1 py-2 rounded-[16px] bg-[#1D2128] hover:bg-[#86A88D]/15 border border-[#86A88D]/30 text-[#86A88D] text-xs font-semibold flex items-center justify-center space-x-1 shadow-neu-btn active:shadow-neu-inset transition-all"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>+ Present</span>
              </button>
              <button
                type="button"
                onClick={handleDecrementPresent}
                disabled={present <= 0}
                title="Undo Present"
                className="px-2 py-2 rounded-[16px] bg-[#1D2128] text-[#98A2B3] hover:text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn active:shadow-neu-inset disabled:opacity-30 text-xs font-mono"
              >
                -1
              </button>
            </div>

            <div className="flex-1 flex items-center space-x-1">
              <button
                type="button"
                onClick={handleMarkAbsent}
                className="flex-1 py-2 rounded-[16px] bg-[#1D2128] hover:bg-[#D97979]/15 border border-[#D97979]/30 text-[#D97979] text-xs font-semibold flex items-center justify-center space-x-1 shadow-neu-btn active:shadow-neu-inset transition-all"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>+ Absent</span>
              </button>
              <button
                type="button"
                onClick={handleDecrementAbsent}
                disabled={total - present <= 0}
                title="Undo Absent"
                className="px-2 py-2 rounded-[16px] bg-[#1D2128] text-[#98A2B3] hover:text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn active:shadow-neu-inset disabled:opacity-30 text-xs font-mono"
              >
                -1
              </button>
            </div>
          </div>
        </div>

        {/* Quick Academic Actions */}
        <div className="flex items-center space-x-2">
          {onOpenEmailDrafter && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenEmailDrafter(classItem.code, classItem.instructor);
              }}
              className="flex-1 py-2 px-2.5 rounded-[16px] bg-[#171A20] hover:bg-[#252A33] border border-white/[0.05] text-[#8EA6C4] hover:text-[#F5F7FA] text-xs font-medium flex items-center justify-center space-x-1.5 shadow-neu-btn active:shadow-neu-inset transition-all"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email Faculty</span>
            </button>
          )}

          {onOpenSubjectHub && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSubjectHub(classItem.code);
              }}
              className="flex-1 py-2 px-2.5 rounded-[16px] bg-[#171A20] hover:bg-[#252A33] border border-white/[0.05] text-[#F5F7FA] text-xs font-medium flex items-center justify-center space-x-1.5 shadow-neu-btn active:shadow-neu-inset transition-all"
            >
              <Layers className="w-3.5 h-3.5 text-[#8EA6C4]" />
              <span>Subject Hub</span>
            </button>
          )}
        </div>

        {/* Class Quick Notes */}
        <EduTextArea
          label="Subject Quick Notes"
          placeholder="Syllabus units, lab instructions, professor notes, or exam dates..."
          value={classItem.notes || ''}
          onChange={(e) => handleNotesChange(e.target.value)}
          rows={3}
        />

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-3 border-t border-white/[0.05] text-xs">
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigateToNotes();
            }}
            className="flex items-center space-x-1.5 text-[#8EA6C4] hover:text-[#F5F7FA] font-medium transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Open in Notes & PYQ →</span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic('medium');
              onDeleteClass(classItem.id);
              onClose();
            }}
            className="p-2 rounded-[14px] hover:bg-[#D97979]/10 text-[#98A2B3] hover:text-[#D97979] border border-transparent hover:border-[#D97979]/30 shadow-neu-btn active:shadow-neu-inset transition-all"
            title="Delete class"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </EduModal>
  );
};
