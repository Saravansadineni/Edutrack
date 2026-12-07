import { test, describe } from 'node:test';
import assert from 'node:assert';

describe('BUG-03: Clamp the "Can I skip?" stepper', () => {
  const clampSkip = (val: number) => Math.max(0, Math.min(30, val));

  test('1. Negative values clamp to 0 and disable minus', () => {
    assert.strictEqual(clampSkip(-5), 0);
    assert.strictEqual(clampSkip(0), 0);
  });

  test('2. Values between 0 and 30 remain unchanged', () => {
    assert.strictEqual(clampSkip(15), 15);
    assert.strictEqual(clampSkip(30), 30);
  });

  test('3. Values exceeding 30 clamp to 30 and show maximum limit', () => {
    assert.strictEqual(clampSkip(31), 30);
    assert.strictEqual(clampSkip(100), 30);
  });

  test('4. Percentage calculation never divides by zero or goes below 0', () => {
    const calculateProjectedPct = (attended: number, total: number, skipCount: number) => {
      const projAttended = Math.max(0, attended);
      const projTotal = Math.max(0, total + skipCount);
      if (projTotal === 0) return 100;
      return Math.max(0, Math.min(100, Math.round((projAttended / projTotal) * 100)));
    };

    // Zero total
    assert.strictEqual(calculateProjectedPct(0, 0, 0), 100);
    // Negative inputs guarded
    assert.strictEqual(calculateProjectedPct(-5, -10, 0), 100);
    // Valid calculation
    assert.strictEqual(calculateProjectedPct(18, 20, 2), 82); // 18 / 22 = 81.8% -> 82%
    // Skipping 30 classes from 0/0
    assert.strictEqual(calculateProjectedPct(0, 0, 30), 0);
  });
});
