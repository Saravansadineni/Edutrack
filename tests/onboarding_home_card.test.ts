import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  createStudyBuddyInvite,
  acceptStudyBuddyInvite,
  getActivePair,
  setCurrentUser,
} from '../src/services/pairingService.ts';
import {
  createGoal,
  getGoals,
} from '../src/services/goalService.ts';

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

describe('Study Buddy 3-Step Onboarding & Home Card (Step 9)', () => {
  beforeEach(() => {
    mockLocalStorage.clear();
    // @ts-ignore
    globalThis.localStorage = mockLocalStorage;
    setCurrentUser('user_alice', 'Alice');
  });

  test('1. First-time onboarding flag check and completion persistence', () => {
    // Before completing onboarding
    const isCompletedBefore = localStorage.getItem('klas_study_buddy_onboarding_completed') === 'true';
    assert.strictEqual(isCompletedBefore, false, 'Onboarding should be pending on first open');

    // User skips or finishes
    localStorage.setItem('klas_study_buddy_onboarding_completed', 'true');
    const isCompletedAfter = localStorage.getItem('klas_study_buddy_onboarding_completed') === 'true';
    assert.strictEqual(isCompletedAfter, true, 'Onboarding completion flag must persist');
  });

  test('2. Step 1 of onboarding creates initial goal in storage', async () => {
    const newGoal = await createGoal({
      title: 'Study 2 hours daily',
      frequency: 'daily',
      target_minutes: 120,
      reminder_time: '19:00',
    });

    assert.ok(newGoal.id);
    assert.strictEqual(newGoal.title, 'Study 2 hours daily');
    assert.strictEqual(newGoal.target_minutes, 120);

    const goals = await getGoals();
    assert.strictEqual(goals.length, 1);
    assert.strictEqual(goals[0].id, newGoal.id);
  });

  test('3. Step 2 of onboarding allows generating invite code or accepting a code', async () => {
    // Alice generates code in Step 2
    const invite = await createStudyBuddyInvite();
    assert.strictEqual(invite.invite_code.length, 6);

    // Bob enters code in Step 2
    setCurrentUser('user_bob', 'Bob');
    const joined = await acceptStudyBuddyInvite(invite.invite_code);
    assert.strictEqual(joined.buddy_name, 'Alice');

    const active = await getActivePair();
    assert.ok(active);
    assert.strictEqual(active.status, 'active');
  });

  test('4. Home card state reflection: Unpaired vs Paired', async () => {
    // Initially unpaired
    const pairBefore = await getActivePair();
    assert.strictEqual(pairBefore, null, 'No pair initially');

    // Create and join pair
    const invite = await createStudyBuddyInvite();
    setCurrentUser('user_bob', 'Bob');
    await acceptStudyBuddyInvite(invite.invite_code);

    // Now active pair exists
    const pairAfter = await getActivePair();
    assert.ok(pairAfter);
    assert.strictEqual(pairAfter.status, 'active');
    assert.strictEqual(pairAfter.user_a_name, 'Alice');
    assert.strictEqual(pairAfter.user_b_name, 'Bob');
  });
});
