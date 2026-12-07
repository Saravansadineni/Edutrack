/**
 * EduTrack Groups — Phase 1: Pure Free-Time Engine
 *
 * Pure, side-effect-free interval arithmetic to merge busy class schedules,
 * calculate free gaps inside a daily window, and find common free time slots
 * across group members.
 *
 * Defaults:
 *   - Days: Mon to Sat
 *   - Daily window: 08:00 to 18:00
 *   - Minimum slot length: 45 minutes
 *   All defaults can be overridden via optional parameters.
 */

import type {
  GroupDay,
  BusyBlock,
  TimeInterval,
  CommonFreeSlot,
  Member,
  Group,
} from '../types/index.ts';

export type {
  GroupDay,
  BusyBlock,
  TimeInterval,
  CommonFreeSlot,
  Member,
  Group,
};

export const DEFAULT_GROUP_DAYS: GroupDay[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DEFAULT_WINDOW_START = '08:00';
export const DEFAULT_WINDOW_END = '18:00';
export const DEFAULT_MIN_FREE_MINUTES = 45;

const TIME_PATTERN = /^(\d{1,2}):(\d{2})$/;

/**
 * Convert an "HH:mm" string into minutes since midnight (0 to 1440).
 * Returns null if the string is invalid or out of range.
 */
export function parseTimeToMinutes(hhmm: string): number | null {
  if (typeof hhmm !== 'string') return null;
  const match = TIME_PATTERN.exec(hhmm.trim());
  if (!match) return null;

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return null;
  if (hours < 0 || hours > 24 || minutes < 0 || minutes > 59) return null;
  if (hours === 24 && minutes !== 0) return null;

  return hours * 60 + minutes;
}

/**
 * Convert minutes since midnight (0..1440) back to zero-padded "HH:mm".
 */
export function formatMinutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.round(totalMinutes)));
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

interface MinuteInterval {
  startMin: number;
  endMin: number;
}

/**
 * Normalize a single time block into same-day minute bounds without ever crossing midnight.
 * - Blocks where end < start (e.g. "23:00" to "01:00") are clamped to end at "24:00" (1440)
 *   on that same day so they never wrap into early morning or the next day.
 * - Zero-length or malformed blocks are ignored (returns null).
 */
function normalizeSameDayInterval(block: { start: string; end: string }): MinuteInterval | null {
  const startMin = parseTimeToMinutes(block.start);
  const rawEndMin = parseTimeToMinutes(block.end);
  if (startMin === null || rawEndMin === null) return null;
  if (startMin === rawEndMin) return null;

  // Prevent wrapping past midnight into 00:00..startMin
  const endMin = rawEndMin < startMin ? 1440 : rawEndMin;
  if (endMin <= startMin) return null;

  return { startMin, endMin };
}

/**
 * Merge overlapping and back-to-back busy blocks into sorted non-overlapping intervals.
 *
 * Example:
 *   [{ start: '09:00', end: '10:00' }, { start: '10:00', end: '11:00' }]
 *   -> [{ start: '09:00', end: '11:00' }]
 */
export function mergeBusy(blocks: Array<{ start: string; end: string }>): TimeInterval[] {
  if (!Array.isArray(blocks) || blocks.length === 0) return [];

  const normalized: MinuteInterval[] = [];
  for (const b of blocks) {
    const interval = normalizeSameDayInterval(b);
    if (interval) normalized.push(interval);
  }

  if (normalized.length === 0) return [];

  normalized.sort((a, b) => (a.startMin !== b.startMin ? a.startMin - b.startMin : a.endMin - b.endMin));

  const merged: MinuteInterval[] = [normalized[0]];
  for (let i = 1; i < normalized.length; i++) {
    const next = normalized[i];
    const last = merged[merged.length - 1];
    // Overlap OR back-to-back (next.startMin <= last.endMin)
    if (next.startMin <= last.endMin) {
      last.endMin = Math.max(last.endMin, next.endMin);
    } else {
      merged.push({ ...next });
    }
  }

  return merged.map((m) => ({
    start: formatMinutesToTime(m.startMin),
    end: formatMinutesToTime(m.endMin),
  }));
}

/**
 * Calculate free intervals within [windowStart, windowEnd] given a day's busy blocks.
 * Defaults to 08:00 to 18:00. Never crosses midnight.
 */
