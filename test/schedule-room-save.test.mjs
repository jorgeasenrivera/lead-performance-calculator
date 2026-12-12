// The Schedule room's Save, with fictional people. A day put back on in the room
// must lose the Dashboard's Mark off too, or the person still reads as off and
// the new Scheduler refuses to read the day.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scheduleRoomSave } from '../src/schedule-room-save.mjs';
import { createLegacyScheduleResolver, editorStore } from '../src/scheduler-editor-adapter.mjs';

const store = { id: 'fictional-a', name: 'Fictional' };
const roster = [{ id: 'a', name: 'Alex' }, { id: 'b', name: 'Blair' }];
const base = () => ({
  __storeId: store.id,
  roster: [{ id: 'a', name: 'Alex', roleId: 'sales' }, { id: 'b', name: 'Blair', roleId: 'sales' }, { id: 'c', name: 'Casey', roleId: 'porter' }],
  departed: [],
  daysOff: { a: ['2026-11-28', '2026-12-07', '2026-12-08'], b: ['2026-12-09'], c: ['2026-12-07'] },
  forcedOff: { a: ['2026-11-28', '2026-12-07', '2026-12-08'], c: ['2026-12-07'] },
  daysOffAt: { a: 'earlier', b: 'earlier', c: 'earlier' },
});
const sets = (data, month) => Object.fromEntries(roster.map((p) => [p.id, new Set((data.daysOff[p.id] || []).filter((d) => d.startsWith(month)))]));

test('putting a marked day back on takes the mark off with it', () => {
  const data = base(), saved = sets(data, '2026-12'), draft = sets(data, '2026-12');
  draft.a.delete('2026-12-07');
  const next = scheduleRoomSave({ data, roster, month: '2026-12', draft, saved, stamp: 'now' });
  assert.deepEqual(next.daysOff.a, ['2026-11-28', '2026-12-08']);
  // Still off on the 8th, and November's mark is another month's business.
  assert.deepEqual(next.forcedOff.a, ['2026-11-28', '2026-12-08']);
  assert.equal(next.daysOffAt.a, 'now');
  assert.equal(next.daysOffAt.b, 'earlier');
  // Casey is not in the room, so the room leaves Casey alone.
  assert.deepEqual(next.forcedOff.c, ['2026-12-07']);
  assert.deepEqual(next.daysOff.c, ['2026-12-07']);
  assert.deepEqual(data.forcedOff.a, ['2026-11-28', '2026-12-07', '2026-12-08'], 'the input is not changed');
});

test('a save that changes nothing writes the same lists', () => {
  const data = base(), saved = sets(data, '2026-12');
  const next = scheduleRoomSave({ data, roster, month: '2026-12', draft: sets(data, '2026-12'), saved, stamp: 'now' });
  assert.deepEqual(next.daysOff, data.daysOff);
  assert.deepEqual(next.forcedOff, data.forcedOff);
  assert.deepEqual(next.daysOffAt, data.daysOffAt);
});

test('nobody gets a forcedOff list who did not have one', () => {
  const data = base(); delete data.forcedOff;
  const saved = sets(data, '2026-12'), draft = sets(data, '2026-12');
  draft.b.add('2026-12-10');
  const next = scheduleRoomSave({ data, roster, month: '2026-12', draft, saved, stamp: 'now' });
  assert.equal(next.forcedOff, undefined);
  assert.deepEqual(next.daysOff.b, ['2026-12-09', '2026-12-10']);
});

test('the new Scheduler can read the day after the room puts someone back on', () => {
  const data = base(), saved = sets(data, '2026-12'), draft = sets(data, '2026-12');
  draft.a.delete('2026-12-07');
  const next = scheduleRoomSave({ data, roster, month: '2026-12', draft, saved, stamp: 'now' });
  const resolve = (d) => createLegacyScheduleResolver({
    stores: [editorStore(store, d, 'America/New_York')],
    snapshots: [{ storeId: store.id, revision: 'fictional-r1', data: d }],
    startDate: '2026-12-01', endDate: '2026-12-31',
  });
  // What the old Save left behind: the mark without the day off, which blocks the 7th.
  const old = JSON.parse(JSON.stringify(next)); old.forcedOff.a.push('2026-12-07');
  assert.ok(resolve(old).report().stores[0].blockedDates.includes('2026-12-07'));
  const r = resolve(next);
  assert.deepEqual(r.report().stores[0].blockedDates, []);
  const day = r.explicitAssignmentForDay('2026-12-07', 0).record;
  assert.ok(!day.off.includes('a'));
  // No hours on file for Alex that day: unknown, never "on".
  assert.ok(day.unknownNotes.a);
  assert.deepEqual(day.on, []);
});

test('the Schedule room saves through the helper', () => {
  const src = readFileSync(new URL('../src/Manager.jsx', import.meta.url), 'utf8');
  const room = src.slice(src.indexOf('function ScheduleRoom('), src.indexOf('function ScheduleUpload('));
  assert.match(room, /const next = scheduleRoomSave\(\{ data, roster, month: mk, draft, saved, stamp: new Date\(\)\.toISOString\(\) \}\);/);
  assert.match(src, /import \{ scheduleRoomSave \} from "\.\/schedule-room-save\.mjs";/);
});
