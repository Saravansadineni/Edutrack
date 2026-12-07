import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { calculateSharedStreak } from '../src/services/streakService.ts';

describe('Shared Streak Calculation Pure Function (calculateSharedStreak)', () => {
  const today = '2026-10-04';

  test('1. Shared streak is 0 on day 1 with no prior history', () => {
    const logsA: Array<{ date: string; done: boolean }> = [];
    const logsB: Array<{ date: string; done: boolean }> = [];

    const result = calculateSharedStreak(logsA, logsB, today, 'UTC', 'UTC', 0, 'Alice', 'Bob');

    assert.strictEqual(result.current, 0);
    assert.strictEqual(result.longest, 0);
    assert.strictEqual(result.statusLine, 'Waiting for both');
    assert.strictEqual(result.atRisk, false);
    assert.strictEqual(result.isTodayDoneA, false);
    assert.strictEqual(result.isTodayDoneB, false);
    assert.strictEqual(result.freezesLeft, 1);
  });

  test('2. Streak grows ONLY if BOTH users complete goals today and yesterday', () => {
    // Both completed yesterday (2026-10-03) and today (2026-10-04)
    const logsA = [
      { date: '2026-10-03', done: true },
      { date: '2026-10-04', done: true },
    ];
    const logsB = [
      { date: '2026-10-03', done: true },
      { date: '2026-10-04', done: true },
    ];

    const result = calculateSharedStreak(logsA, logsB, today, 'UTC', 'UTC', 0, 'Alice', 'Bob');

    assert.strictEqual(result.current, 2);
    assert.strictEqual(result.longest, 2);
    assert.strictEqual(result.statusLine, 'Both done');
    assert.strictEqual(result.atRisk, false);
    assert.strictEqual(result.isTodayDoneA, true);
    assert.strictEqual(result.isTodayDoneB, true);
  });

  test('3. One-person-only day leaves streak at-risk and does NOT increase current count until second user completes', () => {
    // Both completed yesterday (2026-10-03).
    // Today (2026-10-04), Alice completed, but Bob has not yet completed.
    const logsA = [
      { date: '2026-10-03', done: true },
      { date: '2026-10-04', done: true },
    ];
    const logsB = [
      { date: '2026-10-03', done: true },
    ];

    const result = calculateSharedStreak(logsA, logsB, today, 'UTC', 'UTC', 0, 'Alice', 'Bob');

    // Current streak reflects completed days up to yesterday (1), not yet 2
    assert.strictEqual(result.current, 1);
    assert.strictEqual(result.atRisk, true);
    assert.strictEqual(result.statusLine, 'Waiting for Bob');
    assert.strictEqual(result.isTodayDoneA, true);
    assert.strictEqual(result.isTodayDoneB, false);

    // If Bob completes later today:
    const logsBCompleted = [
      { date: '2026-10-03', done: true },
      { date: '2026-10-04', done: true },
    ];
    const resultAfterBob = calculateSharedStreak(logsA, logsBCompleted, today, 'UTC', 'UTC', 0, 'Alice', 'Bob');

    assert.strictEqual(resultAfterBob.current, 2);
    assert.strictEqual(resultAfterBob.atRisk, false);
    assert.strictEqual(resultAfterBob.statusLine, 'Both done');
  });

  test('4. Status line says "You\'re up" when buddy finished today and user has not', () => {
    // Both completed yesterday.
    // Today Bob finished, Alice has not.
    const logsA = [{ date: '2026-10-03', done: true }];
    const logsB = [
      { date: '2026-10-03', done: true },
      { date: '2026-10-04', done: true },
    ];

    const result = calculateSharedStreak(logsA, logsB, today, 'UTC', 'UTC', 0, 'Alice', 'Bob');

    assert.strictEqual(result.current, 1);
    assert.strictEqual(result.atRisk, true);
    assert.strictEqual(result.statusLine, "You're up");
    assert.strictEqual(result.isTodayDoneA, false);
    assert.strictEqual(result.isTodayDoneB, true);
  });

  test('5. Missed day resets shared streak when no freeze is available', () => {
    // Both completed 2026-10-01 and 2026-10-02, but missed 2026-10-03
    const logsA = [
      { date: '2026-10-01', done: true },
      { date: '2026-10-02', done: true },
      { date: '2026-10-04', done: true },
    ];
    const logsB = [
      { date: '2026-10-01', done: true },
      { date: '2026-10-02', done: true },
      { date: '2026-10-04', done: true },
    ];

    // Freeze was already used this week (freezesUsed = 1)
    const result = calculateSharedStreak(logsA, logsB, today, 'UTC', 'UTC', 1, 'Alice', 'Bob');

    // 2026-10-03 missed breaks the streak, only today counts
    assert.strictEqual(result.current, 1);
    assert.strictEqual(result.longest, 2); // Preserves longest
    assert.strictEqual(result.freezesLeft, 0);
  });

  test('6. Shared freeze saves a missed day when freeze is available', () => {
    // Both completed 2026-10-01 and 2026-10-02, missed 2026-10-03, both done 2026-10-04
    const logsA = [
      { date: '2026-10-01', done: true },
      { date: '2026-10-02', done: true },
      { date: '2026-10-04', done: true },
    ];
    const logsB = [
      { date: '2026-10-01', done: true },
      { date: '2026-10-02', done: true },
      { date: '2026-10-04', done: true },
    ];

    // 1 freeze available (freezesUsed = 0)
    const result = calculateSharedStreak(logsA, logsB, today, 'UTC', 'UTC', 0, 'Alice', 'Bob');

    // Freeze absorbs 2026-10-03, bridging 2 days from before + 1 today = 3
    assert.strictEqual(result.current, 3);
    assert.strictEqual(result.freezeUsedOn, '2026-10-03');
    assert.strictEqual(result.freezesLeft, 0);
  });

  test('7. Time zone difference: User A in Asia/Tokyo (+09:00) and User B in America/New_York (-04:00)', () => {
    // Suppose a shared goal is completed at UTC timestamp 2026-10-03T16:00:00Z:
    // In Tokyo (UTC+9): this is 2026-10-04 at 01:00 AM (Tokyo today!)
    // In New York (UTC-4): this is 2026-10-03 at 12:00 PM (New York yesterday!)
    const tzA = 'Asia/Tokyo';
    const tzB = 'America/New_York';

    // Alice logs with created_at timestamp in Tokyo day 2026-10-04
    const logsA = [
      { date: '2026-10-03', done: true }, // yesterday in Tokyo
      { created_at: '2026-10-03T16:00:00Z', done: true }, // 2026-10-04 in Tokyo
    ];

    // Bob logs for his respective local calendar dates in New York
    const logsB = [
      { date: '2026-10-03', done: true }, // yesterday in New York
      { date: '2026-10-04', done: true }, // today in New York
    ];

    const result = calculateSharedStreak(
      logsA,
      logsB,
      '2026-10-04',
      tzA,
      tzB,
      0,
      'Alice',
      'Bob'
    );

    assert.strictEqual(result.isTodayDoneA, true);
    assert.strictEqual(result.isTodayDoneB, true);
    assert.strictEqual(result.statusLine, 'Both done');
    assert.strictEqual(result.current, 2);
  });

  test('8. Non-shared goals do NOT contribute to shared streak when sharedGoalIds is passed', () => {
    const sharedGoals = new Set(['goal_shared_1']);

    // Alice and Bob both completed goals on 2026-10-04, but Bob only completed a private goal
    const logsA = [{ date: '2026-10-04', done: true, goal_id: 'goal_shared_1' }];
    const logsB = [{ date: '2026-10-04', done: true, goal_id: 'goal_private_9' }];

    const result = calculateSharedStreak(
      logsA,
      logsB,
      today,
      'UTC',
      'UTC',
      0,
      'Alice',
      'Bob',
      sharedGoals
    );

    assert.strictEqual(result.isTodayDoneA, true);
    assert.strictEqual(result.isTodayDoneB, false); // Private goal ignored
    assert.strictEqual(result.statusLine, 'Waiting for Bob');
    assert.strictEqual(result.atRisk, true);
    assert.strictEqual(result.current, 0);
  });
});
