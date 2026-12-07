import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  findClassCollision,
  formatClashMessage,
  timeStringToMinutes,
} from '../src/services/collisionService.ts';
import type { ClassItem } from '../src/types/index.ts';

describe('BUG-02: Collision Detection for Overlapping Classes', () => {
  const existingClasses: ClassItem[] = [
    {
      id: 'c-ds',
      dayOfWeek: 1, // Monday
      title: 'Data Structures',
      code: 'CS201',
      startTime: '11:00',
      endTime: '11:50',
      room: 'LH-1',
      classType: 'theory',
    },
    {
      id: 'c-dld',
      dayOfWeek: 1, // Monday
      title: 'Digital Logic Design',
      code: 'ECE102',
      startTime: '14:00',
      endTime: '16:00',
      room: 'Lab-3',
      classType: 'lab',
    },
    {
      id: 'c-math',
      dayOfWeek: 2, // Tuesday
      title: 'Discrete Mathematics',
      code: 'MA201',
      startTime: '11:00',
      endTime: '11:50',
      room: 'LH-2',
      classType: 'theory',
    },
  ];

  test('1. Exact overlap: identical day and time triggers collision', () => {
    const candidate = {
      dayOfWeek: 1,
      startTime: '11:00',
      endTime: '11:50',
    };
    const clash = findClassCollision(candidate, existingClasses);
    assert.ok(clash, 'Exact overlap must trigger collision');
    assert.strictEqual(clash?.id, 'c-ds');
    assert.strictEqual(
      formatClashMessage(clash!),
      'Clashes with Data Structures, 11:00-11:50'
    );
  });

  test('2. Partial overlap: candidate starts before and ends during existing class', () => {
    const candidate = {
      dayOfWeek: 1,
      startTime: '10:30',
      endTime: '11:20', // overlaps 11:00 - 11:20
    };
    const clash = findClassCollision(candidate, existingClasses);
    assert.ok(clash, 'Partial overlap (early) must trigger collision');
    assert.strictEqual(clash?.id, 'c-ds');
  });

  test('3. Partial overlap: candidate starts during and ends after existing class', () => {
    const candidate = {
      dayOfWeek: 1,
      startTime: '11:30',
      endTime: '12:15', // overlaps 11:30 - 11:50
    };
    const clash = findClassCollision(candidate, existingClasses);
    assert.ok(clash, 'Partial overlap (late) must trigger collision');
    assert.strictEqual(clash?.id, 'c-ds');
  });

  test('4. One class inside another: candidate completely enclosed by existing class', () => {
    const candidate = {
      dayOfWeek: 1,
      startTime: '14:30',
      endTime: '15:30', // completely inside 14:00 - 16:00
    };
    const clash = findClassCollision(candidate, existingClasses);
    assert.ok(clash, 'Candidate enclosed inside existing class must trigger collision');
    assert.strictEqual(clash?.id, 'c-dld');
  });

  test('5. One class inside another: candidate completely engulfs existing class', () => {
    const candidate = {
      dayOfWeek: 1,
      startTime: '10:00',
      endTime: '12:30', // completely surrounds 11:00 - 11:50
    };
    const clash = findClassCollision(candidate, existingClasses);
    assert.ok(clash, 'Candidate engulfing existing class must trigger collision');
    assert.strictEqual(clash?.id, 'c-ds');
  });

  test('6. Back-to-back: one ends exactly when next starts (NO clash)', () => {
    // Ends exactly when Data Structures starts (11:00)
    const beforeSlot = {
      dayOfWeek: 1,
      startTime: '10:00',
      endTime: '11:00',
    };
    assert.strictEqual(
      findClassCollision(beforeSlot, existingClasses),
      null,
      'Back-to-back class ending at 11:00 must NOT clash with 11:00 class'
    );

    // Starts exactly when Data Structures ends (11:50)
    const afterSlot = {
      dayOfWeek: 1,
      startTime: '11:50',
      endTime: '12:40',
    };
    assert.strictEqual(
      findClassCollision(afterSlot, existingClasses),
      null,
      'Back-to-back class starting at 11:50 must NOT clash with 11:00-11:50 class'
    );
  });

  test('7. Different days: identical time range on different day does NOT clash', () => {
    const candidate = {
      dayOfWeek: 3, // Wednesday
      startTime: '11:00',
      endTime: '11:50',
    };
    assert.strictEqual(
      findClassCollision(candidate, existingClasses),
      null,
      'Class on Wednesday must not clash with Monday or Tuesday classes'
    );
  });

  test('8. Editing a class without clashing with itself', () => {
    // When editing 'c-ds', it should not clash with its own existing entry
    const candidate = {
      id: 'c-ds',
      dayOfWeek: 1,
      startTime: '11:00',
      endTime: '11:50',
    };
    assert.strictEqual(
      findClassCollision(candidate, existingClasses),
      null,
      'Editing class must ignore itself by ID and not produce false clash'
    );
  });
});
