import type { ClassItem } from '../types/index.ts';

/**
 * Parses "HH:mm" time string into total minutes from midnight (0..1439).
 */
export function timeStringToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const [h, m] = timeStr.trim().split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export interface CandidateClassSlot {
  id?: string;
  dayOfWeek: number;
  startTime: string; // "HH:mm"
  endTime: string;   // "HH:mm"
  title?: string;
}

/**
 * Checks if a candidate class overlaps with any existing class on the same day.
 * Overlap condition: (candStart < otherEnd AND candEnd > otherStart)
 * Back-to-back classes (candStart === otherEnd OR candEnd === otherStart) do NOT clash.
 * When editing, the class does not clash with itself (id matching is ignored).
 *
 * @returns The first clashing ClassItem found, or null if no collision exists.
 */
export function findClassCollision(
  candidate: CandidateClassSlot,
  existingClasses: ClassItem[]
): ClassItem | null {
  const candStart = timeStringToMinutes(candidate.startTime);
  const candEnd = timeStringToMinutes(candidate.endTime);

  // If start is at or after end, invalid slot (should also be guarded)
  if (candStart >= candEnd) return null;

  for (const other of existingClasses) {
    // 1. Must be on the exact same day of week
    if (candidate.dayOfWeek !== other.dayOfWeek) continue;

    // 2. Ignore self when editing
    if (candidate.id && other.id === candidate.id) continue;

    const otherStart = timeStringToMinutes(other.startTime);
    const otherEnd = timeStringToMinutes(other.endTime);

    // 3. Strict overlap check: start < other.end AND end > other.start
    // Note: If candStart === otherEnd or candEnd === otherStart, it is back-to-back and will NOT trigger.
    if (candStart < otherEnd && candEnd > otherStart) {
      return other;
    }
  }

  return null;
}

/**
 * Formats a friendly clash description.
 * e.g. "Clashes with Data Structures, 11:00-11:50"
 */
export function formatClashMessage(clashingClass: ClassItem): string {
  return `Clashes with ${clashingClass.title || clashingClass.code}, ${clashingClass.startTime}-${clashingClass.endTime}`;
}
