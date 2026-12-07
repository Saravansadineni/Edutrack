import test from 'node:test';
import assert from 'node:assert/strict';
import type { ClassItem } from '../src/types/index.ts';
import {
  buildTimetableCard,
  cardToMember,
  encodeCardLink,
  MAX_TIMETABLE_CARD_BYTES,
  parseAndValidateTimetableCard,
  parseIncomingCardUrl,
} from '../src/services/timetableCardService.ts';
import {
  createGroup,
  findGroupFreeNow,
  MAX_GROUP_MEMBERS,
  removeMemberFromGroup,
  upsertMemberIntoGroup,
} from '../src/services/groupsStorageService.ts';

const sampleClasses: ClassItem[] = [
  {
    id: 'c1',
    dayOfWeek: 1,
    title: 'Operating Systems',
    code: 'CS301',
    startTime: '09:00',
    endTime: '10:30',
    room: 'AB1-304',
    instructor: 'Prof. Iyer',
    classType: 'theory',
    attendancePresent: 14,
    attendanceTotal: 18,
  },
  {
    id: 'c2',
    dayOfWeek: 2,
    title: 'Digital Logic Lab',
    code: 'EC204',
    startTime: '14:00',
    endTime: '16:00',
    room: 'Lab 2B',
    classType: 'lab',
  },
];

test('buildTimetableCard defaults to busy-only and never leaks attendance, marks, files, or tasks', () => {
  const card = buildTimetableCard({
    id: 'mem_1',
    displayName: 'Aarav',
    color: '#5B8DEF',
    classes: sampleClasses,
    updatedAt: '2026-12-06T10:00:00.000Z',
  });

  assert.equal(card.busyOnly, true);
  assert.equal(card.busy.length, 2);
  assert.equal(card.busy[0].label, undefined);

  const json = JSON.stringify(card);
  assert.ok(!json.includes('attendancePresent'));
  assert.ok(!json.includes('Operating Systems'));
  assert.ok(!json.includes('Prof. Iyer'));
});

test('buildTimetableCard preserves labels when user opts in to include class names', () => {
  const card = buildTimetableCard({
    id: 'mem_1',
    displayName: 'Aarav',
    classes: sampleClasses,
    includeClassNames: true,
    updatedAt: '2026-12-06T10:00:00.000Z',
  });

  assert.equal(card.busyOnly, false);
  assert.equal(card.busy[0].label, 'CS301 Operating Systems');
});

test('parseAndValidateTimetableCard ignores unknown fields and rejects invalid or oversized cards', () => {
  const withExtras = JSON.stringify({
    format: 'edutrack-card',
    version: 1,
    id: 'mem_2',
    displayName: 'Diya',
    color: '#4CC3B5',
    busyOnly: true,
    busy: [{ day: 'Mon', start: '09:00', end: '10:00', secretField: 'dropme' }],
    updatedAt: '2026-12-06T12:00:00.000Z',
    attendance: 99,
    email: 'private@example.com',
  });

  const parsed = parseAndValidateTimetableCard(withExtras);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal((parsed.card as unknown as Record<string, unknown>).attendance, undefined);
    assert.equal((parsed.card as unknown as Record<string, unknown>).email, undefined);
    assert.equal((parsed.card.busy[0] as unknown as Record<string, unknown>).secretField, undefined);
  }

  const badVersion = parseAndValidateTimetableCard(
    JSON.stringify({ format: 'edutrack-card', version: 99, id: 'a', displayName: 'x', busy: [], updatedAt: '2026-01-01T00:00:00Z' })
  );
  assert.equal(badVersion.ok, false);

  const tooBig = 'x'.repeat(MAX_TIMETABLE_CARD_BYTES + 10);
  const bigRes = parseAndValidateTimetableCard(tooBig);
  assert.equal(bigRes.ok, false);
});

