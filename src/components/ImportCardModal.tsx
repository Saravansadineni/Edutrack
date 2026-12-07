import React, { useState, useEffect } from 'react';
import { Users, Calendar, AlertTriangle, Check, Upload } from 'lucide-react';
import { Group } from '../types';
import {
  cardToMember,
  parseAndValidateTimetableCard,
  parseIncomingCardUrl,
  TimetableCardV1,
} from '../services/timetableCardService';
import { MAX_GROUP_MEMBERS } from '../services/groupsStorageService';
import { EduModal } from './ui/EduModal';
import { triggerHaptic } from '../services/soundService';

interface ImportCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  groups: Group[];
  initialCard?: TimetableCardV1 | null;
  initialError?: string | null;
  onConfirmImport: (
    card: TimetableCardV1,
    targetGroupId: string | null,
    newGroupName?: string
  ) => { ok: boolean; message: string };
}

export const ImportCardModal: React.FC<ImportCardModalProps> = ({
  isOpen,
  onClose,
  groups,
  initialCard = null,
  initialError = null,
  onConfirmImport,
}) => {
  const [card, setCard] = useState<TimetableCardV1 | null>(initialCard);
  const [errorMsg, setErrorMsg] = useState<string | null>(initialError);
  const [pastedText, setPastedText] = useState('');
  const [selectedGroupId, setSelectedGroupId] = useState<string>(
    groups[0]?.id || '__new__'
  );
  const [newGroupName, setNewGroupName] = useState('Study Group');
  const [resultMsg, setResultMsg] = useState<string | null>(null);

  useEffect(() => {
    setCard(initialCard);
    setErrorMsg(initialError);
    setResultMsg(null);
    setSelectedGroupId(groups[0]?.id || '__new__');
  }, [initialCard, initialError, isOpen, groups]);

  const handleParseInput = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      setErrorMsg('Paste a timetable link or choose a .edutrack file first.');
      return;
    }
    const res = trimmed.startsWith('edutrack://')
      ? parseIncomingCardUrl(trimmed)
      : parseAndValidateTimetableCard(trimmed);
    if (res.ok) {
      setCard(res.card);
      setErrorMsg(null);
    } else {
      setCard(null);
      setErrorMsg('error' in res ? res.error : 'Invalid timetable card.');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 32 * 1024) {
      setCard(null);
      setErrorMsg('This file is larger than the 32 KB timetable card limit.');
      return;
    }
    try {
      const text = await file.text();
      handleParseInput(text);
    } catch {
      setErrorMsg('Could not read this file.');
    }
  };

  const existingMatch =
    card && selectedGroupId !== '__new__'
      ? groups
          .find((g) => g.id === selectedGroupId)
          ?.members.find((m) => m.id === card.id)
      : undefined;

  const targetGroup =
    selectedGroupId !== '__new__'
      ? groups.find((g) => g.id === selectedGroupId)
      : undefined;

  const isTargetFull =
    Boolean(targetGroup) &&
    !existingMatch &&
    (targetGroup?.members.length ?? 0) >= MAX_GROUP_MEMBERS;

  const handleConfirm = () => {
    if (!card) return;
    triggerHaptic('short');
    const outcome = onConfirmImport(
      card,
      selectedGroupId === '__new__' ? null : selectedGroupId,
      selectedGroupId === '__new__' ? newGroupName : undefined
    );
    if (outcome.ok) {
      triggerHaptic('success');
      setResultMsg(outcome.message);
      setTimeout(() => onClose(), 550);
    } else {
      setErrorMsg(outcome.message);
    }
  };

  return (
    <EduModal
      isOpen={isOpen}
      onClose={onClose}
      title={card ? 'Add to a group?' : 'Import timetable card'}
      maxWidth="md"
    >
      <div className="space-y-4 font-sans text-[var(--ink)]">
        {!card && (
          <div className="space-y-3">
            <label className="w-full min-h-[56px] p-3.5 rounded-2xl bg-[var(--card2)] border border-dashed border-[var(--line)] flex items-center justify-center gap-2 text-sm font-medium text-[var(--accT)] cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>Choose a .edutrack card file</span>
              <input
                type="file"
                accept=".edutrack,.json,application/json"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>

            <div className="space-y-1.5">
              <label
                htmlFor="import-card-paste"
                className="text-xs font-medium text-[var(--mut)] block"
              >
                Or paste an invite link / card text
              </label>
              <textarea
                id="import-card-paste"
                rows={3}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="edutrack://card?v=1&d=..."
                className="w-full p-3 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-xs font-mono text-[var(--ink)] focus:outline-none focus:border-[var(--acc)]"
              />
              <button
                type="button"
                onClick={() => handleParseInput(pastedText)}
                className="w-full min-h-[48px] rounded-xl bg-[var(--acc)] text-white text-sm font-semibold cursor-pointer"
              >
                Preview card
              </button>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[var(--badbg)] text-[var(--bad)] flex items-start gap-2.5 text-xs"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {card && (
          <>
            {/* Card Preview */}
            <div className="p-4 rounded-2xl bg-[var(--card2)] border border-[var(--line)] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-semibold text-[var(--ink)]">
                  {card.displayName}
                </span>
                <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-[var(--accsoft)] text-[var(--accT)]">
                  {card.busyOnly ? 'Busy times only' : 'Includes class names'}
                </span>
              </div>
              <div className="flex items-center gap-4 text-xs text-[var(--mut)] font-mono">
                <span className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  {cardToMember(card).busy.length} weekly blocks
                </span>
                <span>
                  Updated {new Date(card.updatedAt).toLocaleDateString()}
                </span>
              </div>
              {existingMatch && (
                <p className="text-xs text-[var(--accT)] pt-1">
                  Already in this group — importing will update with the newest times.
                </p>
              )}
            </div>

            {/* Destination Group Selector */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--mut)] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>Select group</span>
              </p>

              <div className="space-y-1.5">
                {groups.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGroupId(g.id)}
                    className={`w-full min-h-[48px] px-3.5 rounded-xl border text-left flex items-center justify-between text-sm transition-colors duration-150 cursor-pointer ${
                      selectedGroupId === g.id
                        ? 'bg-[var(--accsoft)] border-[var(--acc)] text-[var(--ink)] font-semibold'
                        : 'bg-[var(--card2)] border-[var(--line)] text-[var(--ink)]'
                    }`}
                  >
                    <span className="truncate">{g.name}</span>
                    <span className="text-xs font-mono text-[var(--mut)] shrink-0">
                      {g.members.length}/{MAX_GROUP_MEMBERS}
                    </span>
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => setSelectedGroupId('__new__')}
                  className={`w-full min-h-[48px] px-3.5 rounded-xl border text-left flex items-center justify-between text-sm transition-colors duration-150 cursor-pointer ${
                    selectedGroupId === '__new__'
                      ? 'bg-[var(--accsoft)] border-[var(--acc)] text-[var(--ink)] font-semibold'
                      : 'bg-[var(--card2)] border-[var(--line)] text-[var(--ink)]'
                  }`}
                >
                  <span>+ Create a new group</span>
                </button>
              </div>

              {selectedGroupId === '__new__' && (
                <input
                  type="text"
                  maxLength={40}
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="Group name (e.g. CSE Squad)"
                  className="w-full min-h-[48px] px-3.5 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--acc)]"
                />
              )}
            </div>

            {resultMsg && (
              <div className="p-3 rounded-xl bg-[var(--okbg)] text-[var(--ok)] text-xs font-medium flex items-center gap-2">
                <Check className="w-4 h-4 shrink-0" />
                <span>{resultMsg}</span>
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[48px] rounded-xl bg-[var(--card2)] border border-[var(--line)] text-sm font-medium text-[var(--mut)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isTargetFull}
                onClick={handleConfirm}
                className="flex-1 min-h-[48px] rounded-xl bg-[var(--acc)] text-white text-sm font-semibold cursor-pointer disabled:opacity-45"
              >
                {existingMatch ? 'Update member' : 'Import to group'}
              </button>
            </div>
          </>
        )}
      </div>
    </EduModal>
  );
};
