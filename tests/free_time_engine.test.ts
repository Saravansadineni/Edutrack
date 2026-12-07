import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeBusy,
  freeBlocks,
  commonFree,
  sanitizeBusyBlocks,
  sanitizeMemberForSharing,
  type Member,
  type Group,
} from '../src/services/freeTimeEngine.ts';

describe('Phase 1: Groups Free-Time Engine', () => {
  it('1. mergeBusy: merges overlapping and back-to-back blocks in chronological order', () => {
    const merged = mergeBusy([
      { start: '14:00', end: '15:00' }, // unsorted back-to-back with next
      { start: '09:00', end: '10:30' }, // overlaps with 10:00-11:00
      { start: '10:00', end: '11:00' },
      { start: '11:00', end: '12:00' }, // back-to-back with 10:00-11:00
      { start: '15:00', end: '16:30' },
    ]);

    assert.deepStrictEqual(merged, [
      { start: '09:00', end: '12:00' },
      { start: '14:00', end: '16:30' },
    ]);
  });

  it('2. freeBlocks: handles blocks outside and partially overlapping the window', () => {
    const slots = freeBlocks(
      [
        { start: '06:00', end: '07:30' }, // completely before 08:00 window
        { start: '07:30', end: '09:00' }, // overlaps start -> clips to 08:00-09:00
        { start: '12:00', end: '13:30' }, // inside window
        { start: '17:30', end: '19:30' }, // overlaps end -> clips to 17:30-18:00
        { start: '19:00', end: '21:00' }, // completely after 18:00 window
      ],
      '08:00',
      '18:00'
    );

    assert.deepStrictEqual(slots, [
      { start: '09:00', end: '12:00' },
      { start: '13:30', end: '17:30' },
    ]);
  });

  it('3. commonFree: supports a member with no classes without restricting the group', () => {
    const alice: Member = {
      id: 'm1',
      displayName: 'Alice',
      color: '#8EA6C4',
      updatedAt: '2026-12-06T10:00:00Z',
      busy: [
        { day: 'Mon', start: '09:00', end: '12:00' },
        { day: 'Mon', start: '13:00', end: '17:00' },
      ],
    };

    const bobNoClasses: Member = {
      id: 'm2',
      displayName: 'Bob',
      color: '#86A88D',
      updatedAt: '2026-12-06T10:00:00Z',
      busy: [], // Member has no classes all week
    };

    const monSlots = commonFree([alice, bobNoClasses], 45, { days: ['Mon'] });
    assert.deepStrictEqual(monSlots, [
      { day: 'Mon', start: '08:00', end: '09:00', durationMinutes: 60 },
      { day: 'Mon', start: '12:00', end: '13:00', durationMinutes: 60 },
      { day: 'Mon', start: '17:00', end: '18:00', durationMinutes: 60 },
    ]);

    // If ONLY Bob (no classes) is in the group on Tue, the full window is free
    const tueNoClassSlots = commonFree([bobNoClasses], 45, { days: ['Tue'] });
    assert.deepStrictEqual(tueNoClassSlots, [
      { day: 'Tue', start: '08:00', end: '18:00', durationMinutes: 600 },
    ]);
  });

  it('4. commonFree: returns empty slots for a day with no common slot >= minMinutes', () => {
    const m1: Member = {
      id: 'm1',
      displayName: 'Priya',
      color: '#8EA6C4',
      updatedAt: '2026-12-06T10:00:00Z',
      busy: [
        { day: 'Wed', start: '08:00', end: '12:00' },
        { day: 'Wed', start: '12:30', end: '18:00' }, // Only 30 min gap at 12:00-12:30
      ],
    };
    const m2: Member = {
      id: 'm2',
      displayName: 'Rohan',
      color: '#D97979',
      updatedAt: '2026-12-06T10:00:00Z',
      busy: [{ day: 'Wed', start: '12:00', end: '12:30' }], // Blocks the only gap
    };

    // Completely blocked day
    assert.deepStrictEqual(commonFree([m1, m2], 45, { days: ['Wed'] }), []);

    // Even with m1 alone, 30 min gap < default 45 min minimum
    assert.deepStrictEqual(commonFree([m1], 45, { days: ['Wed'] }), []);

    // Lowering minMinutes to 30 reveals the 30 min gap for m1
    assert.deepStrictEqual(commonFree([m1], 30, { days: ['Wed'] }), [
      { day: 'Wed', start: '12:00', end: '12:30', durationMinutes: 30 },
    ]);
  });

  it('5. commonFree: works cleanly with one member only and respects Group shape', () => {
    const soloGroup: Group = {
      id: 'grp-1',
      name: 'Solo Study',
      members: [
        {
          id: 'm-solo',
          displayName: 'Me',
          color: '#8EA6C4',
          updatedAt: '2026-12-06T10:00:00Z',
          busy: [{ day: 'Thu', start: '10:00', end: '13:00', label: 'CSE2001' }],
        },
      ],
    };

    const thuSlots = commonFree(soloGroup.members, 45, { days: ['Thu'] });
    assert.deepStrictEqual(thuSlots, [
      { day: 'Thu', start: '08:00', end: '10:00', durationMinutes: 120 },
      { day: 'Thu', start: '13:00', end: '18:00', durationMinutes: 300 },
    ]);

    // Empty member list safely returns []
    assert.deepStrictEqual(commonFree([], 45), []);
  });

  it('6. midnight not crossed: never wraps late-night intervals or merges across adjacent days', () => {
    // A block that tries to cross midnight ("22:00" to "02:00") clamps at "24:00" same day
    // so early morning ("00:00" to "08:00") stays untouched
    const mergedNight = mergeBusy([{ start: '22:00', end: '02:00' }]);
    assert.deepStrictEqual(mergedNight, [{ start: '22:00', end: '24:00' }]);

    const morningCheck = freeBlocks([{ start: '22:00', end: '02:00' }], '00:00', '24:00');
    assert.deepStrictEqual(morningCheck, [{ start: '00:00', end: '22:00' }]);

    // Inverted window crossing midnight (e.g. 22:00 to 06:00) yields []
    assert.deepStrictEqual(freeBlocks([], '22:00', '06:00'), []);

    // Free slots on adjacent days (Mon 18:00-24:00 and Tue 00:00-08:00) stay separate per day
    const member: Member = {
      id: 'm1',
      displayName: 'Sam',
      color: '#8EA6C4',
      updatedAt: '2026-12-06T10:00:00Z',
      busy: [
        { day: 'Mon', start: '00:00', end: '18:00' },
        { day: 'Tue', start: '08:00', end: '24:00' },
      ],
    };
    const crossDaySlots = commonFree([member], 45, {
      windowStart: '00:00',
      windowEnd: '24:00',
      days: ['Mon', 'Tue'],
    });

    assert.deepStrictEqual(crossDaySlots, [
      { day: 'Mon', start: '18:00', end: '24:00', durationMinutes: 360 },
      { day: 'Tue', start: '00:00', end: '08:00', durationMinutes: 480 },
    ]);
  });

  it('7. privacy: labels are hidden when sharing is busy-only (default)', () => {
    const myMember: Member = {
      id: 'm-me',
      displayName: 'Kiran',
      color: '#8EA6C4',
      updatedAt: '2026-12-06T10:00:00Z',
      busy: [
        { day: 'Fri', start: '09:00', end: '10:30', label: 'MAT1001 Calculus' },
        { day: 'Sat', start: '14:00', end: '16:00', label: 'Physics Lab' },
      ],
    };

    // Default busy-only mode strips all labels
    const busyOnly = sanitizeMemberForSharing(myMember);
    assert.strictEqual(busyOnly.busy.length, 2);
    assert.strictEqual('label' in busyOnly.busy[0], false);
    assert.strictEqual(busyOnly.busy[0].label, undefined);
    assert.strictEqual('label' in busyOnly.busy[1], false);

    // Explicit busy-only via sanitizeBusyBlocks
    const stripped = sanitizeBusyBlocks(myMember.busy, false);
    assert.deepStrictEqual(stripped, [
      { day: 'Fri', start: '09:00', end: '10:30' },
      { day: 'Sat', start: '14:00', end: '16:00' },
    ]);

    // When user chooses includeLabels = true, labels are preserved
    const withLabels = sanitizeMemberForSharing(myMember, true);
    assert.strictEqual(withLabels.busy[0].label, 'MAT1001 Calculus');
    assert.strictEqual(withLabels.busy[1].label, 'Physics Lab');
  });

  it('8. defaults & custom configurability: Mon-Sat 08:00-18:00 min 45m by default, configurable otherwise', () => {
    const memberA: Member = {
      id: 'a',
      displayName: 'A',
      color: '#8EA6C4',
      updatedAt: '2026-12-06T10:00:00Z',
      busy: [
        { day: 'Mon', start: '08:00', end: '10:00' },
        { day: 'Tue', start: '09:00', end: '12:00' },
        { day: 'Sat', start: '10:00', end: '17:00' },
      ],
    };

    // Defaults span Mon..Sat (6 days)
    const defaultSlots = commonFree([memberA]);
    const daysPresent = new Set(defaultSlots.map((s) => s.day));
    assert.deepStrictEqual(Array.from(daysPresent), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);

    // Custom window 09:00-17:00 & minMinutes 90
    const customSlots = commonFree([memberA], 90, {
      windowStart: '09:00',
      windowEnd: '17:00',
      days: ['Sat'],
    });
    // Sat 09:00-10:00 is 60 min (< 90), Sat 10:00-17:00 is busy -> empty
    assert.deepStrictEqual(customSlots, []);
  });
});
