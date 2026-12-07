import type { Group, GroupDay, Member } from '../types/index.ts';
import {
  DEFAULT_GROUP_DAYS,
  commonFree,
  parseTimeToMinutes,
} from './freeTimeEngine.ts';

export const MAX_GROUP_MEMBERS = 10;
export const GROUPS_STORAGE_KEY = 'edutrack_groups_v1';

// Distinct high-contrast colors for group member blocks & chips (never reliance on color alone; paired with names)
export const GROUP_MEMBER_COLORS = [
  '#5B8DEF', // Blue
  '#4CC3B5', // Teal
  '#F5C469', // Amber
  '#A78BFA', // Soft Violet
  '#F48C8C', // Coral
  '#7AD9A3', // Mint Green
  '#60A5FA', // Sky
  '#FB923C', // Orange
  '#E879F9', // Orchid
  '#38BDF8', // Cyan
];

const JS_DAY_TO_GROUP_DAY: Record<number, GroupDay | null> = {
  0: null,
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
};

export function loadGroups(storage?: Storage): Group[] {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    const raw = store?.getItem(GROUPS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (g): g is Group =>
        Boolean(g && typeof g.id === 'string' && typeof g.name === 'string' && Array.isArray(g.members))
    );
  } catch {
    return [];
  }
}

export function saveGroups(groups: Group[], storage?: Storage): void {
  try {
    const store = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    store?.setItem(GROUPS_STORAGE_KEY, JSON.stringify(groups));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('edutrack_groups_changed'));
    }
  } catch (err) {
    console.warn('[GroupsStorage] Could not persist groups:', err);
  }
}

export function pickColorForNewMember(existingMembers: Member[], preferredColor?: string): string {
  const used = new Set(existingMembers.map((m) => m.color.toLowerCase()));
  if (preferredColor && !used.has(preferredColor.toLowerCase())) {
    return preferredColor;
  }
  const available = GROUP_MEMBER_COLORS.find((c) => !used.has(c.toLowerCase()));
  return available || GROUP_MEMBER_COLORS[existingMembers.length % GROUP_MEMBER_COLORS.length];
}

export function createGroup(
  groups: Group[],
  name: string,
  initialMember?: Member
): { groups: Group[]; created: Group } {
  const cleanName = name.trim().slice(0, 40) || 'Study Group';
  const id = `grp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const members: Member[] = [];
  if (initialMember) {
    members.push({
      ...initialMember,
      color: pickColorForNewMember([], initialMember.color),
    });
  }
  const created: Group = { id, name: cleanName, members };
  return { groups: [created, ...groups], created };
}

export function deleteGroup(groups: Group[], groupId: string): Group[] {
  return groups.filter((g) => g.id !== groupId);
}

export function removeMemberFromGroup(
  groups: Group[],
  groupId: string,
  memberId: string
): Group[] {
  return groups.map((g) => {
    if (g.id !== groupId) return g;
    return {
      ...g,
      members: g.members.filter((m) => m.id !== memberId),
    };
  });
}

export interface UpsertMemberOutcome {
  ok: boolean;
  action: 'added' | 'updated' | 'ignored_older' | 'full';
  groups: Group[];
  message: string;
}

/**
 * Adds a member or replaces an existing member matched by `id`.
 * When replacing, the newest `updatedAt` wins. Caps groups at MAX_GROUP_MEMBERS (10).
 */
export function upsertMemberIntoGroup(
  groups: Group[],
  groupId: string,
  incoming: Member
): UpsertMemberOutcome {
  const target = groups.find((g) => g.id === groupId);
  if (!target) {
    return { ok: false, action: 'full', groups, message: 'Group not found.' };
  }

  const existingIdx = target.members.findIndex((m) => m.id === incoming.id);
  if (existingIdx >= 0) {
    const existing = target.members[existingIdx];
    const existingMs = Date.parse(existing.updatedAt || '');
    const incomingMs = Date.parse(incoming.updatedAt || '');
    if (!Number.isNaN(existingMs) && !Number.isNaN(incomingMs) && incomingMs < existingMs) {
      return {
        ok: true,
        action: 'ignored_older',
        groups,
        message: `${existing.displayName} already has a newer timetable saved.`,
      };
    }

    const updatedMembers = [...target.members];
    updatedMembers[existingIdx] = {
      ...incoming,
      color: existing.color || pickColorForNewMember(target.members, incoming.color),
    };
    const nextGroups = groups.map((g) =>
      g.id === groupId ? { ...g, members: updatedMembers } : g
    );
    return {
      ok: true,
      action: 'updated',
      groups: nextGroups,
      message: `Updated ${incoming.displayName}'s timetable.`,
    };
  }

  if (target.members.length >= MAX_GROUP_MEMBERS) {
    return {
      ok: false,
      action: 'full',
      groups,
      message: `This group already has the maximum of ${MAX_GROUP_MEMBERS} members.`,
    };
  }

  const assignedColor = pickColorForNewMember(target.members, incoming.color);
  const nextGroups = groups.map((g) =>
    g.id === groupId
      ? { ...g, members: [...g.members, { ...incoming, color: assignedColor }] }
      : g
  );
  return {
    ok: true,
    action: 'added',
    groups: nextGroups,
    message: `Added ${incoming.displayName} to ${target.name}.`,
  };
}

/**
 * Checks whether all members in a group (with at least 2 members) are free right now
 * within typical campus daytime bounds (08:00-18:00, Mon-Sat).
 */
export function findGroupFreeNow(
  groups: Group[],
  now: Date = new Date(),
  windowStart = '08:00',
  windowEnd = '18:00'
): { groupName: string; until: string; minutesLeft: number } | null {
  const groupDay = JS_DAY_TO_GROUP_DAY[now.getDay()];
  if (!groupDay || !DEFAULT_GROUP_DAYS.includes(groupDay)) return null;

  const nowMin = now.getHours() * 60 + now.getMinutes();
  for (const grp of groups) {
    if (grp.members.length < 2) continue;
    const slots = commonFree(grp.members, 15, {
      days: [groupDay],
      windowStart,
      windowEnd,
    });
    for (const slot of slots) {
      const s = parseTimeToMinutes(slot.start);
      const e = parseTimeToMinutes(slot.end);
      if (s !== null && e !== null && nowMin >= s && nowMin < e) {
        return {
          groupName: grp.name,
          until: slot.end,
          minutesLeft: e - nowMin,
        };
      }
    }
  }
  return null;
}
