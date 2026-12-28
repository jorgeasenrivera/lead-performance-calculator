import test from 'node:test';
import assert from 'node:assert/strict';
import {createStrictGeneration} from './strict-generation.mjs';

const month = '2026-12', day = '2026-12-31', next = '2027-01-01';
const timezone = 'America/New_York';
const shift = (personId, date) => ({personId, date, endDate: date, storeId: 'fictional',
  timezone, role: 'sales', startMinute: 540, endMinute: 1020});
function fixture() {
  const store = {id: 'fictional', timezone, people: ['manual', 'capped', 'free', 'away'].map(id => ({
    id, off: [], start: 9, end: 17, maxHours: 8
  })), teams: [], memberships: [], rules: [{effective: '2026-01-01', open: 9, close: 17,
    minimum: 2, closedDays: [0, 1, 2, 3, 4, 5, 6], holidays: {[day]: 'open', [next]: 'open'}}]};
  return {enabled: true, month, storeId: store.id, epoch: 4,
    months: {'2026-11': {rev: 1, store: structuredClone(store), overrides: {}}, [month]: {rev: 2, store, overrides: {[day]: {on: ['manual'], off: ['away'],
      shifts: [shift('manual', day)], generationLocks: ['manual', 'away'], absences: {away: {kind: 'off'}}}}},
    '2027-01': {rev: 1, store: structuredClone(store), overrides: {[next]: {on: ['capped'], off: ['manual', 'free', 'away'],
      shifts: [shift('capped', next)]}}}},
    policy: {confirmed: true, people: Object.fromEntries(store.people.map(({id}) => [id, {eligible: true, roles: ['sales']}])),
      requiredRoles: {sales: 2}, shifts: [{fullDay: true, id: 'open'}]},
    history: ['05', '12', '19', '26'].map(d => ({day: '2026-11-' + d, state: 'known', units: 0}))};
}

test('Generate is pure, spends the January cap, and Apply only adds target-month shifts', () => {
  const source = fixture(), before = structuredClone(source), api = createStrictGeneration();
  const proposal = api.generate(source);
  assert.deepEqual(source, before);
  assert.equal(proposal.status, 'covered');
  const row = proposal.days.find(item => item.day === day);
  assert.equal(row.demand.average, 0);
  assert.deepEqual(row.shifts.map(s => s.personId), ['free']);
  row.shifts[0].personId = 'manual';
  const patch = api.prepareApply(proposal, source);
  assert.deepEqual(Object.keys(patch.changes), [day]);
  assert.deepEqual(patch.revisions, {'2026-11': 1, [month]: 2, '2027-01': 1});
  const original = source.months[month].overrides[day], updated = patch.changes[day];
  assert.deepEqual(updated, {...original, on: ['manual', 'free'], shifts: [original.shifts[0], {...shift('free', day), source: updated.shifts[1].source}]});
  assert.deepEqual(source, before);
});

test('missing sold history stays unknown and cannot change hard coverage', () => {
  const source = fixture(), api = createStrictGeneration();
  source.history[0] = {...source.history[0], state: 'unknown', units: null};
  const proposal = api.generate(source), row = proposal.days.find(item => item.day === day);
  assert.equal(row.demand.average, null);
  assert.equal(row.demand.count, 3);
  assert.equal(proposal.status, 'covered');
});

test('disabled, unknown eligibility and boundary times fail without changing the draft', () => {
  const api = createStrictGeneration();
  for (const [change, message] of [
    [s => { s.enabled = false; }, /disabled/],
    [s => { delete s.policy.people.free; }, /eligibility/],
    [s => { s.months['2027-01'].overrides[next].shifts = []; }, /assignment time/],
    [s => { delete s.months['2027-01'].overrides[next]; }, /boundary day/],
  ]) {
    const source = fixture();
    change(source);
    const before = structuredClone(source);
    assert.throws(() => api.generate(source), message);
    assert.deepEqual(source, before);
  }
});

