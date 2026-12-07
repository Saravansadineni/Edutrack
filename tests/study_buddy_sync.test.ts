import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGoal,
  getSharedGoals,
  getUserGoalLogs,
  toggleGoalCompletion,
} from '../src/services/goalService.ts';
import {
  createStudyBuddyInvite,
  acceptStudyBuddyInvite,
  unlinkStudyBuddyPair,
  getActivePair,
} from '../src/services/pairingService.ts';
import {
  formatFriendlyLastActive,
} from '../src/services/buddySyncService.ts';

// In-memory mock localStorage for node environment
const mockStorage: Record<string, string> = {};
const mockLocalStorage = {
  getItem: (key: string) => mockStorage[key] || null,
  setItem: (key: string, val: string) => {
    mockStorage[key] = String(val);
  },
  removeItem: (key: string) => {
    delete mockStorage[key];
  },
  clear: () => {
    Object.keys(mockStorage).forEach((k) => delete mockStorage[k]);
  },
};

describe('Study Buddy Shared Goals & Live Sync (Step 5)', () => {
  beforeEach(() => {
    mockLocalStorage.clear();
    // @ts-ignore
    globalThis.localStorage = mockLocalStorage;
  });

  test('1. User creates a shared goal with pair_id attached', async () => {
    // Setup active pair between user_a and user_b
    localStorage.setItem('klas_mock_user_id', 'user_alice');
    localStorage.setItem('klas_mock_user_name', 'Alice');

    const invite = await createStudyBuddyInvite();

    // User B joins
    localStorage.setItem('klas_mock_user_id', 'user_bob');
    localStorage.setItem('klas_mock_user_name', 'Bob');

    await acceptStudyBuddyInvite(invite.invite_code);
    const activePair = await getActivePair();
    assert.ok(activePair);
    assert.strictEqual(activePair.status, 'active');

    // Alice creates a shared goal
    localStorage.setItem('klas_mock_user_id', 'user_alice');
    const sharedGoal = await createGoal({
      title: 'Complete 30 mins DSP paper',
      subject_id: 'EC301',
      frequency: 'daily',
      target_minutes: 30,
      pair_id: activePair.id,
    });

    assert.strictEqual(sharedGoal.pair_id, activePair.id);
    assert.strictEqual(sharedGoal.owner_id, 'user_alice');

    // Both users query shared goals for this pair
    const sharedGoals = await getSharedGoals(activePair.id);
    assert.strictEqual(sharedGoals.length, 1);
    assert.strictEqual(sharedGoals[0].title, 'Complete 30 mins DSP paper');
  });

  test('2. Non-shared personal goals NEVER appear in the shared goals list', async () => {
    const pairId = 'pair_test_123';

    // Alice creates a private personal goal
    localStorage.setItem('klas_mock_user_id', 'user_alice');
    await createGoal({
      title: 'Private study session',
      frequency: 'daily',
      target_minutes: 45,
    });

    // Alice creates a shared goal
    await createGoal({
      title: 'Group project review',
      frequency: 'daily',
      target_minutes: 60,
      pair_id: pairId,
    });

    const sharedGoals = await getSharedGoals(pairId);
    assert.strictEqual(sharedGoals.length, 1);
    assert.strictEqual(sharedGoals[0].title, 'Group project review');
    assert.strictEqual(sharedGoals.some((g) => g.title === 'Private study session'), false);
  });

  test('3. Independent completion logging: checking goal on user A does not check it off for user B', async () => {
    const pairId = 'pair_test_sync';

    // Create shared goal
    localStorage.setItem('klas_mock_user_id', 'user_alice');
    const sharedGoal = await createGoal({
      title: 'Read chapter 4',
      pair_id: pairId,
    });

    const testDate = '2026-10-04';

    // Alice checks off her goal
    await toggleGoalCompletion(sharedGoal.id, testDate, 0, 'user_alice');

    // Alice logs show completed
    const aliceLogs = await getUserGoalLogs('user_alice');
    const aliceLog = aliceLogs.find((l) => l.goal_id === sharedGoal.id && l.date === testDate);
    assert.ok(aliceLog);
    assert.strictEqual(aliceLog.done, true);

    // Bob logs show NOT completed
    const bobLogs = await getUserGoalLogs('user_bob');
    const bobLog = bobLogs.find((l) => l.goal_id === sharedGoal.id && l.date === testDate);
    assert.strictEqual(bobLog, undefined); // Bob has not marked it done yet
  });

  test('4. Friendly last-active format works accurately across ranges', () => {
    const now = Date.now();

    assert.strictEqual(formatFriendlyLastActive(null), 'Active recently');
    assert.strictEqual(formatFriendlyLastActive(now - 10 * 1000), 'Active just now');
    assert.strictEqual(formatFriendlyLastActive(now - 4 * 60 * 1000), 'Active 4m ago');
    assert.strictEqual(formatFriendlyLastActive(now - 45 * 60 * 1000), 'Active 45m ago');
    assert.strictEqual(formatFriendlyLastActive(now - 2 * 3600 * 1000), 'Active 2h ago');
    assert.strictEqual(formatFriendlyLastActive(now - 26 * 3600 * 1000), 'Active yesterday');
  });

  test('5. Ending pair unlinks users and wipes active pair state', async () => {
    localStorage.setItem('klas_mock_user_id', 'user_alice');
    localStorage.setItem('klas_mock_user_name', 'Alice');

    const invite = await createStudyBuddyInvite();

    localStorage.setItem('klas_mock_user_id', 'user_bob');
    localStorage.setItem('klas_mock_user_name', 'Bob');

    await acceptStudyBuddyInvite(invite.invite_code);

    let activePair = await getActivePair();
    assert.strictEqual(activePair?.status, 'active');

    // User unlinks
    await unlinkStudyBuddyPair(activePair!.id);

    activePair = await getActivePair();
    assert.strictEqual(activePair, null);
  });
});