export function freeBlocks(
  busy: Array<{ start: string; end: string }>,
  windowStart: string = DEFAULT_WINDOW_START,
  windowEnd: string = DEFAULT_WINDOW_END
): TimeInterval[] {
  const wStart = parseTimeToMinutes(windowStart);
  const wEnd = parseTimeToMinutes(windowEnd);

  // Reject invalid or midnight-crossing windows (where windowEnd <= windowStart)
  if (wStart === null || wEnd === null || wEnd <= wStart) {
    return [];
  }

  // Clamp busy intervals strictly inside [wStart, wEnd]
  const clipped: Array<{ start: string; end: string }> = [];
  if (Array.isArray(busy)) {
    for (const b of busy) {
      const interval = normalizeSameDayInterval(b);
      if (!interval) continue;
      if (interval.endMin <= wStart || interval.startMin >= wEnd) continue;

      clipped.push({
        start: formatMinutesToTime(Math.max(interval.startMin, wStart)),
        end: formatMinutesToTime(Math.min(interval.endMin, wEnd)),
      });
    }
  }

  const mergedBusy = mergeBusy(clipped);
  const free: TimeInterval[] = [];
  let cursor = wStart;

  for (const b of mergedBusy) {
    const bStart = parseTimeToMinutes(b.start)!;
    const bEnd = parseTimeToMinutes(b.end)!;
    if (bStart > cursor) {
      free.push({
        start: formatMinutesToTime(cursor),
        end: formatMinutesToTime(bStart),
      });
    }
    cursor = Math.max(cursor, bEnd);
  }

  if (cursor < wEnd) {
    free.push({
      start: formatMinutesToTime(cursor),
      end: formatMinutesToTime(wEnd),
    });
  }

  return free;
}

export interface CommonFreeOptions {
  windowStart?: string;
  windowEnd?: string;
  days?: GroupDay[];
}

/**
 * Find common free slots across ALL members of a group for at least `minMinutes`.
 * Evaluates each day separately so slots never cross midnight between adjacent days.
 *
 * Defaults:
 *   - minMinutes: 45
 *   - windowStart: "08:00"
 *   - windowEnd: "18:00"
 *   - days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
 */
export function commonFree(
  members: Member[],
  minMinutes: number = DEFAULT_MIN_FREE_MINUTES,
  options: CommonFreeOptions = {}
): CommonFreeSlot[] {
  if (!Array.isArray(members) || members.length === 0) return [];

  const minDur = Number.isFinite(minMinutes) && minMinutes > 0 ? minMinutes : 0;
  const windowStart = options.windowStart ?? DEFAULT_WINDOW_START;
  const windowEnd = options.windowEnd ?? DEFAULT_WINDOW_END;
  const days = options.days && options.days.length > 0 ? options.days : DEFAULT_GROUP_DAYS;

  const result: CommonFreeSlot[] = [];

  for (const day of days) {
    // Union of all members' busy blocks on this day
    const dayBusyBlocks: BusyBlock[] = [];
    for (const member of members) {
      if (!Array.isArray(member.busy)) continue;
      for (const block of member.busy) {
        if (block.day === day) {
          dayBusyBlocks.push(block);
        }
      }
    }

    const dayFreeIntervals = freeBlocks(dayBusyBlocks, windowStart, windowEnd);
    for (const slot of dayFreeIntervals) {
      const startMin = parseTimeToMinutes(slot.start);
      const endMin = parseTimeToMinutes(slot.end);
      if (startMin === null || endMin === null) continue;
      const durationMinutes = endMin - startMin;
      if (durationMinutes >= minDur) {
        result.push({
          day,
          start: slot.start,
          end: slot.end,
          durationMinutes,
        });
      }
    }
  }

  return result;
}

/**
 * Strip class labels when sharing mode is busy-only (default privacy rule).
 * Only keeps labels if `includeLabels` is explicitly true.
 */
export function sanitizeBusyBlocks(
  busy: BusyBlock[],
  includeLabels = false
): BusyBlock[] {
  if (!Array.isArray(busy)) return [];

  return busy.map((block) => {
    const base: BusyBlock = {
      day: block.day,
      start: block.start,
      end: block.end,
    };
    if (includeLabels && typeof block.label === 'string' && block.label.trim().length > 0) {
      base.label = block.label.trim();
    }
    return base;
  });
}

/**
 * Prepare a Member object for sharing (busy-only hides all class labels by default).
 */
export function sanitizeMemberForSharing(
  member: Member,
  includeLabels = false
): Member {
  return {
    id: member.id,
    displayName: member.displayName,
    color: member.color,
    busy: sanitizeBusyBlocks(member.busy, includeLabels),
    updatedAt: member.updatedAt,
  };
}
