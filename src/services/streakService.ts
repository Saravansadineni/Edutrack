export interface DayStatus {
  date: string; // YYYY-MM-DD
  dayLabel: string; // 'M', 'T', 'W', etc.
  dayNumber: number; // 1-31
  status: 'done' | 'missed' | 'frozen' | 'today';
}

export interface StreakResult {
  current: number;
  longest: number;
  freezeUsedOn: string | null;
  freezesLeft: number;
  isTodayDone: boolean;
  last7Days: DayStatus[];
}

/**
 * Helper to convert any Date or date string to YYYY-MM-DD in a specific IANA time zone.
 */
export function formatDateInTimezone(
  dateInput: Date | string | number,
  timezone: string = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
): string {
  const dateObj = typeof dateInput === 'string' || typeof dateInput === 'number'
    ? new Date(dateInput)
    : dateInput;

  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(dateObj); // returns 'YYYY-MM-DD'
  } catch (err) {
    // Fallback if invalid timezone supplied
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, '0');
    const day = String(dateObj.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}

/**
 * Add or subtract days to a YYYY-MM-DD string, returning a new YYYY-MM-DD string.
 */
export function addDays(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Pure function: calculateStreak
 * 
 * Rules:
 * 1. A day counts as "completed" when the user completes at least one goal that day (log.done === true).
 * 2. Current streak = consecutive completed days up to today. If today is not yet completed,
 *    do not break the streak until the day ends (check from yesterday backward).
 * 3. Longest streak is stored / calculated across history.
 * 4. Respects the user's specific time zone.
 * 5. Allows ONE streak freeze per week: a missed day that does not break the streak.
 * 
 * @param logs Array of goal logs
 * @param today Date or string representing today (defaults to current date)
 * @param timezone IANA time zone string (defaults to browser/system timezone)
 * @param freezesUsed Number of freezes already used in the current week (0 or 1)
 */
export function calculateStreak(
  logs: Array<{ date: string; done?: boolean; created_at?: string }>,
  today: Date | string = new Date(),
  timezone: string = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  freezesUsed: number = 0
): StreakResult {
  const todayStr = typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today)
    ? today
    : formatDateInTimezone(today, timezone);

  // Set of distinct dates that had at least one completed goal
  const completedDates = new Set<string>();

  (logs || []).forEach((log) => {
    if (log && log.done !== false) {
      if (log.date && /^\d{4}-\d{2}-\d{2}$/.test(log.date)) {
        completedDates.add(log.date);
      } else if (log.created_at) {
        completedDates.add(formatDateInTimezone(log.created_at, timezone));
      }
    }
  });

  // Check if today is completed
  const isTodayDone = completedDates.has(todayStr);

  let currentStreak = 0;
  let freezeUsedOn: string | null = null;
  let availableFreezes = Math.max(0, 1 - freezesUsed);

  // Stepping backward to compute current streak
  // If today is completed, start from today.
  // If today is not yet completed, do NOT break the streak until the day ends; start from yesterday.
  let checkDate = isTodayDone ? todayStr : addDays(todayStr, -1);
  let streakActive = true;

  // Track frozen dates specifically
  const frozenDates = new Set<string>();

  while (streakActive) {
    if (completedDates.has(checkDate)) {
      currentStreak++;
      checkDate = addDays(checkDate, -1);
    } else {
      // Missed day: check if a freeze can be applied to bridge from a prior completed day
      if (availableFreezes > 0 && !freezeUsedOn) {
        const priorDate = addDays(checkDate, -1);
        if (completedDates.has(priorDate)) {
          freezeUsedOn = checkDate;
          frozenDates.add(checkDate);
          availableFreezes--;
          // The missed day is absorbed by the freeze; step to previous day
          checkDate = addDays(checkDate, -1);
          continue;
        }
      }
      // Streak breaks
      streakActive = false;
    }
  }

  // ---------------------------------------------------------------------------
  // Calculate longest streak historically
  // ---------------------------------------------------------------------------
  let longestStreak = currentStreak;
  const sortedDates = Array.from(completedDates).sort();

  if (sortedDates.length > 0) {
    let tempStreak = 0;
    let prevDate: string | null = null;
    let tempFreezeAvailable = 1;

    for (let i = 0; i < sortedDates.length; i++) {
      const curr = sortedDates[i];
      if (!prevDate) {
        tempStreak = 1;
      } else {
        const expectedNext = addDays(prevDate, 1);
        if (curr === expectedNext) {
          tempStreak++;
        } else if (curr === addDays(prevDate, 2) && tempFreezeAvailable > 0) {
          // 1 day gap absorbed by freeze
          tempStreak += 2;
          tempFreezeAvailable--;
        } else {
          tempStreak = 1;
          tempFreezeAvailable = 1;
        }
      }
      prevDate = curr;
      if (tempStreak > longestStreak) {
        longestStreak = tempStreak;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Calculate Last 7 Days Status (from today - 6 days through today)
  // ---------------------------------------------------------------------------
  const dayNames = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const last7Days: DayStatus[] = [];

  for (let i = 6; i >= 0; i--) {
    const dStr = addDays(todayStr, -i);
    const [y, m, d] = dStr.split('-').map(Number);
    const dateObj = new Date(Date.UTC(y, m - 1, d));
    const dayLabel = dayNames[dateObj.getUTCDay()];
    const dayNumber = d;

    let status: 'done' | 'missed' | 'frozen' | 'today';

    if (dStr === todayStr) {
      status = isTodayDone ? 'done' : 'today';
    } else if (completedDates.has(dStr)) {
      status = 'done';
    } else if (frozenDates.has(dStr) || freezeUsedOn === dStr) {
      status = 'frozen';
    } else {
      status = 'missed';
    }

    last7Days.push({
      date: dStr,
      dayLabel,
      dayNumber,
      status,
    });
  }

  return {
    current: currentStreak,
    longest: Math.max(currentStreak, longestStreak),
    freezeUsedOn,
    freezesLeft: availableFreezes,
    isTodayDone,
    last7Days,
  };
}

/**
 * Storage helpers for local user streaks cache
 */
const STORAGE_KEY_STREAK = 'klas_streak_data';

export interface StoredStreak {
  current: number;
  longest: number;
  last_completed_date: string | null;
  freezes_used_this_week: number;
  last_freeze_week_year?: string;
  updated_at: string;
}

/**
 * Get or initialize stored streak metadata
 */
export function getStoredStreak(): StoredStreak {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_STREAK);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn('[streakService] Failed to read stored streak:', err);
  }
  return {
    current: 0,
    longest: 0,
    last_completed_date: null,
    freezes_used_this_week: 0,
    updated_at: new Date().toISOString(),
  };
}

/**
 * Save streak metadata to local storage
 */
export function saveStoredStreak(data: StoredStreak): void {
  try {
    localStorage.setItem(STORAGE_KEY_STREAK, JSON.stringify(data));
  } catch (err) {
    console.warn('[streakService] Failed to save streak data:', err);
  }
}

// ============================================================================
// SHARED STREAK CALCULATION & DATA STRUCTURES (STEP 6)
// ============================================================================

export interface SharedStreakResult {
  current: number;
  longest: number;
  freezeUsedOn: string | null;
  freezesLeft: number;
  statusLine: string; // 'Both done' | 'Waiting for [name]' | "You're up"
  atRisk: boolean;
  isTodayDoneA: boolean;
  isTodayDoneB: boolean;
  last7DaysA: DayStatus[];
  last7DaysB: DayStatus[];
}

export interface CalculateSharedStreakParams {
  logsA: Array<{ date: string; done?: boolean; created_at?: string; goal_id?: string; pair_id?: string }>;
  logsB: Array<{ date: string; done?: boolean; created_at?: string; goal_id?: string; pair_id?: string }>;
  today?: Date | string;
  tzA?: string;
  tzB?: string;
  freezesUsed?: number;
  nameA?: string;
  nameB?: string;
  sharedGoalIds?: string[] | Set<string>;
}

/**
 * Pure function: calculateSharedStreak
 * 
 * Rules:
 * 1. The shared streak grows for a day only if BOTH users complete at least
 *    one shared goal that day (each in their own time zone day).
 * 2. If only one completes, the streak is "at risk" until the day ends.
 * 3. Missing a day resets it, unless the pair uses a shared freeze (one per week for the pair).
 * 4. Status line informs: "Both done", "Waiting for [name]", or "You're up".
 */
export function calculateSharedStreak(
  logsA: Array<{ date: string; done?: boolean; created_at?: string; goal_id?: string; pair_id?: string }>,
  logsB: Array<{ date: string; done?: boolean; created_at?: string; goal_id?: string; pair_id?: string }>,
  today: Date | string = new Date(),
  tzA: string = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  tzB: string = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  freezesUsed: number = 0,
  nameA: string = 'You',
  nameB: string = 'Buddy',
  sharedGoalIds?: string[] | Set<string>
): SharedStreakResult {
  const sharedSet = sharedGoalIds
    ? (sharedGoalIds instanceof Set ? sharedGoalIds : new Set(sharedGoalIds))
    : null;

  // Filter logs for shared goals only if a set of sharedGoalIds is provided
  const filterShared = (log: { done?: boolean; goal_id?: string; pair_id?: string }) => {
    if (log.done === false) return false;
    if (sharedSet && log.goal_id && !sharedSet.has(log.goal_id)) return false;
    return true;
  };

  // Convert Date/string today to respective user timezone YYYY-MM-DD
  const todayStrA = typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today)
    ? today
    : formatDateInTimezone(today, tzA);

  const todayStrB = typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today)
    ? today
    : formatDateInTimezone(today, tzB);

  // Set of completed dates for User A (in tzA)
  const completedDatesA = new Set<string>();
  (logsA || []).filter(filterShared).forEach((log) => {
    if (log.date && /^\d{4}-\d{2}-\d{2}$/.test(log.date)) {
      completedDatesA.add(log.date);
    } else if (log.created_at) {
      completedDatesA.add(formatDateInTimezone(log.created_at, tzA));
    }
  });

  // Set of completed dates for User B (in tzB)
  const completedDatesB = new Set<string>();
  (logsB || []).filter(filterShared).forEach((log) => {
    if (log.date && /^\d{4}-\d{2}-\d{2}$/.test(log.date)) {
      completedDatesB.add(log.date);
    } else if (log.created_at) {
      completedDatesB.add(formatDateInTimezone(log.created_at, tzB));
    }
  });

  // Check today's status for both
  const isTodayDoneA = completedDatesA.has(todayStrA);
  const isTodayDoneB = completedDatesB.has(todayStrB);

  // Status line & at-risk calculation
  let statusLine = 'Both pending';
  let atRisk = false;

  if (isTodayDoneA && isTodayDoneB) {
    statusLine = 'Both done';
  } else if (isTodayDoneA && !isTodayDoneB) {
    statusLine = `Waiting for ${nameB}`;
    atRisk = true;
  } else if (!isTodayDoneA && isTodayDoneB) {
    statusLine = "You're up";
    atRisk = true;
  } else {
    statusLine = `Waiting for both`;
  }

  // To calculate streak: anchor on the timeline of todayStrA (or shared day counter)
  // Day `i` is completed in shared streak iff (day `i` completed by A in tzA) AND (day `i` completed by B in tzB)
  // Both done today?
  const bothDoneToday = isTodayDoneA && isTodayDoneB;

  let currentStreak = 0;
  let freezeUsedOn: string | null = null;
  let availableFreezes = Math.max(0, 1 - freezesUsed);

  // Check from today if both completed, or from yesterday backward
  let checkOffset = bothDoneToday ? 0 : 1;
  let streakActive = true;
  const frozenDates = new Set<string>();

  while (streakActive) {
    const dStrA = addDays(todayStrA, -checkOffset);
    const dStrB = addDays(todayStrB, -checkOffset);

    const doneA = completedDatesA.has(dStrA);
    const doneB = completedDatesB.has(dStrB);

    if (doneA && doneB) {
      currentStreak++;
      checkOffset++;
    } else {
      // Missing day: check if a shared freeze can be used
      if (availableFreezes > 0 && !freezeUsedOn) {
        // Look ahead one more day into history to see if streak existed prior
        const priorStrA = addDays(dStrA, -1);
        const priorStrB = addDays(dStrB, -1);
        if (completedDatesA.has(priorStrA) && completedDatesB.has(priorStrB)) {
          freezeUsedOn = dStrA;
          frozenDates.add(dStrA);
          availableFreezes--;
          checkOffset++;
          continue;
        }
      }
      streakActive = false;
    }
  }

  // Calculate historical longest streak
  let longestStreak = currentStreak;
  // Scan backwards across up to 365 days
  let scanStreak = 0;
  let scanFreezes = Math.max(0, 1 - freezesUsed);
  for (let i = 0; i < 365; i++) {
    const dStrA = addDays(todayStrA, -i);
    const dStrB = addDays(todayStrB, -i);
    if (completedDatesA.has(dStrA) && completedDatesB.has(dStrB)) {
      scanStreak++;
      if (scanStreak > longestStreak) longestStreak = scanStreak;
    } else {
      if (scanFreezes > 0) {
        scanFreezes--;
      } else {
        scanStreak = 0;
        scanFreezes = Math.max(0, 1 - freezesUsed);
      }
    }
  }

  // Generate 7-day dot grids for both users
  const dayNames = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const last7DaysA: DayStatus[] = [];
  const last7DaysB: DayStatus[] = [];

  for (let i = 6; i >= 0; i--) {
    const dStrA = addDays(todayStrA, -i);
    const [yA, mA, dA] = dStrA.split('-').map(Number);
    const dateObjA = new Date(Date.UTC(yA, mA - 1, dA));
    const dayLabelA = dayNames[dateObjA.getUTCDay()];

    let statusA: 'done' | 'missed' | 'frozen' | 'today';
    if (dStrA === todayStrA) {
      statusA = isTodayDoneA ? 'done' : 'today';
    } else if (completedDatesA.has(dStrA)) {
      statusA = 'done';
    } else if (frozenDates.has(dStrA)) {
      statusA = 'frozen';
    } else {
      statusA = 'missed';
    }

    last7DaysA.push({
      date: dStrA,
      dayLabel: dayLabelA,
      dayNumber: dA,
      status: statusA,
    });

    const dStrB = addDays(todayStrB, -i);
    const [yB, mB, dB] = dStrB.split('-').map(Number);
    const dateObjB = new Date(Date.UTC(yB, mB - 1, dB));
    const dayLabelB = dayNames[dateObjB.getUTCDay()];

    let statusB: 'done' | 'missed' | 'frozen' | 'today';
    if (dStrB === todayStrB) {
      statusB = isTodayDoneB ? 'done' : 'today';
    } else if (completedDatesB.has(dStrB)) {
      statusB = 'done';
    } else if (frozenDates.has(dStrA)) {
      statusB = 'frozen';
    } else {
      statusB = 'missed';
    }

    last7DaysB.push({
      date: dStrB,
      dayLabel: dayLabelB,
      dayNumber: dB,
      status: statusB,
    });
  }

  return {
    current: currentStreak,
    longest: Math.max(currentStreak, longestStreak),
    freezeUsedOn,
    freezesLeft: availableFreezes,
    statusLine,
    atRisk,
    isTodayDoneA,
    isTodayDoneB,
    last7DaysA,
    last7DaysB,
  };
}

