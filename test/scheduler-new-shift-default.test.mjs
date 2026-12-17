import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newShiftDefault, timeLabel } from '../scripts/scheduler-performance/shift-intervals.mjs';
import { createPlanner, enteredMonth } from '../scripts/scheduler-performance/month-model.mjs';

// Fictional store. From Dec 20 it opens at 11:00, and Dec 24 closes at 3:00 PM.
const store = {
  id: 'fictional', timezone: 'America/New_York', history: [], teams: [], memberships: [],
  people: [{ id: 'sam', name: 'Sam', start: 9, end: 20, off: [], maxHours: 45 }],
  rules: [
    { effective: '2014-01-01', open: 9, close: 20, minimum: 1, closedDays: [0], holidays: { '2026-12-25': 'closed' } },
    { effective: '2026-12-20', open: 11, close: 20, minimum: 1, closedDays: [0], holidays: { '2026-12-25': 'closed' } },
    { effective: '2026-12-24', open: 11, close: 15, minimum: 1, closedDays: [0], holidays: { '2026-12-25': 'closed' } },
    { effective: '2026-12-26', open: 9, close: 20, minimum: 1, closedDays: [0], holidays: {} },
  ],
};
const existing = { storeId: 'fictional', personId: 'sam', date: '2026-12-18', endDate: '2026-12-18', timezone: 'America/New_York', startMinute: 655, endMinute: 1135 };
const planner = createPlanner([store], { strictHours: true, explicitAssignmentForDay: day => day === '2026-12-18' ? { storeId: 'fictional', day, record: { on: ['sam'], off: [], shifts: [existing] } } : null });
const rowFor = day => enteredMonth(day.slice(0, 7), d => planner.context(0, d)).find(r => r.day === day);
const label = value => value && `${timeLabel(value.startMinute)} to ${timeLabel(value.endMinute)}`;

test('Add shift starts at the confirmed opening and ends eight hours later', () => {
  assert.equal(label(newShiftDefault(rowFor('2026-12-17'))), '09:00 to 17:00');
});

test('a later-opening day moves the default with it', () => {
  assert.equal(label(newShiftDefault(rowFor('2026-12-21'))), '11:00 to 19:00');
});

test('a shorter day ends the default at closing', () => {
  assert.equal(label(newShiftDefault(rowFor('2026-12-24'))), '11:00 to 15:00');
});

test('closed days and days with unknown hours get no default', () => {
  assert.equal(newShiftDefault(rowFor('2026-12-20')), null, 'Sunday is closed');
  assert.equal(newShiftDefault(rowFor('2026-12-25')), null, 'Christmas is closed');
  assert.equal(newShiftDefault({ state: 'unknown', rule: null }), null);
  assert.equal(newShiftDefault(undefined), null);
  const noRules = createPlanner([{ ...store, rules: [] }], { strictHours: true, explicitAssignmentForDay: () => null });
  assert.equal(newShiftDefault(enteredMonth('2026-12', d => noRules.context(0, d)).find(r => r.day === '2026-12-17')), null);
  assert.equal(newShiftDefault({ state: 'open', rule: { open: 9.01, close: 20 } }), null, 'hours off the minute are not guessed');
  assert.equal(newShiftDefault({ state: 'open', rule: { open: 17, close: 24 } }), null, 'a default past midnight is not guessed');
});

test('an existing 10:55 AM to 6:55 PM shift keeps its times', () => {
  const row = rowFor('2026-12-18');
  assert.equal(label(newShiftDefault(row)), '09:00 to 17:00');
  const [shift] = row.record.shifts;
  assert.equal(label(shift), '10:55 to 18:55');
  assert.deepEqual(planner.record(0, '2026-12-18').shifts, [existing]);
});
