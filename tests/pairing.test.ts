import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// In-memory simulator for the backend pairing engine
interface PairRecord {
  id: string;
  user_a: string;
  user_b: string | null;
  user_a_name: string;
  user_b_name: string | null;
  invite_code: string;
  status: 'pending' | 'active' | 'ended';
  code_expires_at: number; // ms timestamp
}

interface AttemptRecord {
  user_id: string;
  code: string;
  timestamp: number;
}

class PairingEngine {
  pairs: PairRecord[] = [];
  attempts: AttemptRecord[] = [];

  createInvite(userId: string, userName: string, code: string, expiresInHours = 48): PairRecord {
    // Check if user already has active/pending pair
    const hasPair = this.pairs.some(
      (p) => (p.user_a === userId || p.user_b === userId) && (p.status === 'pending' || p.status === 'active')
    );
    if (hasPair) {
      throw new Error('You already have a buddy');
    }

    const record: PairRecord = {
      id: 'pair_' + Math.random().toString(36).slice(2),
      user_a: userId,
      user_b: null,
      user_a_name: userName,
      user_b_name: null,
      invite_code: code.toUpperCase(),
      status: 'pending',
      code_expires_at: Date.now() + expiresInHours * 60 * 60 * 1000,
    };
    this.pairs.push(record);
    return record;
  }

  acceptInvite(userId: string, userName: string, inputCode: string): { success: boolean; buddy_name: string } {
    const cleanCode = inputCode.trim().toUpperCase();

    // 1. Rate limiting check (max 5 failed attempts in past 1 hour)
    const oneHourAgo = Date.now() - 3600 * 1000;
    const userFails = this.attempts.filter(
      (a) => a.user_id === userId && a.timestamp > oneHourAgo
    ).length;

    if (userFails >= 5) {
      throw new Error('Too many attempts. Please try again in an hour.');
    }

    // Find pair
    const pair = this.pairs.find((p) => p.invite_code === cleanCode);

    // 2. Code not found
    if (!pair) {
      this.attempts.push({ user_id: userId, code: cleanCode, timestamp: Date.now() });
      throw new Error('Code not found');
    }

    // 3. Own code check
    if (pair.user_a === userId) {
      this.attempts.push({ user_id: userId, code: cleanCode, timestamp: Date.now() });
      throw new Error("You can't use your own code");
    }

    // 4. Already paired check (with a different pair)
    const hasPair = this.pairs.some(
      (p) => p.id !== pair.id && (p.user_a === userId || p.user_b === userId) && (p.status === 'pending' || p.status === 'active')
    );
    if (hasPair) {
      throw new Error('You already have a buddy');
    }

    // 5. Code expired check
    if (pair.code_expires_at <= Date.now()) {
      this.attempts.push({ user_id: userId, code: cleanCode, timestamp: Date.now() });
      throw new Error('Code expired');
    }

    // 6. Reused / inactive code check
    if (pair.status !== 'pending') {
      this.attempts.push({ user_id: userId, code: cleanCode, timestamp: Date.now() });
      throw new Error('Code already used');
    }

    // Atomic pairing
    pair.user_b = userId;
    pair.user_b_name = userName;
    pair.status = 'active';

    return {
      success: true,
      buddy_name: pair.user_a_name,
    };
  }
}

describe('Study Buddy Pairing Backend Validation Tests', () => {
  let engine: PairingEngine;

  beforeEach(() => {
    engine = new PairingEngine();
  });

  // 1. Valid code pairing
  test('1. Valid code allows User B to pair with User A and returns buddy name', () => {
    const pair = engine.createInvite('user_A', 'Alice', '7K9M2X');
    assert.equal(pair.status, 'pending');

    const result = engine.acceptInvite('user_B', 'Bob', '7K9M2X');
    assert.equal(result.success, true);
    assert.equal(result.buddy_name, 'Alice');

    // Verify state
    assert.equal(pair.status, 'active');
    assert.equal(pair.user_b, 'user_B');
    assert.equal(pair.user_b_name, 'Bob');
  });

  // 2. Expired code
  test('2. Expired code is rejected with "Code expired"', () => {
    // Create an invite with -1 hours (already expired)
    engine.createInvite('user_A', 'Alice', 'EXPR01', -1);

    assert.throws(
      () => engine.acceptInvite('user_B', 'Bob', 'EXPR01'),
      /Code expired/
    );
  });

  // 3. Own code
  test('3. User A entering their own code is rejected with "You can\'t use your own code"', () => {
    engine.createInvite('user_A', 'Alice', 'MYCODE');

    assert.throws(
      () => engine.acceptInvite('user_A', 'Alice', 'MYCODE'),
      /You can't use your own code/
    );
  });

  // 4. Reused code
  test('4. Code already paired cannot be reused by another user', () => {
    engine.createInvite('user_A', 'Alice', 'SHARED');

    // User B successfully pairs
    engine.acceptInvite('user_B', 'Bob', 'SHARED');

    // User C tries to reuse the same code
    assert.throws(
      () => engine.acceptInvite('user_C', 'Charlie', 'SHARED'),
      /Code already used/
    );
  });

  // 5. Already paired check
  test('5. User who already has an active buddy cannot accept another code', () => {
    // User A pairs with User B
    engine.createInvite('user_A', 'Alice', 'CODE11');
    engine.acceptInvite('user_B', 'Bob', 'CODE11');

    // User C creates another invite
    engine.createInvite('user_C', 'Charlie', 'CODE22');

    // User B (already paired) attempts to join User C
    assert.throws(
      () => engine.acceptInvite('user_B', 'Bob', 'CODE22'),
      /You already have a buddy/
    );
  });

  // 6. Rate limiting: too many attempts
  test('6. User is rate limited after 5 failed attempts in an hour', () => {
    const userX = 'attacker_or_typo_user';

    // 5 consecutive wrong code submissions
    for (let i = 1; i <= 5; i++) {
      assert.throws(
        () => engine.acceptInvite(userX, 'User X', `WRONG${i}`),
        /Code not found/
      );
    }

    // 6th attempt should be blocked by rate limit
    assert.throws(
      () => engine.acceptInvite(userX, 'User X', 'WRONG6'),
      /Too many attempts\. Please try again in an hour\./
    );
  });
});
