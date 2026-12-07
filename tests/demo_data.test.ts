import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDemoDataset } from '../src/data/demoData.ts';

test('buildDemoDataset generates synthetic today classes, risk-varied attendance, tasks, notes, and groups', () => {
  const sampleNow = new Date('2026-10-12T10:15:00');
  const dataset = buildDemoDataset(sampleNow);

  assert.ok(dataset.classes.length >= 8, 'expected full week classes');
  assert.ok(
    dataset.classes.some((c) => c.dayOfWeek === sampleNow.getDay()),
    'expected at least one class on current day'
  );
  assert.ok(dataset.attendanceSubjects.length >= 4);
  assert.ok(dataset.assignments.length >= 4);
  assert.ok(dataset.notes.length >= 2);
  assert.ok(dataset.groups.length >= 1);
  assert.ok(dataset.groups[0].members.length >= 3);

  const serialized = JSON.stringify(dataset);
  assert.ok(!serialized.includes('@gmail.com'));
  assert.ok(!serialized.includes('21BCE'));
  assert.ok(!serialized.includes('sarav'));
});
