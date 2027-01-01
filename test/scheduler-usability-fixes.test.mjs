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

// Fix 3: setup carries into later months. Only what was entered is carried, and a blank person stays blank.
import { setupBlank, carriedSetup } from '../scripts/scheduler-performance/setup-carry.mjs';
const setupStore = () => ({ rules: [{ effective: '2026-12-01', open: 9, close: 20, minimum: 2, capacity: 4, useCapacity: false, closedDays: [0], holidays: { '2026-12-25': 'closed' } }],
  people: [{ id: 'a', name: 'A', start: 9, end: 17, maxHours: 40, maxHoursSource: 'manager-confirmed', off: [3] }, { id: 'b', name: 'B', start: null, end: null, maxHours: null, off: null }] });
const blankStore = () => ({ rules: [], people: [{ id: 'a', name: 'A', start: null, end: null, maxHours: null, off: null }, { id: 'b', name: 'B', start: null, end: null, maxHours: null, off: null }] });
test('a blank month takes the earlier month’s store hours and entered people', () => {
  assert.deepEqual(setupBlank(blankStore(), '2027-01'), { rules: true, people: ['a', 'b'] });
  const take = carriedSetup(setupStore(), '2026-12', blankStore(), '2027-01');
  assert.deepEqual(take.rules, [{ effective: '2027-01-01', open: 9, close: 20, minimum: 2, capacity: 4, useCapacity: false, closedDays: [0], holidays: {} }]);
  assert.deepEqual(take.people, { a: { start: 9, end: 17, maxHours: 40, off: [3], maxHoursSource: 'manager-confirmed' } });
  assert.equal(Object.hasOwn(take.people, 'b'), false, 'nobody’s hours are guessed');
});
test('a month that already has its own setup keeps it', () => {
  const own = setupStore(); own.rules[0].effective = '2027-01-01'; own.people[0].start = 10;
  const take = carriedSetup(setupStore(), '2026-12', own, '2027-01');
  assert.equal(take, null);
  assert.equal(carriedSetup(setupStore(), '2027-02', blankStore(), '2027-01'), null, 'a later month never feeds an earlier one');
});
test('an earlier rule still in force counts as the month’s store hours', () => {
  assert.equal(setupBlank(setupStore(), '2027-03').rules, false);
});

// Year-end checks Jorge asked for on 17 Dec. A fictional store with 9 AM to 9 PM hours from December 1.
const decemberStore = (...changes) => ({
  rules: [{ effective: '2026-12-01', open: 9, close: 21, minimum: 2, capacity: 4, useCapacity: false, closedDays: [0], holidays: { '2026-12-25': 'closed' } }, ...changes],
  people: [{ id: 'a', name: 'A', start: 9, end: 17, maxHours: 40, off: [3] }],
});
const change = (effective, extra) => ({ effective, open: 9, close: 21, minimum: 2, capacity: 4, useCapacity: false, closedDays: [0], holidays: {}, ...extra });
test('a one-day Dec 31 early close does not become January’s default: January asks, and people still carry', () => {
  const take = carriedSetup(decemberStore(change('2026-12-31', { close: 18 })), '2026-12', blankStore(), '2027-01');
  assert.equal(Object.hasOwn(take, 'rules'), false, 'no store hours carried without the manager');
  assert.equal(take.ask.since, '2026-12-31');
  assert.deepEqual([take.ask.earlier.open, take.ask.earlier.close, take.ask.earlier.effective], [9, 21, '2027-01-01']);
  assert.deepEqual([take.ask.changed.open, take.ask.changed.close, take.ask.changed.effective], [9, 18, '2027-01-01']);
  assert.deepEqual(take.ask.earlier.holidays, {}, 'Christmas stays in December');
  assert.deepEqual(take.people.a, { start: 9, end: 17, maxHours: 40, off: [3] });
});
test('an ongoing hours change carries once the manager confirms it, and every month after takes it without asking', () => {
  const take = carriedSetup(decemberStore(change('2026-12-15', { open: 10, close: 20 })), '2026-12', blankStore(), '2027-01');
  assert.ok(take.ask, 'a change during December is confirmed before it carries');
  // The manager picks the changed hours. January holds them as its own rule from the 1st.
  const january = { ...blankStore(), rules: [take.ask.changed] };
  assert.equal(setupBlank(january, '2027-01').rules, false);
  const february = carriedSetup(january, '2027-01', blankStore(), '2027-02');
  assert.equal(february.ask, undefined, 'nothing to ask: January’s hours did not change during January');
  assert.deepEqual([february.rules[0].open, february.rules[0].close, february.rules[0].effective], [10, 20, '2027-02-01']);
});
test('a change that was already in force all of December carries into January without a question', () => {
  const longStanding = { rules: [change('2026-11-01'), change('2026-11-20', { close: 20 })], people: [] };
  const take = carriedSetup(longStanding, '2026-12', blankStore(), '2027-01');
  assert.equal(take.ask, undefined);
  assert.equal(take.rules[0].close, 20);
});
test('December 1 hours supersede November hours for January without a question', () => {
  const december = decemberStore();
  december.rules.unshift(change('2026-11-01', { close: 18 }));
  const take = carriedSetup(december, '2026-12', blankStore(), '2027-01');
  assert.equal(take.ask, undefined);
  assert.deepEqual(take.rules, [{ ...december.rules[1], effective: '2027-01-01', holidays: {} }]);
});

test('re-saving the same hours during December is not a change, so January carries them', () => {
  const take = carriedSetup(decemberStore(change('2026-12-31', { holidays: { '2026-12-31': 'open' } })), '2026-12', blankStore(), '2027-01');
  assert.equal(take.ask, undefined);
  assert.equal(take.rules[0].close, 21);
});

// Found by the year-end browser step: a Dec 31 early close added after Dec 23 was opened as a special day.
import { storeRuleDraft, applyStoreRuleForm } from '../scripts/scheduler-performance/store-editor.mjs';
test('a Dec 31 early close added after a Dec 23 special day keeps Dec 23 on the rule that governs it', () => {
  const rules = [{ effective: '2026-12-01', open: 9, close: 17, minimum: 1, capacity: 4, useCapacity: false, closedDays: [0, 1, 2, 3, 4, 5, 6], holidays: { '2026-12-23': 'open' } }];
  const r = { ...storeRuleDraft(rules, '2026-12-31'), close: 15 }, f = new FormData();
  for (const key of ['effective', 'open', 'close', 'minimum', 'capacity']) f.set(key, r[key]);
  for (const day of r.closedDays) f.append('closedDays', day);
  const next = applyStoreRuleForm(rules, f);
  assert.deepEqual(next.map(x => [x.effective, x.close, x.holidays]), [['2026-12-01', 17, { '2026-12-23': 'open' }], ['2026-12-31', 15, {}]]);
  for (const rule of next) for (const day of Object.keys(rule.holidays)) assert.ok(day >= rule.effective, 'no special day before its rule');
});
