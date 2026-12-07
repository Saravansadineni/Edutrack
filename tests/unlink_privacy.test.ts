import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  unlinkStudyBuddyPair,
  getActivePair,
  createStudyBuddyInvite,
  acceptStudyBuddyInvite,
  setCurrentUser,
  getBuddyPrivacySettings,
  saveBuddyPrivacySettings,
  blockBuddy,
  unblockBuddy,
  isUserBlocked,
  DEFAULT_BUDDY_PRIVACY_SETTINGS,
} from '../src/services/pairingService.ts';
import {
  getSharedGoals,
  getUserGoalLogs,
  toggleGoalCompletion,
  convertSharedGoalsToPersonal,
} from '../src/services/goalService.ts';
import type { Goal, GoalLog } from '../src/types/index.ts';

// In-memory mock localStorage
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

describe('Study Buddy Unlinking, Privacy & Report/Block (Step 8)', () => {
  beforeEach(() => {
    mockLocalStorage.clear();
    // @ts-ignore
    globalThis.localStorage = mockLocalStorage;
  });

  test('1. Unlink ends pair immediately and neither side can read other data', async () => {
    // Setup Pair between Alice and Bob
    setCurrentUser('user_alice', 'Alice');
    const { invite_code } = await createStudyBuddyInvite();

    setCurrentUser('user_bob', 'Bob');
    const acceptRes = await acceptStudyBuddyInvite(invite_code);
    const pairId = acceptRes.pair_id;

    // Create shared goal for Alice
    const aliceGoal: Goal = {
      id: 'goal_alice_shared',
      owner_id: 'user_alice',
      pair_id: pairId,
      title: 'Practice Calculus',
      frequency: 'daily',
      created_at: new Date().toISOString(),
      archived: false,
    };
    // Create shared goal for Bob
    const bobGoal: Goal = {
      id: 'goal_bob_shared',
      owner_id: 'user_bob',
      pair_id: pairId,
      title: 'Chemistry Lab Review',
      frequency: 'daily',
      created_at: new Date().toISOString(),
      archived: false,
    };

    const goalsStore = [aliceGoal, bobGoal];
    localStorage.setItem('klas_goals', JSON.stringify(goalsStore));

    // Alice and Bob log completion
    setCurrentUser('user_alice', 'Alice');
    await toggleGoalCompletion('goal_alice_shared', '2026-10-04', 45, 'user_alice');

    setCurrentUser('user_bob', 'Bob');
    await toggleGoalCompletion('goal_bob_shared', '2026-10-04', 30, 'user_bob');

    // Before unlink: shared goals are visible to the pair
    const sharedBefore = await getSharedGoals(pairId);
    assert.strictEqual(sharedBefore.length, 2);

    // Alice unlinks the pair unilaterally
    setCurrentUser('user_alice', 'Alice');
    await unlinkStudyBuddyPair(pairId);

    // After unlink: pair status is ended and activePair is null
    const activeAlice = await getActivePair();
    assert.strictEqual(activeAlice, null);

    setCurrentUser('user_bob', 'Bob');
    const activeBob = await getActivePair();
    assert.strictEqual(activeBob, null);

    // Shared goals for this pair are now 0 (no lingering shared associations)
    const sharedAfter = await getSharedGoals(pairId);
    assert.strictEqual(sharedAfter.length, 0);
  });

  test('2. On unlink, shared goals convert to personal goals (pair_id becomes null) without losing history', async () => {
    const pairId = 'pair_test_convert';

    // Store a shared goal created by Alice
    const goal: Goal = {
      id: 'goal_convert_1',
      owner_id: 'user_alice',
      pair_id: pairId,
      title: 'Physics Mechanics Revision',
      frequency: 'daily',
      target_minutes: 60,
      created_at: new Date().toISOString(),
      archived: false,
    };
    localStorage.setItem('klas_goals', JSON.stringify([goal]));

    // Log completion
    const log: GoalLog = {
      id: 'log_convert_1',
      goal_id: 'goal_convert_1',
      user_id: 'user_alice',
      date: '2026-10-04',
      done: true,
      minutes: 60,
      created_at: new Date().toISOString(),
    };
    localStorage.setItem('klas_goal_logs', JSON.stringify([log]));

    // Convert shared goals for pairId to personal goals
    await convertSharedGoalsToPersonal(pairId);

    // Verify goal kept in store, but pair_id is stripped
    const rawGoals = JSON.parse(localStorage.getItem('klas_goals') || '[]');
    const updatedGoal = rawGoals.find((g: Goal) => g.id === 'goal_convert_1');
    assert.strictEqual(updatedGoal.pair_id, null);
    assert.strictEqual(updatedGoal.owner_id, 'user_alice');
    assert.strictEqual(updatedGoal.title, 'Physics Mechanics Revision');

    // Verify personal completion logs remain intact
    const aliceLogs = await getUserGoalLogs('user_alice');
    assert.strictEqual(aliceLogs.length, 1);
    assert.strictEqual(aliceLogs[0].goal_id, 'goal_convert_1');
    assert.strictEqual(aliceLogs[0].done, true);
  });

  test('3. Neutral notification sent to buddy upon unilateral unlink', async () => {
    setCurrentUser('user_alice', 'Alice');
    const { invite_code } = await createStudyBuddyInvite();

    setCurrentUser('user_bob', 'Bob');
    const acceptRes = await acceptStudyBuddyInvite(invite_code);
    const pairId = acceptRes.pair_id;

    // Bob unlinks
    await unlinkStudyBuddyPair(pairId);

    // Inspect sent notifications in storage
    const rawNotifications = JSON.parse(localStorage.getItem('klas_sent_buddy_notifs_log') || '[]');
    const neutralNotice = rawNotifications.find((n: any) => n.recipientId === 'user_alice');

    assert.ok(neutralNotice, 'Neutral notification was recorded for Alice');
    assert.strictEqual(neutralNotice.title, 'Study Buddy Update');
    assert.strictEqual(neutralNotice.body, 'Your study buddy link has ended.');
  });

  test('4. Either user can invite a new buddy immediately after unlinking', async () => {
    setCurrentUser('user_alice', 'Alice');
    const { invite_code } = await createStudyBuddyInvite();

    setCurrentUser('user_bob', 'Bob');
    const acceptRes = await acceptStudyBuddyInvite(invite_code);
    const pairId = acceptRes.pair_id;

    // Alice unlinks
    setCurrentUser('user_alice', 'Alice');
    await unlinkStudyBuddyPair(pairId);

    // Alice creates a NEW invite immediately
    const newInvite = await createStudyBuddyInvite();
    assert.ok(newInvite.invite_code);
    assert.strictEqual(newInvite.invite_code.length, 6);

    // A third user Charlie can accept Alice's new invite
    setCurrentUser('user_charlie', 'Charlie');
    const charlieAccept = await acceptStudyBuddyInvite(newInvite.invite_code);
    assert.ok(charlieAccept.pair_id);
    assert.strictEqual(charlieAccept.buddy_name, 'Alice');
  });

  test('5. Report/Block prevents re-pairing between the two users in either direction', async () => {
    setCurrentUser('user_alice', 'Alice');
    const { invite_code } = await createStudyBuddyInvite();

    setCurrentUser('user_bob', 'Bob');
    const acceptRes = await acceptStudyBuddyInvite(invite_code);
    const pairId = acceptRes.pair_id;

    // Bob unlinks and blocks Alice
    await unlinkStudyBuddyPair(pairId, { blockBuddy: true, reason: 'Spamming nudges' });

    assert.strictEqual(isUserBlocked('user_alice', 'user_bob'), true);
    assert.strictEqual(isUserBlocked('user_bob', 'user_alice'), true);

    // Bob creates a new invite code
    const bobInvite = await createStudyBuddyInvite();

    // Alice tries to enter Bob's code -> Blocked!
    setCurrentUser('user_alice', 'Alice');
    await assert.rejects(
      async () => {
        await acceptStudyBuddyInvite(bobInvite.invite_code);
      },
      (err: Error) => {
        assert.match(err.message, /Unable to pair with this user/);
        return true;
      }
    );

    // Alice unblocks Bob or Bob unblocks Alice
    setCurrentUser('user_bob', 'Bob');
    unblockBuddy('user_alice');
    assert.strictEqual(isUserBlocked('user_alice', 'user_bob'), false);
  });

  test('6. Privacy settings defaults: Goal completion on, study minutes off', () => {
    const defaultSettings = getBuddyPrivacySettings();
    assert.strictEqual(defaultSettings.shareGoalCompletionAndStreak, true);
    assert.strictEqual(defaultSettings.shareStudyMinutes, false);

    // Update settings
    saveBuddyPrivacySettings({
      shareGoalCompletionAndStreak: false,
      shareStudyMinutes: true,
    });

    const updated = getBuddyPrivacySettings();
    assert.strictEqual(updated.shareGoalCompletionAndStreak, false);
    assert.strictEqual(updated.shareStudyMinutes, true);
  });
});
