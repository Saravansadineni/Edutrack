import React, { useState } from 'react';
import { Plus, BookOpen, UploadCloud, AlertTriangle, FlaskConical } from 'lucide-react';
import { ClassItem } from '../types';
import { EduModal } from './ui/EduModal';
import { EduInput } from './ui/EduInput';
import { EduTimePicker } from './ui/EduTimePicker';
import { EduSelect } from './ui/EduSelect';
import { findClassCollision, formatClashMessage } from '../services/collisionService';

interface AddClassModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddClass: (newClass: Omit<ClassItem, 'id'>) => void;
  onNavigateToImport?: () => void;
  existingClasses?: ClassItem[];
}

const DAY_OPTIONS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
  { value: 0, label: 'Sunday' },
];

export const AddClassModal: React.FC<AddClassModalProps> = ({
  isOpen,
  onClose,
  onAddClass,
  onNavigateToImport,
  existingClasses = [],
}) => {
  const [title, setTitle] = useState('');
  const [code, setCode] = useState('');
  const [classType, setClassType] = useState<'theory' | 'lab'>('theory');
  const [dayOfWeek, setDayOfWeek] = useState<number>(1);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:30');
  const [room, setRoom] = useState('');
  const [instructor, setInstructor] = useState('');
  const [clashWarning, setClashWarning] = useState<ClassItem | null>(null);

  const performSave = () => {
    onAddClass({
      title: title.trim(),
      code: code.trim().toUpperCase(),
      classType,
      dayOfWeek,
      startTime,
      endTime,
      room: room.trim() || 'Classroom',
      instructor: instructor.trim() || undefined,
    });

    // Reset form
    setTitle('');
    setCode('');
    setClassType('theory');
    setRoom('');
    setInstructor('');
    setStartTime('09:00');
    setEndTime('10:30');
    setClashWarning(null);
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !code.trim()) return;

    // BUG-02: Collision detection for overlapping classes
    const clash = findClassCollision(
      { dayOfWeek, startTime, endTime },
      existingClasses
    );

    if (clash) {
      setClashWarning(clash);
      return;
    }

    performSave();
  };

  return (
    <EduModal
      isOpen={isOpen}
      onClose={onClose}
      title="Add Class Session"
      subtitle="Schedule a recurring weekly lecture, tutorial, or lab"
      icon={<BookOpen className="w-4 h-4 text-[#8EA6C4]" />}
      maxWidth="sm"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
        <EduInput
          label="Subject Name *"
          placeholder="e.g. Data Structures & Algorithms"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />

        {/* Theory vs Lab Required Selector */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-[var(--ink)] flex items-center justify-between">
            <span>Session Type <span className="text-[var(--bad)]">*</span></span>
            <span className="text-[10px] text-[var(--mut)]">Tracked separately in attendance</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setClassType('theory')}
              className={`py-3 px-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                classType === 'theory'
                  ? 'bg-[var(--card)] border-[var(--ink)] text-[var(--ink)] shadow-sm ring-1 ring-[var(--ink)]'
                  : 'bg-[var(--card2)] border-[var(--line)] text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Theory</span>
            </button>
            <button
              type="button"
              onClick={() => setClassType('lab')}
              className={`py-3 px-3 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                classType === 'lab'
                  ? 'bg-amber-500/15 border-amber-500 text-amber-500 dark:text-amber-400 shadow-sm ring-1 ring-amber-500'
                  : 'bg-[var(--card2)] border-[var(--line)] text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              <FlaskConical className="w-4 h-4" />
              <span>Lab</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <EduInput
            label="Course Code *"
            placeholder="e.g. CS 201"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
            className="font-mono"
          />

          <EduSelect
            label="Day of Week"
            value={dayOfWeek}
            onChange={(val) => setDayOfWeek(Number(val))}
            options={DAY_OPTIONS}
          />
        </div>

        {/* Custom EduTrack Light Clock Dial Time Pickers */}
        <div className="grid grid-cols-2 gap-2.5">
          <EduTimePicker
            label="Start Time *"
            value={startTime}
            onChange={setStartTime}
          />

          <EduTimePicker
            label="End Time *"
            value={endTime}
            onChange={setEndTime}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <EduInput
            label="Room / Hall"
            placeholder="e.g. Lab B-104"
            value={room}
            onChange={(e) => setRoom(e.target.value)}
          />

          <EduInput
            label="Instructor / Prof"
            placeholder="e.g. Dr. Mitchell"
            value={instructor}
            onChange={(e) => setInstructor(e.target.value)}
          />
        </div>

        {/* BUG-02: Collision Warning Box */}
        {clashWarning && (
          <div className="p-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-bold text-xs text-amber-500 dark:text-amber-400">
                  Schedule Conflict Detected
                </p>
                <p className="text-xs text-[var(--ink)] mt-0.5 font-medium leading-snug">
                  {formatClashMessage(clashWarning)}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1 border-t border-amber-500/20">
              <button
                type="button"
                onClick={() => setClashWarning(null)}
                className="chip"
                style={{ padding: '6px 14px', fontSize: '12px' }}
              >
                Change time
              </button>
              <button
                type="button"
                onClick={performSave}
                className="chip on"
                style={{ padding: '6px 14px', fontSize: '12px', background: 'var(--amber)', borderColor: 'var(--amber)' }}
              >
                Save anyway
              </button>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-[var(--line)]">
          {onNavigateToImport ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateToImport();
              }}
              className="text-xs text-[var(--acc)] hover:underline flex items-center gap-1 font-medium cursor-pointer"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Upload timetable image/PDF instead</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="chip"
              style={{ padding: '6px 14px', fontSize: '13px' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="chip on"
              style={{ padding: '6px 14px', fontSize: '13px', background: 'var(--acc)', borderColor: 'var(--acc)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Class</span>
            </button>
          </div>
        </div>
      </form>
    </EduModal>
  );
};
