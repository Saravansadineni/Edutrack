import React, { useState, useEffect } from 'react';
import {
  Mail,
  Sparkles,
  Copy,
  ExternalLink,
  Check,
  RotateCcw,
  BookOpen,
  User,
  Calendar,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { EmailPurpose, EmailDraft, ClassItem, Assignment, AttendanceSubject } from '../types';
import {
  draftFacultyEmail,
  generateOfflineDraft,
  buildMailtoUrl,
  EMAIL_PURPOSE_LABELS,
} from '../services/emailDraftService';
import { triggerHaptic } from '../services/soundService';
import { EduModal } from './ui/EduModal';
import { EduInput } from './ui/EduInput';
import { EduTextArea } from './ui/EduTextArea';
import { EduSelect } from './ui/EduSelect';

interface EmailDrafterModalProps {
  isOpen: boolean;
  onClose: () => void;
  classes: ClassItem[];
  assignments?: Assignment[];
  attendanceSubjects?: AttendanceSubject[];
  defaultCourseCode?: string;
  defaultFacultyName?: string;
  defaultPurpose?: EmailPurpose;
  defaultDetails?: string;
  apiKey?: string;
  userName?: string;
}

export const EmailDrafterModal: React.FC<EmailDrafterModalProps> = ({
  isOpen,
  onClose,
  classes,
  assignments = [],
  attendanceSubjects = [],
  defaultCourseCode,
  defaultFacultyName,
  defaultPurpose,
  defaultDetails,
  apiKey,
  userName = 'Student',
}) => {

  const [purpose, setPurpose] = useState<EmailPurpose>(defaultPurpose || 'leave_request');
  const [selectedCourseCode, setSelectedCourseCode] = useState<string>(defaultCourseCode || '');
  const [facultyName, setFacultyName] = useState<string>(defaultFacultyName || '');
  const [facultyEmail, setFacultyEmail] = useState<string>('');
  const [details, setDetails] = useState<string>(defaultDetails || '');
  const [classDate, setClassDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [studentName, setStudentName] = useState<string>(userName || 'Student');
  const [studentId, setStudentId] = useState<string>('');

  const [draft, setDraft] = useState<EmailDraft | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [copied, setCopied] = useState(false);

  // Auto-fill course instructor if available
  useEffect(() => {
    if (selectedCourseCode) {
      const cls = classes.find((c) => (c.code || '').trim().toUpperCase() === selectedCourseCode.trim().toUpperCase());
      const attSub = attendanceSubjects.find((s) => s.courseCode.trim().toUpperCase() === selectedCourseCode.trim().toUpperCase());
      const instructor = cls?.instructor || attSub?.instructor;
      if (instructor && !facultyName) {
        setFacultyName(instructor);
      }
    }
  }, [selectedCourseCode, classes, attendanceSubjects]);

  useEffect(() => {
    if (defaultCourseCode) setSelectedCourseCode(defaultCourseCode);
    if (defaultFacultyName) setFacultyName(defaultFacultyName);
    if (defaultPurpose) setPurpose(defaultPurpose);
    if (defaultDetails) setDetails(defaultDetails);
  }, [defaultCourseCode, defaultFacultyName, defaultPurpose, defaultDetails, isOpen]);

  const courseOptions = React.useMemo(() => {
    const codeMap = new Map<string, string>();
    classes.forEach((c) => {
      const code = (c.code || c.title || '').trim().toUpperCase();
      if (code) codeMap.set(code, c.title || code);
    });
    attendanceSubjects.forEach((s) => {
      const code = s.courseCode.trim().toUpperCase();
      if (code && !codeMap.has(code)) codeMap.set(code, s.courseName || code);
    });
    return Array.from(codeMap.entries()).map(([code, name]) => ({
      value: code,
      label: `${code} - ${name}`,
    }));
  }, [classes, attendanceSubjects]);

  // Context: Course assignments (AC-2.2)
  const courseAssignments = React.useMemo(() => {
    if (!selectedCourseCode) return [];
    return assignments.filter(
      (a) => a.courseCode.toLowerCase() === selectedCourseCode.toLowerCase()
    );
  }, [assignments, selectedCourseCode]);

  // Context: Course attendance standing (AC-2.2)
  const subjectAttendance = React.useMemo(() => {
    if (!selectedCourseCode) return null;
    return attendanceSubjects.find(
      (s) => s.courseCode.toLowerCase() === selectedCourseCode.toLowerCase()
    );
  }, [attendanceSubjects, selectedCourseCode]);

  const handleSelectAssignment = (asgId: string) => {
    const asg = courseAssignments.find((a) => a.id === asgId);
    if (asg) {
      const deadlineStr = asg.dueDate ? `Due date: ${asg.dueDate}` : '';
      setDetails(`Requesting extension for assignment: "${asg.title}" (${deadlineStr}). Reason: medical/unforeseen circumstances.`);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    triggerHaptic('short');
    setIsGenerating(true);

    const matchedCls = classes.find((c) => c.code === selectedCourseCode);
    let contextualDetails = details;
    if ((purpose === 'leave_request' || purpose === 'missed_class') && classDate) {
      contextualDetails = `Class Date: ${classDate}. ${contextualDetails}`;
    }
    if (purpose === 'attendance_issue' && subjectAttendance) {
      contextualDetails = `Current recorded attendance: ${subjectAttendance.attended}/${subjectAttendance.total}. ${contextualDetails}`;
    }

    try {
      const result = await draftFacultyEmail(
        {
          purpose,
          facultyName,
          facultyEmail,
          courseCode: selectedCourseCode,
          courseName: matchedCls?.title || selectedCourseCode,
          details: contextualDetails,
          studentName,
          studentId,
        },
        apiKey
      );

      setDraft(result);
    } catch {
      // Handled by service offline fallback
    } finally {
      setIsGenerating(false);
    }
  };

  // AC-2.4: Instant manual offline template loading
  const handleLoadManualTemplate = () => {
    triggerHaptic('short');
    const matchedCls = classes.find((c) => c.code === selectedCourseCode);
    let contextualDetails = details;
    if ((purpose === 'leave_request' || purpose === 'missed_class') && classDate) {
      contextualDetails = `Date: ${classDate}. ${contextualDetails}`;
    }
    if (purpose === 'attendance_issue' && subjectAttendance) {
      contextualDetails = `Current attendance record: ${subjectAttendance.attended}/${subjectAttendance.total}. ${contextualDetails}`;
    }

    const template = generateOfflineDraft({
      purpose,
      facultyName,
      facultyEmail,
      courseCode: selectedCourseCode,
      courseName: matchedCls?.title || selectedCourseCode,
      details: contextualDetails,
      studentName,
      studentId,
    });
    setDraft(template);
  };

  const handleCopy = () => {
    if (!draft) return;
    triggerHaptic('short');
    const fullText = `Subject: ${draft.subject}\n\n${draft.body}`;
    navigator.clipboard.writeText(fullText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const handleOpenEmailClient = () => {
    if (!draft) return;
    triggerHaptic('short');
    const url = buildMailtoUrl(facultyEmail, draft);
    window.open(url, '_blank');
  };

  return (
    <EduModal
      isOpen={isOpen}
      onClose={onClose}
      title="Auto-Draft Faculty Email"
      subtitle="AI-assisted professional academic communication"
      icon={<Mail className="w-4 h-4 text-[#8EA6C4]" />}
      maxWidth="md"
    >
      <div className="space-y-4 font-sans text-xs">
        {!draft ? (
          <form onSubmit={handleGenerate} className="space-y-3.5">
            {/* Purpose Selector */}
            <EduSelect
              label="Communication Purpose *"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value as EmailPurpose)}
              options={Object.entries(EMAIL_PURPOSE_LABELS).map(([val, lab]) => ({
                value: val,
                label: lab,
              }))}
            />

            {/* Course Selector */}
            {courseOptions.length > 0 ? (
              <EduSelect
                label="Course / Subject *"
                value={selectedCourseCode}
                onChange={(e) => setSelectedCourseCode(e.target.value)}
                options={[{ value: '', label: 'Select a course...' }, ...courseOptions]}
              />
            ) : (
              <EduInput
                label="Course Code *"
                placeholder="e.g. CSE2001 or Discrete Math"
                value={selectedCourseCode}
                onChange={(e) => setSelectedCourseCode(e.target.value)}
                required
              />
            )}

            {/* AC-2.2: Contextual Assignment Selector */}
            {purpose === 'assignment_extension' && courseAssignments.length > 0 && (
              <EduSelect
                label="Select Assignment (Auto-fills title & due date)"
                value=""
                onChange={(e) => handleSelectAssignment(e.target.value)}
                options={[
                  { value: '', label: 'Choose assignment from course...' },
                  ...courseAssignments.map((a) => ({
                    value: a.id,
                    label: `${a.title} ${a.dueDate ? `(Due: ${a.dueDate})` : ''}`,
                  })),
                ]}
              />
            )}

            {/* AC-2.2: Contextual Attendance Notice */}
            {purpose === 'attendance_issue' && subjectAttendance && (
              <div className="p-2.5 rounded-[16px] bg-[#171A20] border border-white/[0.05] shadow-neu-inset text-[11px] text-[#98A2B3] flex items-center justify-between">
                <span>Subject Attendance Record:</span>
                <span className="font-mono font-semibold text-[#8EA6C4]">
                  {subjectAttendance.attended}/{subjectAttendance.total} attended (
                  {Math.round((subjectAttendance.attended / Math.max(1, subjectAttendance.total)) * 100)}%)
                </span>
              </div>
            )}

            {/* AC-2.2: Contextual Class Date for Leave/Missed Class */}
            {(purpose === 'leave_request' || purpose === 'missed_class') && (
              <EduInput
                label="Class Date *"
                type="date"
                value={classDate}
                onChange={(e) => setClassDate(e.target.value)}
                required
              />
            )}

            {/* Faculty Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <EduInput
                label="Faculty Name *"
                placeholder="e.g. Dr. Alan Turing"
                value={facultyName}
                onChange={(e) => setFacultyName(e.target.value)}
                required
              />
              <EduInput
                label="Faculty Email (Optional)"
                type="email"
                placeholder="professor@university.edu"
                value={facultyEmail}
                onChange={(e) => setFacultyEmail(e.target.value)}
              />
            </div>

            {/* Context / Details */}
            <EduTextArea
              label="Relevant Dates, Assignment, or Reason *"
              placeholder="e.g. Medical fever on Sept 28; request guidance on catching up on missed problem sets..."
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              rows={3}
              required
            />

            {/* Student Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <EduInput
                label="Your Name *"
                placeholder="Student Name"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                required
              />
              <EduInput
                label="Your Registration / Roll No (Optional)"
                placeholder="e.g. 24STU0001"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
              />
            </div>

            <div className="p-3 rounded-[16px] bg-[#171A20] border border-white/[0.05] shadow-neu-inset text-[11px] text-[#98A2B3] flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-[#8EA6C4] shrink-0" />
              <span>
                EduTrack drafts your email for review. You can edit the text and copy or open it in your email app.
              </span>
            </div>

            {/* Action Buttons: Cancel, Use Template (Offline/Manual), Generate with AI */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-[18px] bg-[#171A20] text-[#98A2B3] hover:text-[#F5F7FA] text-xs font-medium border border-white/[0.05] shadow-neu-btn"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleLoadManualTemplate}
                title="Populate draft with template for manual editing without AI"
                className="px-4 py-2.5 rounded-[18px] bg-[#171A20] hover:bg-[#252A33] text-[#8EA6C4] text-xs font-medium border border-white/[0.05] shadow-neu-btn active:shadow-neu-inset"
              >
                Load Template Manually
              </button>
              <button
                type="submit"
                disabled={isGenerating}
                className="px-5 py-2.5 rounded-[18px] bg-[#8EA6C4] hover:bg-[#9DB4D1] text-[#15171C] text-xs font-semibold shadow-neu-accent flex items-center space-x-1.5 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isGenerating ? 'Drafting...' : 'Generate with AI'}</span>
              </button>
            </div>
          </form>
        ) : (
          /* Draft Review & Edit Mode */
          <div className="space-y-3.5">

            <div className="p-3 rounded-[18px] bg-[#171A20] border border-white/[0.05] shadow-neu-inset space-y-2">
              <label className="text-[10px] font-semibold text-[#8EA6C4] uppercase tracking-wider block">
                Subject Line (Editable)
              </label>
              <input
                type="text"
                value={draft.subject}
                onChange={(e) => setDraft({ ...draft, subject: e.target.value })}
                className="w-full py-1.5 px-2 rounded-lg bg-[#15171C] text-xs text-[#F5F7FA] border border-white/[0.05] focus:outline-none focus:border-[#8EA6C4]/40 font-medium"
              />
            </div>

            <div className="p-3 rounded-[18px] bg-[#171A20] border border-white/[0.05] shadow-neu-inset space-y-2">
              <label className="text-[10px] font-semibold text-[#8EA6C4] uppercase tracking-wider block">
                Email Body (Editable)
              </label>
              <textarea
                rows={9}
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                className="w-full p-2 rounded-lg bg-[#15171C] text-xs text-[#F5F7FA] border border-white/[0.05] focus:outline-none focus:border-[#8EA6C4]/40 leading-relaxed font-sans"
              />
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.05]">
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="px-3 py-2 rounded-[16px] bg-[#171A20] text-[#98A2B3] hover:text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn flex items-center space-x-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Re-draft</span>
              </button>

              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="px-3.5 py-2 rounded-[16px] bg-[#1D2128] hover:bg-[#252A33] text-[#F5F7FA] border border-white/[0.05] shadow-neu-btn active:shadow-neu-inset flex items-center space-x-1.5 font-medium transition-all"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#86A88D]" />
                      <span className="text-[#86A88D]">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#8EA6C4]" />
                      <span>Copy Draft</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleOpenEmailClient}
                  className="px-4 py-2 rounded-[16px] bg-[#8EA6C4] hover:bg-[#9DB4D1] text-[#15171C] text-xs font-semibold shadow-neu-accent flex items-center space-x-1.5 active:scale-98 transition-all"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in Mail App</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </EduModal>
  );
};
