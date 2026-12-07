import React, { useState, useMemo } from 'react';
import { ShieldCheck, Share2, Copy, Check, EyeOff, BookOpen } from 'lucide-react';
import { ClassItem } from '../types';
import {
  buildTimetableCard,
  encodeCardLink,
  getOrCreateLocalMemberId,
  shareTimetableCard,
} from '../services/timetableCardService';
import { EduModal } from './ui/EduModal';
import { triggerHaptic } from '../services/soundService';

interface ShareTimetableModalProps {
  isOpen: boolean;
  onClose: () => void;
  classes: ClassItem[];
  defaultName?: string;
}

export const ShareTimetableModal: React.FC<ShareTimetableModalProps> = ({
  isOpen,
  onClose,
  classes,
  defaultName = 'You',
}) => {
  const [displayName, setDisplayName] = useState<string>(defaultName || 'You');
  const [includeClassNames, setIncludeClassNames] = useState<boolean>(false); // busy-only default
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const previewCard = useMemo(() => {
    const memberId = getOrCreateLocalMemberId();
    return buildTimetableCard({
      id: memberId,
      displayName: displayName.trim() || 'Student',
      classes,
      includeClassNames,
    });
  }, [displayName, classes, includeClassNames]);

  const handleShare = async () => {
    setIsSharing(true);
    setStatusMsg(null);
    triggerHaptic('short');
    const res = await shareTimetableCard(previewCard);
    setIsSharing(false);
    if (res.shared) {
      setStatusMsg(
        res.method === 'native'
          ? 'Timetable card shared.'
          : 'Downloaded .edutrack timetable file.'
      );
    } else if (res.error) {
      setStatusMsg(res.error);
    }
  };

  const handleCopyLink = async () => {
    try {
      const link = encodeCardLink(previewCard);
      await navigator.clipboard.writeText(link);
      triggerHaptic('success');
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setStatusMsg('Could not copy link to clipboard.');
    }
  };

  return (
    <EduModal
      isOpen={isOpen}
      onClose={onClose}
      title="Share my timetable card"
      maxWidth="md"
    >
      <div className="space-y-4 font-sans text-[var(--ink)]">
        {/* Display Name */}
        <div className="space-y-1.5">
          <label
            htmlFor="share-card-name"
            className="text-xs font-medium text-[var(--mut)] block"
          >
            Your name on the card
          </label>
          <input
            id="share-card-name"
            type="text"
            maxLength={40}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Your first name"
            className="w-full min-h-[48px] px-3.5 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--acc)]"
          />
        </div>

        {/* Consent Choice: Busy-only (default) vs Class names */}
        <div className="space-y-2" role="radiogroup" aria-label="What to share">
          <p className="text-xs font-medium text-[var(--mut)]">
            Choose what classmates see
          </p>

          <button
            type="button"
            role="radio"
            aria-checked={!includeClassNames}
            onClick={() => {
              triggerHaptic('short');
              setIncludeClassNames(false);
            }}
            className={`w-full min-h-[56px] p-3.5 rounded-2xl border text-left flex items-start gap-3 transition-colors duration-200 cursor-pointer ${
              !includeClassNames
                ? 'bg-[var(--accsoft)] border-[var(--acc)]'
                : 'bg-[var(--card2)] border-[var(--line)]'
            }`}
          >
            <EyeOff
              className="w-5 h-5 mt-0.5 shrink-0"
              style={{ color: !includeClassNames ? 'var(--accT)' : 'var(--mut)' }}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--ink)]">
                  Busy & free times only
                </span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--card)] text-[var(--accT)]">
                  Default
                </span>
              </div>
              <p className="text-xs text-[var(--mut)] mt-0.5">
                Hides course names, codes, rooms, and teachers.
              </p>
            </div>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={includeClassNames}
            onClick={() => {
              triggerHaptic('short');
              setIncludeClassNames(true);
            }}
            className={`w-full min-h-[56px] p-3.5 rounded-2xl border text-left flex items-start gap-3 transition-colors duration-200 cursor-pointer ${
              includeClassNames
                ? 'bg-[var(--accsoft)] border-[var(--acc)]'
                : 'bg-[var(--card2)] border-[var(--line)]'
            }`}
          >
            <BookOpen
              className="w-5 h-5 mt-0.5 shrink-0"
              style={{ color: includeClassNames ? 'var(--accT)' : 'var(--mut)' }}
            />
            <div className="min-w-0 flex-1">
              <span className="text-sm font-semibold text-[var(--ink)] block">
                Include class names
              </span>
              <p className="text-xs text-[var(--mut)] mt-0.5">
                Shows course names (for example CS301 Operating Systems).
              </p>
            </div>
          </button>
        </div>

        {/* Summary & Privacy Guarantee */}
        <div className="p-3 rounded-xl bg-[var(--card2)] border border-[var(--line)] flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-[var(--accT)] shrink-0 mt-0.5" />
          <div className="text-xs text-[var(--mut)] leading-relaxed">
            <span className="font-mono text-[var(--ink)] font-medium">
              {previewCard.busy.length} weekly slots
            </span>{' '}
            will be included. Attendance, marks, files, email, and tasks are{' '}
            <span className="text-[var(--ink)] font-medium">never shared</span>.
          </div>
        </div>

        {statusMsg && (
          <p className="text-xs text-[var(--accT)] font-medium text-center">
            {statusMsg}
          </p>
        )}

        {/* Actions */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={isSharing || previewCard.busy.length === 0}
            onClick={handleShare}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[var(--acc)] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-opacity duration-200 active:scale-[0.99] cursor-pointer disabled:opacity-50"
          >
            <Share2 className="w-4 h-4" />
            <span>{isSharing ? 'Preparing card...' : 'Share .edutrack card'}</span>
          </button>

          <button
            type="button"
            disabled={previewCard.busy.length === 0}
            onClick={handleCopyLink}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-sm font-medium text-[var(--ink)] flex items-center justify-center gap-2 transition-colors duration-200 cursor-pointer disabled:opacity-50"
          >
            {copiedLink ? (
              <>
                <Check className="w-4 h-4 text-[var(--ok)]" />
                <span className="text-[var(--ok)]">Share link copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-[var(--mut)]" />
                <span>Copy invite link</span>
              </>
            )}
          </button>

          {previewCard.busy.length === 0 && (
            <p className="text-xs text-[var(--warn)] text-center">
              Add at least one class to your timetable before sharing.
            </p>
          )}
        </div>
      </div>
    </EduModal>
  );
};