test('encodeCardLink and parseIncomingCardUrl round-trip safely', () => {
  const card = buildTimetableCard({
    id: 'mem_3',
    displayName: 'Kiran',
    classes: sampleClasses,
    updatedAt: '2026-12-06T10:00:00.000Z',
  });
  const link = encodeCardLink(card);
  assert.ok(link.startsWith('edutrack://card?v=1&d='));

  const decoded = parseIncomingCardUrl(link);
  assert.equal(decoded.ok, true);
  if (decoded.ok) {
    assert.equal(decoded.card.id, 'mem_3');
    assert.equal(decoded.card.displayName, 'Kiran');
    assert.equal(decoded.card.busy.length, 2);
  }
});

test('upsertMemberIntoGroup replaces by member id when newer, ignores older, enforces 10-member cap, and removes cleanly', () => {
  const initialCard = buildTimetableCard({
    id: 'm1',
    displayName: 'Aarav',
    classes: sampleClasses,
    updatedAt: '2026-12-06T10:00:00.000Z',
  });
  let { groups, created } = createGroup([], 'CSE Team', cardToMember(initialCard));
  assert.equal(created.members.length, 1);

  // Older timestamp ignored
  const older = cardToMember(
    buildTimetableCard({
      id: 'm1',
      displayName: 'Aarav Old',
      classes: [],
      updatedAt: '2026-12-05T10:00:00.000Z',
    })
  );
  const rOld = upsertMemberIntoGroup(groups, created.id, older);
  assert.equal(rOld.action, 'ignored_older');
  assert.equal(rOld.groups[0].members[0].displayName, 'Aarav');

  // Newer timestamp replaces cleanly
  const newer = cardToMember(
    buildTimetableCard({
      id: 'm1',
      displayName: 'Aarav Updated',
      classes: sampleClasses.slice(0, 1),
      updatedAt: '2026-12-06T15:00:00.000Z',
    })
  );
  const rNew = upsertMemberIntoGroup(groups, created.id, newer);
  assert.equal(rNew.action, 'updated');
  groups = rNew.groups;
  assert.equal(groups[0].members[0].displayName, 'Aarav Updated');
  assert.equal(groups[0].members[0].busy.length, 1);

  // Fill up to MAX_GROUP_MEMBERS (10)
  for (let i = 2; i <= MAX_GROUP_MEMBERS; i++) {
    const res = upsertMemberIntoGroup(groups, created.id, {
      id: `m${i}`,
      displayName: `Friend ${i}`,
      color: '#5B8DEF',
      busy: [],
      updatedAt: '2026-12-06T10:00:00.000Z',
    });
    assert.equal(res.ok, true);
    groups = res.groups;
  }
  const overLimit = upsertMemberIntoGroup(groups, created.id, {
    id: 'm11',
    displayName: 'Overflow',
    color: '#5B8DEF',
    busy: [],
    updatedAt: '2026-12-06T10:00:00.000Z',
  });
  assert.equal(overLimit.ok, false);
  assert.equal(overLimit.action, 'full');

  // Remove member
  groups = removeMemberFromGroup(groups, created.id, 'm2');
  assert.equal(groups[0].members.length, 9);
});

test('findGroupFreeNow detects when everyone is currently free', () => {
  const { groups } = createGroup([], 'Study Squad', {
    id: 'u1',
    displayName: 'You',
    color: '#5B8DEF',
    busy: [{ day: 'Tue', start: '09:00', end: '11:00' }],
    updatedAt: '2026-12-06T10:00:00.000Z',
  });
  const res = upsertMemberIntoGroup(groups, groups[0].id, {
    id: 'u2',
    displayName: 'Diya',
    color: '#4CC3B5',
    busy: [{ day: 'Tue', start: '13:30', end: '15:00' }],
    updatedAt: '2026-12-06T10:00:00.000Z',
  });
  // Tuesday 12:00 local time (2026-12-08 is a Tuesday)
  const tuesdayNoon = new Date(2026, 11, 8, 12, 0, 0);
  const freeNow = findGroupFreeNow(res.groups, tuesdayNoon);
  assert.ok(freeNow);
  assert.equal(freeNow.groupName, 'Study Squad');
  assert.equal(freeNow.until, '13:30');
  assert.equal(freeNow.minutesLeft, 90);
});