test('revision, epoch and editor edits invalidate Apply; incomplete proposals cannot apply', () => {
  const api = createStrictGeneration(), source = fixture(), proposal = api.generate(source);
  for (const change of [
    s => { s.epoch++; },
    s => { s.months[month].rev++; },
    s => { s.months['2027-01'].rev++; },
    s => { s.months[month].overrides[day].unknownNotes = {free: 'Unconfirmed'}; },
  ]) {
    const changed = structuredClone(source);
    change(changed);
    assert.throws(() => api.prepareApply(proposal, changed), /source changed/);
  }
  source.months[month].overrides[day].generationLocks.push('free');
  const incomplete = api.generate(source);
  assert.equal(incomplete.status, 'incomplete');
  assert.throws(() => api.prepareApply(incomplete, source), /incomplete/);
});

test('a null unknown note cannot report filtered-out coverage as covered', () => {
  const source = fixture();
  source.months[month].overrides[day].unknownNotes = {free: null};
  assert.throws(() => createStrictGeneration().generate(source), /unknown note/i);
});

test('a canonical unknown note preserves the slot and reports retained-plus-additive coverage gaps', () => {
  const source = fixture(), api = createStrictGeneration();
  source.months[month].overrides[day].unknownNotes = {free: {source: {kind: 'legacy'}}};
  const proposal = api.generate(source);
  const row = proposal.days.find(item => item.day === day);
  assert.deepEqual(row.shifts, []);
  assert.deepEqual(row.gaps, [
    {start: 540, end: 1020, role: null, missing: 1},
    {start: 540, end: 1020, role: 'sales', missing: 1},
  ]);
  assert.equal(proposal.status, 'incomplete');
  assert.throws(() => api.prepareApply(proposal, source), /incomplete/);
});

test('lower January cap constrains a person with no saved January shift', () => {
  const source = fixture(), api = createStrictGeneration();
  source.months['2027-01'].store.people.find(p => p.id === 'free').maxHours = 4;
  const proposal = api.generate(source);
  assert.equal(proposal.status, 'incomplete');
  assert.deepEqual(proposal.days.find(item => item.day === day).shifts, []);
  assert.throws(() => api.prepareApply(proposal, source), /incomplete/);
});

test('Apply accepts only proposals created by the same adapter instance', () => {
  const source = fixture(), api = createStrictGeneration();
  const proposal = api.generate(source);
  assert.throws(() => api.prepareApply(structuredClone(proposal), source), /source changed/);
  assert.throws(() => createStrictGeneration().prepareApply(proposal, source), /source changed/);
  assert.ok(api.prepareApply(proposal, source).changes[day]);
});

test('malformed role minima cannot discard required coverage', () => {
  for (const requiredRoles of [true, [], [2], {sales: 1.5}, {sales: -1}, {sales: 101},
    {sales: '2'}, {' ': 1}, {a: 1, b: 1, c: 1, d: 1}]) {
    const source = fixture();
    source.policy.requiredRoles = requiredRoles;
    assert.throws(() => createStrictGeneration().generate(source), /invalid role minimums/i);
  }
});

test('inconsistent absence records cannot become generated work', () => {
  for (const [absences, personOff] of [
    [{free: {kind: 'vacation'}}, false],
    [{free: {kind: 'unavailable'}}, false],
    [{free: {kind: 'invalid'}}, true],
    [{free: {kind: 'unknown'}}, true],
    [{free: null}, true],
    [{manual: {kind: 'vacation'}}, true],
    [{stranger: {kind: 'vacation'}}, false],
    [[], false],
  ]) {
    const source = fixture();
    const record = source.months[month].overrides[day];
    record.absences = absences;
    if (personOff) record.off.push(Object.keys(absences)[0]);
    const before = structuredClone(source);
    assert.throws(() => createStrictGeneration().generate(source), /invalid absence record/i);
    assert.deepEqual(source, before);
  }
});

test('canonical absences remain intact in an additive patch', () => {
  for (const kind of ['off', 'legacy-off', 'vacation', 'unavailable']) {
    const source = fixture(), api = createStrictGeneration();
    const record = source.months[month].overrides[day];
    record.absences.away = {kind, source: {kind: 'fixture', file: 'fictional.csv'}};
    const patch = api.prepareApply(api.generate(source), source);
    assert.deepEqual(patch.changes[day].absences, record.absences, kind);
    assert.deepEqual(patch.changes[day].off, ['away'], kind);
    assert.deepEqual(patch.changes[day].shifts.map(s => s.personId), ['manual', 'free'], kind);
  }
});
