import React, { useState, useMemo } from 'react';
import {
  Users,
  Plus,
  Share2,
  Download,
  Trash2,
  Clock,
  Check,
  UserPlus,
} from 'lucide-react';
import { ClassItem, Group, GroupDay, Member } from '../types';
import {
  commonFree,
  DEFAULT_GROUP_DAYS,
  DEFAULT_MIN_FREE_MINUTES,
  DEFAULT_WINDOW_END,
  DEFAULT_WINDOW_START,
  formatMinutesToTime,
  parseTimeToMinutes,
} from '../services/freeTimeEngine';
import {
  buildTimetableCard,
  cardToMember,
  getOrCreateLocalMemberId,
} from '../services/timetableCardService';
import {
  MAX_GROUP_MEMBERS,
  pickColorForNewMember,
} from '../services/groupsStorageService';
import { triggerHaptic } from '../services/soundService';
import { EduModal } from './ui/EduModal';

interface GroupsViewProps {
  groups: Group[];
  classes: ClassItem[];
  onCreateGroup: (name: string, includeMe: boolean) => void;
  onDeleteGroup: (groupId: string) => void;
  onRemoveMember: (groupId: string, memberId: string) => void;
  onAddSelfToGroup: (groupId: string, me: Member) => void;
  onOpenShareCard: () => void;
  onOpenImportCard: () => void;
}

const WINDOW_START_MIN = parseTimeToMinutes(DEFAULT_WINDOW_START) ?? 480; // 08:00
const WINDOW_END_MIN = parseTimeToMinutes(DEFAULT_WINDOW_END) ?? 1080; // 18:00
const WINDOW_SPAN = WINDOW_END_MIN - WINDOW_START_MIN;

