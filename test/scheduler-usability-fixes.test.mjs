import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlanner } from '../scripts/scheduler-performance/month-model.mjs';
import { dayEditRecord } from '../scripts/scheduler-performance/day-edit-state.mjs';

// The usability fixes Jorge picked on 17 Dec (1, 2, 3, 6 and 7). Fictional store, model level only: the screens
// themselves are checked in a browser at phone width.
const day = '2026-11-03';
const shift = (personId, startMinute, endMinute, date = day) => ({ storeId: 'fictional', personId, date, endDate: date, timezone: 'America/New_York', startMinute, endMinute });
const store = (people) => ({
  id: 'fictional', timezone: 'America/New_York', teams: [], memberships: [], history: [],
  people, rules: [{ effective: '2014-01-01', open: 9, close: 21, minimum: 1, closedDays: [], holidays: {} }],
});
const person = (id, extra = {}) => ({ id, name: id.toUpperCase(), start: 0, end: 24, off: [], maxHours: 40, ...extra });

test('Edit day hours pass when the week has room, even with the rest of the week still Unknown', () => {
  const p = createPlanner([store([person('a')])], { strictHours: true, explicitAssignmentForDay: () => null });
  const record = { on: ['a'], off: [], shifts: [shift('a', 540, 1020)] };
  assert.equal(p.reviewDayRecord(0, day, record, ['a']), true);
  assert.equal(p.revision, 0, 'checking hours changes nothing');
});

test('Edit day hours that break the weekly limit are refused with the person named', () => {
  // A is on 10 hours Monday, Wednesday, Thursday and Friday already; 8 more on Tuesday passes a 40 hour limit.
  const busy = ['2026-11-02', '2026-11-04', '2026-11-05', '2026-11-06'];
  const p = createPlanner([store([person('a')])], { strictHours: true, explicitAssignmentForDay: d => busy.includes(d) ? { storeId: 'fictional', day: d, record: { on: ['a'], off: [], shifts: [shift('a', 540, 1140, d)] } } : null });
  const record = { on: ['a'], off: [], shifts: [shift('a', 540, 1020)] };
  assert.throws(() => p.reviewDayRecord(0, day, record, ['a']), /^Error: A: .*weekly hours exceeded \(48\/40\)/);
});

test('Edit day refuses an end before the start and names who', () => {
  const p = createPlanner([store([person('a')])], { strictHours: true, explicitAssignmentForDay: () => null });
  assert.throws(() => p.reviewDayRecord(0, day, { on: ['a'], off: [], shifts: [shift('a', 1020, 540)] }, ['a']), /^Error: A: Enter valid same-day/);
});

test('a person with no weekly limit yet can still be given hours in Edit day, and Add shift still asks for the limit', () => {
  const p = createPlanner([store([person('a', { maxHours: null })])], { strictHours: true, explicitAssignmentForDay: () => null });
  assert.equal(p.reviewDayRecord(0, day, { on: ['a'], off: [], shifts: [shift('a', 540, 1020)] }, ['a']), true);
  assert.throws(() => p.reviewDirectShift({ index: 0, day, personId: 'a', startMinute: 540, endMinute: 1020 }), /weekly limit (is )?unknown/i);
});

test('Off takes the day\'s shift away in one step (fix 6)', () => {
  const before = { on: ['a', 'b'], off: [], shifts: [shift('a', 540, 1020), shift('b', 600, 1080)] };
  const after = dayEditRecord(before, { a: 'Off', b: 'On' }, { a: 'off' }, ['a', 'b'], ['a', 'b']);
  assert.deepEqual(after.off, ['a']);
  assert.deepEqual(after.shifts.map(s => s.personId), ['b']);
  assert.equal(after.absences.a.kind, 'off');
});

test('a recorded day off goes straight to On (fix 6)', () => {
  const before = { on: [], off: ['a'], absences: { a: { kind: 'off', source: { kind: 'legacy' } } } };
  const after = dayEditRecord(before, { a: 'On' }, {}, ['a'], ['a']);
  assert.deepEqual(after.on, ['a']);
  assert.deepEqual(after.off, []);
  assert.equal(Object.hasOwn(after.absences, 'a'), false);
});

test('a fresh month has no earlier days off to bring in, so Review existing schedule stays hidden (fix 7)', () => {
  const p = createPlanner([store([person('a')])], { strictHours: true, explicitAssignmentForDay: () => null });
  assert.equal(p.sourceReviewCount(0, '2026-11'), 0);
});
