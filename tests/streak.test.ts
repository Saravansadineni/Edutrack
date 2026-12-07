import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { calculateStreak, formatDateInTimezone, addDays } from '../src/services/streakService.ts';

describe('Streak Calculation Pure Function (calculateStreak)', () => {
  // ---------------------------------------------------------------------------
  // 1. FIRST DAY WITH NO HISTORY
  // ---------------------------------------------------------------------------
  test('1. First day with no history returns 0 current and 0 longest streak', () => {
    const today = '2026-10-04';
    const logs: Array<{ date: string; done?: boolean }> = [];

    const result = calculateStreak(logs, today, 'UTC', 0);

    assert.equal(result.current, 0, 'Current streak should be 0');
    assert.equal(result.longest, 0, 'Longest streak should be 0');
    assert.equal(result.freezeUsedOn, null, 'No freeze should be used');
    assert.equal(result.freezesLeft, 1, '1 freeze should be available');
    assert.equal(result.isTodayDone, false, 'Today should not be marked done');
    assert.equal(result.last7Days.length, 7, 'Last 7 days should have 7 entries');
  });

  // ---------------------------------------------------------------------------
  // 2. NORMAL STREAK
  // ---------------------------------------------------------------------------
  test('2. Normal streak of 3 consecutive completed days up to today', () => {
    const today = '2026-10-04';
    const logs = [
      { date: '2026-10-02', done: true },
      { date: '2026-10-03', done: true },
      { date: '2026-10-04', done: true },
    ];

    const result = calculateStreak(logs, today, 'UTC', 0);

    assert.equal(result.current, 3, 'Current streak should be 3');
    assert.equal(result.longest, 3, 'Longest streak should be 3');
    assert.equal(result.isTodayDone, true, 'Today is completed');
    assert.equal(result.freezeUsedOn, null, 'No freeze should be used');
  });

  // ---------------------------------------------------------------------------
  // 3. STREAK THAT CONTINUES ACROSS MIDNIGHT
  // ---------------------------------------------------------------------------
  test('3. Streak continues across midnight: yesterday was done, today is not yet done', () => {
    const today = '2026-10-04';
    // User completed 3 consecutive days up through yesterday (Oct 1, 2, 3)
    // Today is Oct 4, and user has not completed goals yet today.
    const logs = [
      { date: '2026-10-01', done: true },
      { date: '2026-10-02', done: true },
      { date: '2026-10-03', done: true },
    ];

    const result = calculateStreak(logs, today, 'UTC', 0);

    // Rule: "If today is not yet completed, do not break the streak until the day ends."
    assert.equal(result.current, 3, 'Streak from yesterday (3) must be preserved');
    assert.equal(result.longest, 3, 'Longest streak should be 3');
    assert.equal(result.isTodayDone, false, 'Today is not yet done');
    assert.equal(result.freezeUsedOn, null, 'No freeze needed since today is in progress');
  });

  // ---------------------------------------------------------------------------
  // 4. MISSED DAY RESETS THE STREAK (WHEN NO FREEZE IS AVAILABLE)
  // ---------------------------------------------------------------------------
  test('4. Missed day breaks the streak when no freeze is available (freezesUsed = 1)', () => {
    const today = '2026-10-04';
    // Completed Oct 1, Oct 2. Missed Oct 3. Today (Oct 4) not yet done.
    // Freeze was already used (freezesUsed = 1).
    const logs = [
      { date: '2026-10-01', done: true },
      { date: '2026-10-02', done: true },
    ];

    const result = calculateStreak(logs, today, 'UTC', 1);

    assert.equal(result.current, 0, 'Missed day without freeze must reset current streak to 0');
    assert.equal(result.longest, 2, 'Historical longest streak should still reflect 2 days');
    assert.equal(result.freezesLeft, 0, '0 freezes left');
    assert.equal(result.freezeUsedOn, null, 'Cannot use freeze because freezesUsed is 1');
  });

  // ---------------------------------------------------------------------------
  // 5. STREAK FREEZE PROTECTS A MISSED DAY
  // ---------------------------------------------------------------------------
  test('5. Single streak freeze protects a missed day and preserves streak', () => {
    const today = '2026-10-04';
    // Completed Oct 1 and Oct 2. Missed Oct 3. Today (Oct 4) completed.
    // Freeze is available (freezesUsed = 0).
    const logs = [
      { date: '2026-10-01', done: true },
      { date: '2026-10-02', done: true },
      // Oct 3 missed!
      { date: '2026-10-04', done: true },
    ];

    const result = calculateStreak(logs, today, 'UTC', 0);

    assert.equal(result.freezeUsedOn, '2026-10-03', 'Oct 3 should be marked as frozen');
    assert.equal(result.freezesLeft, 0, 'Freeze count should drop to 0');
    // Streak: Oct 4 (done) + Oct 3 (frozen) + Oct 2 (done) + Oct 1 (done)
    assert.ok(result.current >= 3, `Current streak (${result.current}) should continue across freeze`);
    
    // Check day statuses
    const frozenDay = result.last7Days.find((d) => d.date === '2026-10-03');
    assert.equal(frozenDay?.status, 'frozen', 'Status on Oct 3 should be "frozen"');
  });

  // ---------------------------------------------------------------------------
  // 6. TIME ZONE DIFFERENCES
  // ---------------------------------------------------------------------------
  test('6. User time zone assigns log to the correct calendar day', () => {
    // 2026-10-04T01:30:00Z:
    // In New York (EDT, UTC-4), this is 2026-10-03 21:30 (Oct 3).
    // In Tokyo (JST, UTC+9), this is 2026-10-04 10:30 (Oct 4).
    const isoTimestamp = '2026-10-04T01:30:00.000Z';

    const nyDate = formatDateInTimezone(isoTimestamp, 'America/New_York');
    const tokyoDate = formatDateInTimezone(isoTimestamp, 'Asia/Tokyo');
    const kolkataDate = formatDateInTimezone(isoTimestamp, 'Asia/Kolkata');

    assert.equal(nyDate, '2026-10-03', 'Timestamp should belong to Oct 3 in New York');
    assert.equal(tokyoDate, '2026-10-04', 'Timestamp should belong to Oct 4 in Tokyo');
    assert.equal(kolkataDate, '2026-10-04', 'Timestamp should belong to Oct 4 in Kolkata');

    // Run calculateStreak in New York where today is 2026-10-03
    const logs = [{ date: '', created_at: isoTimestamp, done: true }];
    const nyResult = calculateStreak(logs, '2026-10-03', 'America/New_York', 0);
    assert.equal(nyResult.isTodayDone, true, 'In New York, Oct 3 is completed');
    assert.equal(nyResult.current, 1, 'In New York, streak is 1');
  });
});