export const GroupsView: React.FC<GroupsViewProps> = ({
  groups,
  classes,
  onCreateGroup,
  onDeleteGroup,
  onRemoveMember,
  onAddSelfToGroup,
  onOpenShareCard,
  onOpenImportCard,
}) => {
  const [selectedGroupId, setSelectedGroupId] = useState<string>(
    () => groups[0]?.id || ''
  );
  const [disabledMemberIds, setDisabledMemberIds] = useState<Record<string, boolean>>({});
  const [minMinutes, setMinMinutes] = useState<number>(DEFAULT_MIN_FREE_MINUTES);
  const [showFreeResults, setShowFreeResults] = useState<boolean>(true);
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [newGroupName, setNewGroupName] = useState<string>('');
  const [includeSelfOnCreate, setIncludeSelfOnCreate] = useState<boolean>(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedDayDetails, setSelectedDayDetails] = useState<GroupDay | null>(null);

  const localMemberId = useMemo(() => getOrCreateLocalMemberId(), []);

  const activeGroup = useMemo(() => {
    if (groups.length === 0) return null;
    return groups.find((g) => g.id === selectedGroupId) || groups[0];
  }, [groups, selectedGroupId]);

  const activeMembers = useMemo(() => {
    if (!activeGroup) return [];
    return activeGroup.members.filter((m) => !disabledMemberIds[m.id]);
  }, [activeGroup, disabledMemberIds]);

  const commonFreeSlots = useMemo(() => {
    if (activeMembers.length === 0) return [];
    return commonFree(activeMembers, minMinutes, {
      days: DEFAULT_GROUP_DAYS,
      windowStart: DEFAULT_WINDOW_START,
      windowEnd: DEFAULT_WINDOW_END,
    });
  }, [activeMembers, minMinutes]);

  // Index common-free intervals by day for visual grid overlays
  const freeByDay = useMemo(() => {
    const map: Record<GroupDay, typeof commonFreeSlots> = {
      Mon: [],
      Tue: [],
      Wed: [],
      Thu: [],
      Fri: [],
      Sat: [],
    };
    for (const slot of commonFreeSlots) {
      map[slot.day].push(slot);
    }
    return map;
  }, [commonFreeSlots]);

  const isMeInActiveGroup = useMemo(() => {
    if (!activeGroup) return false;
    return activeGroup.members.some((m) => m.id === localMemberId);
  }, [activeGroup, localMemberId]);

  const toggleMember = (memberId: string) => {
    triggerHaptic('short');
    setDisabledMemberIds((prev) => ({ ...prev, [memberId]: !prev[memberId] }));
  };

  const handleAddMyself = () => {
    if (!activeGroup) return;
    triggerHaptic('short');
    const card = buildTimetableCard({
      id: localMemberId,
      displayName: 'You',
      color: pickColorForNewMember(activeGroup.members),
      classes,
      includeClassNames: false,
    });
    onAddSelfToGroup(activeGroup.id, cardToMember(card));
  };

  const handleCreateSubmit = () => {
    triggerHaptic('short');
    onCreateGroup(newGroupName.trim() || 'Study Group', includeSelfOnCreate);
    setNewGroupName('');
    setIsCreateOpen(false);
  };

  return (
    <div className="space-y-4 pb-8 font-sans">
      {/* Quick Action Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            triggerHaptic('short');
            onOpenShareCard();
          }}
          className="flex-1 min-w-[140px] min-h-[48px] px-3.5 rounded-2xl bg-[var(--acc)] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-opacity duration-200 active:scale-[0.99]"
        >
          <Share2 className="w-4 h-4" />
          <span>Share my card</span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic('short');
            onOpenImportCard();
          }}
          className="flex-1 min-w-[130px] min-h-[48px] px-3.5 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-sm font-semibold text-[var(--ink)] flex items-center justify-center gap-2 cursor-pointer transition-colors duration-200"
        >
          <Download className="w-4 h-4 text-[var(--accT)]" />
          <span>Import card</span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic('short');
            setIsCreateOpen(true);
          }}
          aria-label="Create group"
          className="min-h-[48px] px-3.5 rounded-2xl bg-[var(--card2)] border border-[var(--line)] text-sm font-semibold text-[var(--ink)] flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New group</span>
        </button>
      </div>

      {/* Empty State */}
      {groups.length === 0 && (
        <div className="p-6 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--accsoft)] text-[var(--accT)] flex items-center justify-center mx-auto">
            <Users className="w-6 h-6" />
          </div>
          <h3 className="text-base font-semibold text-[var(--ink)]">
            Find when everyone is free
          </h3>
          <p className="text-sm text-[var(--mut)] max-w-xs mx-auto">
            Share your timetable card or import a friend&apos;s .edutrack card. Everything stays on your phone — no login needed.
          </p>
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="min-h-[48px] px-5 rounded-xl bg-[var(--acc)] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create first group</span>
          </button>
        </div>
      )}

      {/* Group Selector Chips (Wrap cleanly, no horizontal scroll) */}
      {groups.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {groups.map((g) => {
            const isSel = activeGroup?.id === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setSelectedGroupId(g.id);
                }}
                className={`min-h-[44px] px-3.5 rounded-xl border text-sm font-medium flex items-center gap-2 transition-colors duration-150 cursor-pointer ${
                  isSel
                    ? 'bg-[var(--accsoft)] border-[var(--acc)] text-[var(--accT)]'
                    : 'bg-[var(--card)] border-[var(--line)] text-[var(--ink)]'
                }`}
              >
                <span>{g.name}</span>
                <span className="font-mono text-xs text-[var(--mut)]">
                  {g.members.length}/{MAX_GROUP_MEMBERS}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Active Group Detail */}
      {activeGroup && (
        <div className="space-y-4">
          {/* Group Header & Member Chips */}
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[var(--ink)]">
                {activeGroup.name}
              </h3>
              <p className="text-xs text-[var(--mut)]">
                Tap members to include or exclude · Max {MAX_GROUP_MEMBERS}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {!isMeInActiveGroup && activeGroup.members.length < MAX_GROUP_MEMBERS && (
                <button
                  type="button"
                  onClick={handleAddMyself}
                  className="min-h-[44px] px-3 rounded-xl bg-[var(--accsoft)] text-[var(--accT)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add me</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setConfirmDeleteId(activeGroup.id)}
                aria-label={`Leave or delete ${activeGroup.name}`}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-[var(--badbg)] text-[var(--bad)] flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Toggleable Member Chips */}
          {activeGroup.members.length === 0 ? (
            <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] text-sm text-[var(--mut)] flex items-center justify-between gap-3">
              <span>No members yet. Add yourself or import a friend&apos;s card.</span>
              <button
                type="button"
                onClick={handleAddMyself}
                className="min-h-[44px] px-3 rounded-xl bg-[var(--acc)] text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                Add me
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {activeGroup.members.map((member) => {
                const enabled = !disabledMemberIds[member.id];
                return (
                  <div
                    key={member.id}
                    className={`inline-flex items-center rounded-full border min-h-[44px] pl-3 pr-1.5 transition-opacity duration-150 ${
                      enabled
                        ? 'bg-[var(--card)] border-[var(--line)] opacity-100'
                        : 'bg-[var(--card2)] border-[var(--line)] opacity-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleMember(member.id)}
                      aria-pressed={enabled}
                      className="flex items-center gap-2 py-2 pr-2 text-sm font-medium text-[var(--ink)] cursor-pointer"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: member.color }}
                        aria-hidden="true"
                      />
                      <span>{member.displayName}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveMember(activeGroup.id, member.id)}
                      aria-label={`Remove ${member.displayName}`}
                      className="w-8 h-8 rounded-full text-[var(--mut)] hover:text-[var(--bad)] flex items-center justify-center text-xs cursor-pointer"
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Color-coded Week Grid (Vertical scroll only, 08:00–18:00, Mon–Sat) */}
          {activeMembers.length > 0 && (
            <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--line)] space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-mono text-[var(--mut)]">
                  {DEFAULT_WINDOW_START} – {DEFAULT_WINDOW_END}
                </span>
                <span className="text-[var(--ok)] font-medium flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  <span>Green = All free</span>
                </span>
              </div>

              <div className="space-y-2.5">
                {DEFAULT_GROUP_DAYS.map((day) => {
                  const dayFreeSlots = freeByDay[day];
                  const isExpanded = selectedDayDetails === day;
                  return (
                    <div key={day} className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedDayDetails(isExpanded ? null : day)
                        }
                        className="w-full flex items-center gap-2.5 text-left cursor-pointer"
                      >
                        <span className="w-9 font-mono text-xs font-medium text-[var(--mut)] shrink-0">
                          {day}
                        </span>
                        <div className="flex-1 h-7 rounded-lg bg-[var(--card2)] relative overflow-hidden border border-[var(--line)]">
                          {/* Common free highlights underneath */}
                          {dayFreeSlots.map((slot, idx) => {
                            const s = parseTimeToMinutes(slot.start) ?? WINDOW_START_MIN;
                            const e = parseTimeToMinutes(slot.end) ?? WINDOW_END_MIN;
                            const leftPct = Math.max(0, ((s - WINDOW_START_MIN) / WINDOW_SPAN) * 100);
                            const widthPct = Math.max(0, ((e - s) / WINDOW_SPAN) * 100);
                            return (
                              <div
                                key={`free-${idx}`}
                                title={`Everyone free ${slot.start}–${slot.end}`}
                                className="absolute top-0 bottom-0 bg-[var(--okbg)] border-x border-[var(--ok)]/60"
                                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                              />
                            );
                          })}

                          {/* Member busy blocks */}
                          {activeMembers.map((member, mIdx) =>
                            member.busy
                              .filter((b) => b.day === day)
                              .map((b, bIdx) => {
                                const s = Math.max(
                                  WINDOW_START_MIN,
                                  parseTimeToMinutes(b.start) ?? WINDOW_START_MIN
                                );
                                const e = Math.min(
                                  WINDOW_END_MIN,
                                  parseTimeToMinutes(b.end) ?? WINDOW_END_MIN
                                );
                                if (e <= s) return null;
                                const leftPct = ((s - WINDOW_START_MIN) / WINDOW_SPAN) * 100;
                                const widthPct = ((e - s) / WINDOW_SPAN) * 100;
                                const laneHeightPct = 100 / Math.max(1, activeMembers.length);
                                const topPct = mIdx * laneHeightPct;
                                return (
                                  <div
                                    key={`${member.id}-${bIdx}`}
                                    title={`${member.displayName}: ${b.start}–${b.end}${b.label ? ` (${b.label})` : ''}`}
                                    className="absolute rounded-[2px] opacity-90"
                                    style={{
                                      left: `${leftPct}%`,
                                      width: `${Math.max(widthPct, 1.5)}%`,
                                      top: `${topPct}%`,
                                      height: `${laneHeightPct}%`,
                                      backgroundColor: member.color,
                                    }}
                                  />
                                );
                              })
                          )}
                        </div>
                        <span className="w-12 text-right font-mono text-[11px] text-[var(--mut)] shrink-0">
                          {dayFreeSlots.length > 0
                            ? `${dayFreeSlots[0].durationMinutes}m+`
                            : 'Busy'}
                        </span>
                      </button>

                      {/* Tap day row to expand plain text breakdown (keeps accessibility without relying on color alone) */}
                      {isExpanded && (
                        <div className="pl-11 pr-2 pb-1 space-y-1 text-xs text-[var(--mut)]">
                          {dayFreeSlots.length > 0 ? (
                            dayFreeSlots.map((slot, idx) => (
                              <div key={idx} className="font-mono text-[var(--ok)]">
                                Everyone free: {slot.start}–{slot.end} ({slot.durationMinutes} min)
                              </div>
                            ))
                          ) : (
                            <div>No common slot ≥ {minMinutes} min on {day}.</div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="pt-2 border-t border-[var(--line)] flex flex-wrap gap-3 text-xs text-[var(--mut)]">
                {activeMembers.map((m) => (
                  <span key={m.id} className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-sm"
                      style={{ backgroundColor: m.color }}
                    />
                    <span>{m.displayName}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Minimum Slot Filter + Find Common Free Time */}
          {activeMembers.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--mut)] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Minimum break</span>
                </span>
                <div className="flex items-center gap-1.5">
                  {[30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setMinMinutes(mins)}
                      className={`min-h-[36px] px-2.5 rounded-lg text-xs font-mono cursor-pointer ${
                        minMinutes === mins
                          ? 'bg-[var(--acc)] text-white font-semibold'
                          : 'bg-[var(--card2)] text-[var(--mut)]'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic('short');
                  setShowFreeResults(true);
                }}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[var(--acc)] text-white text-sm font-semibold cursor-pointer"
              >
                Find common free time
              </button>

              {showFreeResults && (
                <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
                  {commonFreeSlots.length === 0 ? (
                    <p className="py-3 text-sm text-[var(--mut)]">
                      No common free slot of at least {minMinutes} minutes across the selected members.
                    </p>
                  ) : (
                    commonFreeSlots.slice(0, 8).map((slot, i) => (
                      <div
                        key={`${slot.day}-${slot.start}-${i}`}
                        className="py-3 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2 h-2 rounded-full bg-[var(--ok)] shrink-0" />
                          <span className="text-sm font-medium text-[var(--ink)] truncate">
                            Everyone free: <span className="font-mono">{slot.day} {slot.start}–{slot.end}</span>
                          </span>
                        </div>
                        <span className="font-mono text-xs text-[var(--ok)] shrink-0">
                          {slot.durationMinutes >= 60
                            ? `${Math.floor(slot.durationMinutes / 60)}h ${slot.durationMinutes % 60 ? `${slot.durationMinutes % 60}m` : ''}`.trim()
                            : `${slot.durationMinutes} min`}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Create Group Modal */}
      <EduModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title="Create study group"
        maxWidth="sm"
      >
        <div className="space-y-4 font-sans">
          <div className="space-y-1.5">
            <label htmlFor="new-group-name" className="text-xs font-medium text-[var(--mut)] block">
              Group name
            </label>
            <input
              id="new-group-name"
              type="text"
              maxLength={40}
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="e.g. CSE Project Team"
              className="w-full min-h-[48px] px-3.5 rounded-xl bg-[var(--card2)] border border-[var(--line)] text-sm text-[var(--ink)] focus:outline-none focus:border-[var(--acc)]"
            />
          </div>

          <label className="flex items-center gap-3 min-h-[48px] cursor-pointer">
            <input
              type="checkbox"
              checked={includeSelfOnCreate}
              onChange={(e) => setIncludeSelfOnCreate(e.target.checked)}
              className="w-5 h-5 rounded accent-[var(--acc)]"
            />
            <span className="text-sm text-[var(--ink)]">
              Add my timetable automatically
            </span>
          </label>

          <button
            type="button"
            onClick={handleCreateSubmit}
            className="w-full min-h-[48px] rounded-xl bg-[var(--acc)] text-white text-sm font-semibold cursor-pointer"
          >
            Create group
          </button>
        </div>
      </EduModal>

      {/* Confirm Leave/Delete Group Modal */}
      <EduModal
        isOpen={Boolean(confirmDeleteId)}
        onClose={() => setConfirmDeleteId(null)}
        title="Leave this group?"
        maxWidth="sm"
      >
        <div className="space-y-4 font-sans">
          <p className="text-sm text-[var(--mut)]">
            This removes the group and its imported timetable cards from your phone. Your own timetable stays untouched.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteId(null)}
              className="flex-1 min-h-[48px] rounded-xl bg-[var(--card2)] text-sm font-medium text-[var(--ink)] cursor-pointer"
            >
              Keep
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirmDeleteId) {
                  onDeleteGroup(confirmDeleteId);
                  setConfirmDeleteId(null);
                }
              }}
              className="flex-1 min-h-[48px] rounded-xl bg-[var(--badbg)] text-[var(--bad)] text-sm font-semibold cursor-pointer"
            >
              Delete group
            </button>
          </div>
        </div>
      </EduModal>
    </div>
  );
};
