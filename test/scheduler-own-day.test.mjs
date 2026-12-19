// The salesperson phone's day on or off, from the published schedule with the old days off
// as the fallback. Fictional store, people and dates only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ownReadKey, validOwnMonth, readOwnMonth, publishedDay, offTodayFor, ownDaysOff, ownMonthRequest, keepOwnSnapshot } from '../src/scheduler-own-day.mjs';

const zone = 'America/New_York';
const day = (date, status, intervals = []) => ({ date, status, intervals, timezone: zone });
const month = (revision, days) => ({ version: 'scheduler-own/2', revision, days });
const who = { storeId: 'fictional-north', accountId: 'acct-sam' };
const snap = (own, w = who, m = '2026-12') => ({ key: ownReadKey({ ...w, month: m }), own });
const published = month(3, [
  day('2026-12-16', 'working', [[540, 1020]]),
  day('2026-12-17', 'off'),
  day('2026-12-18', 'unknown'),
  day('2026-12-19', 'vacation'),
  day('2026-12-20', 'closed'),
  day('2026-12-21', 'unentered'),
]);
const legacyOff = ['2026-12-16', '2026-12-18', '2026-12-21', '2026-12-22'];
const off = (date, s = snap(published), w = who) => offTodayFor({ snapshot: s, ...w, date, legacyOff });

test('a published working day overrides an old day off', () => {
  assert.equal(publishedDay(snap(published), { ...who, date: '2026-12-16' }), 'on');
  assert.equal(off('2026-12-16'), false);
});

test('a published day off or vacation reads as off even where the old list has nothing', () => {
  for (const date of ['2026-12-17', '2026-12-19']) {
    assert.equal(legacyOff.includes(date), false, date);
    assert.equal(publishedDay(snap(published), { ...who, date }), 'off', date);
    assert.equal(off(date), true, date);
  }
});

test('a store closure counts as a day off but never newly shows the day-off card', () => {
  assert.equal(publishedDay(snap(published), { ...who, date: '2026-12-20' }), 'closed');
  assert.equal(off('2026-12-20'), false, 'the old list has nothing that day, so no "I\'m in today"');
  assert.equal(offTodayFor({ snapshot: snap(published), ...who, date: '2026-12-20', legacyOff: ['2026-12-20'] }), true,
    'where the old list already had the day off, the card stays as it was');
  assert.ok(ownDaysOff({ snapshot: snap(published), ...who, month: '2026-12', legacyOff }).includes('2026-12-20'), 'counted as off');
});

test("the month's days off: old list, less published working days, plus published off and closed days", () => {
  assert.deepEqual(ownDaysOff({ snapshot: snap(published), ...who, month: '2026-12', legacyOff }),
    ['2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22']);
  // Nothing published, the wrong account, or another month: the old list as it is.
  for (const args of [{ snapshot: snap(month(0, [])), ...who, month: '2026-12' }, { snapshot: null, ...who, month: '2026-12' },
    { snapshot: snap(published), storeId: who.storeId, accountId: 'acct-dev', month: '2026-12' }, { snapshot: snap(published), ...who, month: '2027-01' }])
    assert.deepEqual(ownDaysOff({ ...args, legacyOff }), legacyOff);
  assert.deepEqual(ownDaysOff({ snapshot: snap(published), ...who, month: '2026-12', legacyOff: null }),
    ['2026-12-17', '2026-12-19', '2026-12-20']);
});

test('the phone request sends the session token and turns any refusal into no answer', async () => {
  const seen = [];
  const reply = (status, json) => async (url, init) => { seen.push([url, init]); return { ok: status === 200, status, json: async () => json }; };
  const body = { action: 'own', storeId: who.storeId, month: '2026-12' };
  const good = await ownMonthRequest({ getToken: async () => 'tok', fetchImpl: reply(200, published) })(body);
  assert.deepEqual(good, { ok: true, status: 200, body: published });
  assert.equal(seen[0][0], '/api/scheduler-manual');
  assert.equal(seen[0][1].method, 'POST');
  assert.equal(seen[0][1].headers.Authorization, 'Bearer tok');
  assert.deepEqual(JSON.parse(seen[0][1].body), body);
  assert.deepEqual(await ownMonthRequest({ getToken: async () => 'tok', fetchImpl: reply(503, { error: 'storage-unavailable' }) })(body), { ok: false, status: 503, body: null });
  const before = seen.length;
  assert.deepEqual(await ownMonthRequest({ getToken: async () => null, fetchImpl: reply(200, published) })(body), { ok: false, status: 401, body: null });
  assert.equal(seen.length, before, 'signed out sends nothing');
  const read = await readOwnMonth({ ...who, month: '2026-12', request: ownMonthRequest({ getToken: async () => 'tok', fetchImpl: async () => { throw new Error('offline'); } }) });
  assert.equal(read.own, null, 'no connection falls back');
});

test('an Unknown or unentered day, or a day the month leaves out, falls back to the old days off', () => {
  assert.equal(publishedDay(snap(published), { ...who, date: '2026-12-18' }), null);
  assert.equal(off('2026-12-18'), true);
  assert.equal(off('2026-12-21'), true);
  assert.equal(off('2026-12-22'), true, 'not in the published month, old list says off');
  assert.equal(off('2026-12-23'), false, 'not in the published month, old list says on');
});

test('a month never published falls back to the old days off', () => {
  const none = snap(month(0, []));
  assert.equal(off('2026-12-16', none), true);
  assert.equal(off('2026-12-17', none), false);
});

test('a failed or missing read falls back to the old days off', async () => {
  const cases = [
    async () => { throw new Error('offline'); },
    async () => ({ ok: false, status: 503, body: { error: 'storage-unavailable' } }),
    async () => ({ ok: false, status: 503, body: { error: 'not-configured' } }),
    async () => ({ ok: true, status: 200, body: { version: 'scheduler-own/1', revision: 3, days: [] } }),
    async () => ({ ok: true, status: 200, body: month(3, [day('2026-11-16', 'working', [[540, 1020]])]) }),
    async () => ({ ok: true, status: 200, body: month(3, [day('2026-12-16', 'working', [])]) }),
    async () => ({ ok: true, status: 200, body: null }),
  ];
  for (const request of cases) {
    const s = await readOwnMonth({ ...who, month: '2026-12', request });
    assert.equal(s.own, null);
    assert.equal(off('2026-12-16', s), true);
    assert.equal(off('2026-12-17', s), false);
  }
  assert.equal(off('2026-12-16', null), true, 'no read at all');
  assert.equal((await readOwnMonth({ ...who, month: '2026-12' })).own, null, 'no request function');
});

test('the read asks for this store and month only', async () => {
  const asked = [];
  const s = await readOwnMonth({ ...who, month: '2026-12', request: async (body) => { asked.push(body); return { ok: true, status: 200, body: published }; } });
  assert.deepEqual(asked, [{ action: 'own', storeId: 'fictional-north', month: '2026-12' }]);
  assert.equal(off('2026-12-16', s), false);
  assert.equal(validOwnMonth(published, '2026-12'), true);
});

test('a late reply for another store or another sign-in never applies here', async () => {
  let release;
  const slow = readOwnMonth({ storeId: 'fictional-south', accountId: 'acct-sam', month: '2026-12', request: () => new Promise((r) => { release = r; }) });
  const wanted = ownReadKey({ ...who, month: '2026-12' });
  let kept = keepOwnSnapshot(null, snap(month(0, [])), wanted);
  release({ ok: true, status: 200, body: month(5, [day('2026-12-16', 'off')]) });
  kept = keepOwnSnapshot(kept, await slow, wanted);
  assert.equal(kept.key, wanted);
  assert.equal(off('2026-12-16', kept), true, 'old list, not the other store');
  assert.equal(off('2026-12-17', kept), false);

  // Even if a snapshot from someone else reaches the screen, its key does not match.
  const otherAccount = snap(month(5, [day('2026-12-17', 'off')]), { storeId: 'fictional-north', accountId: 'acct-avery' });
  assert.equal(publishedDay(otherAccount, { ...who, date: '2026-12-17' }), null);
  assert.equal(off('2026-12-17', otherAccount), false);
  assert.equal(keepOwnSnapshot(kept, otherAccount, wanted), kept);

  // After switching away, nothing from the old store is kept.
  const south = ownReadKey({ storeId: 'fictional-south', accountId: 'acct-sam', month: '2026-12' });
  assert.equal(keepOwnSnapshot(snap(published), null, south), null);
});

test('after midnight into a new month, last month\'s snapshot no longer answers', () => {
  assert.equal(publishedDay(snap(published), { ...who, date: '2027-01-02' }), null);
  assert.equal(offTodayFor({ snapshot: snap(published), ...who, date: '2027-01-02', legacyOff: ['2027-01-02'] }), true);
});

test('for the same store and month, an older revision arriving late does not replace a newer one, and a failed read keeps the last publish', () => {
  const wanted = ownReadKey({ ...who, month: '2026-12' });
  const newer = snap(month(4, [day('2026-12-16', 'off')]));
  const older = snap(month(3, [day('2026-12-16', 'working', [[540, 1020]])]));
  assert.equal(keepOwnSnapshot(newer, older, wanted), newer);
  assert.equal(keepOwnSnapshot(older, newer, wanted), newer);
  assert.equal(keepOwnSnapshot(newer, snap(null), wanted), newer);
  assert.equal(off('2026-12-16', keepOwnSnapshot(newer, older, wanted)), true);
});

// Both Home entry points pass separate schedule and performance inputs.
test('the published schedule feeds both calendars without overriding the performance off list', async () => {
  const { readFileSync } = await import('node:fs');
  const app = readFileSync(new URL('../src/LeadPerformanceCalculator.jsx', import.meta.url), 'utf8');
  const corners = [...app.matchAll(/<MyCorner\b[\s\S]*?\/>/g)];
  assert.equal(corners.length, 2);
  for (const [corner] of corners) {
    assert.match(corner, /\boff=\{boardExtra\.off\}/);
    assert.match(corner, /\bscheduleOff=\{myOff\}/);
  }
  assert.doesNotMatch(app, /offForMe/);
});

test('publish and withdrawal change Calendar and Day Off, not any Sales performance display', async () => {
  const { readFileSync } = await import('node:fs');
  const app = readFileSync(new URL('../src/LeadPerformanceCalculator.jsx', import.meta.url), 'utf8');
  const block = (from, to) => {
    const first = app.indexOf(from);
    const end = app.indexOf(to, first + from.length);
    assert.ok(first !== -1 && end > first, from);
    return app.slice(first, end);
  };
  // Execute the actual pure view calculations with unchanged, pre-graded fictional reports.
  const result = new Function('scheduleOff', 'off', 'boardOff', `
    const norm = s => s.toLowerCase(), meFull = 'Sam Demo', meLabel = 'Sam';
    const date = '2026-12-16', y = 2026, mo = 12, dayN = 16, daysInMonth = 31;
    const cfg = {}, std = {}, goal = 30, units = 15.5, needCalls = 1, SF_DAYS = 7;
    const days = [{ day: '2026-12-14', row: { points: 0 } }, { day: '2026-12-15', row: { points: 1 } }];
    const pointsForDay = r => r;
    const pickDay = null;
    ${block('  const offMine =', '  // The line, small:')}
    ${block('  const holidays = new Set(((cfg', '  const paceLabel =')}
    ${block('  const daysClean =', '  const iAmUp =')}
    return { expected: Number(expectedNow.toFixed(2)), paceState, points, daysClean,
      pointStrip: week.find(w => w.k === '2026-12-15').state,
      calendar: [...calendarOff].sort() };
  `);
  const boardOff = [];
  const date = '2026-12-16', monthKey = '2026-12';
  const want = ownReadKey({ ...who, month: monthKey });
  const read = (status, body) => readOwnMonth({ ...who, month: monthKey,
    request: async () => ({ status, body, ok: status === 200 }) });
  const view = snapshot => {
    const inputs = { ...who, snapshot, legacyOff: boardOff };
    return { ...result(ownDaysOff({ ...inputs, month: monthKey }), { 'sam demo': boardOff }, boardOff),
      card: offTodayFor({ ...inputs, date }) };
  };
  const baseline = { expected: 15.48, paceState: 'on', points: 1, daysClean: 0, pointStrip: 'bad' };
  assert.deepEqual(view(null), { ...baseline, calendar: [], card: false });
  const future = ['20', '21', '22', '23', '24'].map(n => monthKey + '-' + n);
  assert.deepEqual(view(await read(200, month(4, future.map(d => day(d, 'off'))))),
    { ...baseline, calendar: future, card: false });
  const offDates = ['2026-12-15', date, ...future];
  const posted = month(5, offDates.map(d => day(d, 'off')));
  const open = await read(200, posted);
  const showing = { ...baseline, calendar: offDates, card: true };
  assert.deepEqual(view(open), showing);
  assert.deepEqual(view(keepOwnSnapshot(open, await read(503), want)), showing);

  let release;
  const delayed = readOwnMonth({ ...who, month: monthKey, request: () => new Promise(resolve => { release = resolve; }) });
  const withdrawn = keepOwnSnapshot(open, await read(403), want);
  const fallback = { ...baseline, calendar: [], card: false };
  assert.deepEqual(view(withdrawn), fallback);
  release({ status: 200, ok: true, body: posted });
  assert.deepEqual(view(keepOwnSnapshot(withdrawn, await delayed, want)), fallback);

  const noPublish = result(undefined, { 'sam demo': ['2026-12-22'] }, ['2026-12-22']);
  assert.deepEqual(noPublish.calendar, ['2026-12-22'], 'older callers retain legacy days');
});

// Rolling the Scheduler back while a salesperson's phone is open. The server saying no (401
// or 403) clears the published days the phone was showing, so the board's days off take over
// without a reload. An outage keeps them, and a slow reply from before the rollback can't
// bring them back.
test('a rollback reaches an open phone: a refusal clears, an outage keeps, a late reply stays out', async () => {
  const wanted = ownReadKey({ ...who, month: '2026-12' });
  const answer = (status, json) => ownMonthRequest({ getToken: async () => 'tok', fetchImpl: async () => ({ ok: status === 200, status, json: async () => json }) });
  const read = (request) => readOwnMonth({ ...who, month: '2026-12', request });
  const open = await read(answer(200, published));
  assert.equal(off('2026-12-16', open), false, 'the phone shows the published working day');
  for (const status of [401, 403]) {
    const after = keepOwnSnapshot(open, await read(answer(status, { error: 'forbidden' })), wanted);
    assert.equal(after.own, null);
    assert.equal(off('2026-12-16', after), true, status + ' hands the day back to the board');
  }
  for (const request of [answer(503, { error: 'storage-unavailable' }), answer(503, { error: 'storage-not-configured' }), async () => { throw new Error('offline'); }]) {
    assert.equal(keepOwnSnapshot(open, await read(request), wanted), open, 'an outage keeps the last publish');
  }
  let release;
  const slow = read(async () => { await new Promise((r) => (release = r)); return { ok: true, status: 200, body: published }; });
  const refused = keepOwnSnapshot(open, await read(answer(403, { error: 'forbidden' })), wanted);
  release();
  const late = keepOwnSnapshot(refused, await slow, wanted);
  assert.equal(late, refused, 'a reply asked for before the refusal is dropped');
  assert.equal(off('2026-12-16', late), true);
  const back = keepOwnSnapshot(late, await read(answer(200, published)), wanted);
  assert.equal(off('2026-12-16', back), false, 'a newer read after access returns shows the publish again');
});

// A pilot shutoff is the store's publication scope switched off. The gateway
// already refuses the own read then, and the endpoint answers 403, which the
// phone treats as a refusal and drops the schedule. A storage failure stays a
// 503, which the phone treats as an outage and keeps the last good schedule.
test('a store switched off answers 403 to the phone; a storage failure stays 503', async () => {
  const { createPublicationV2 } = await import('../api/_scheduler-publication-v2.mjs');
  const { createManualSchedulerHandler } = await import('../api/scheduler-manual.mjs');
  const actorId = '00000000-0000-4000-8000-000000000001';
  const respond = () => { const r = { headers: {}, setHeader(k, v) { r.headers[k] = v; }, status(s) { r.code = s; return r; }, json(b) { r.body = b; return r; } }; return r; };
  const answerFor = async rpcAnswer => {
    const publication = createPublicationV2({ enabled: true, identity: { verifyToken: async () => ({ id: actorId }) },
      transport: { capabilities: { 'scheduler-publication/2': true }, rpc: rpcAnswer }, capturedContextFor: async () => null });
    const h = createManualSchedulerHandler({ enabled: true, identity: { verifyToken: async () => ({ id: actorId }), profileOf: async () => null },
      draftHandler: async () => {}, publication, capture: { capture: async () => ({}) }, grantFor: async () => false, now: () => '2026-12-17T00:00:00Z' });
    const out = respond();
    await h({ method: 'POST', headers: { authorization: 'Bearer synthetic-token' }, query: {}, body: { action: 'own', storeId: 'fictional-north', month: '2026-12' } }, out);
    return out;
  };
  const off = await answerFor(async () => ({ error: { message: 'scheduler:forbidden' } }));
  assert.equal(off.code, 403);
  assert.deepEqual(off.body, { error: 'forbidden' });
  const down = await answerFor(async () => { throw Error('connection refused'); });
  assert.equal(down.code, 503);
  assert.deepEqual(down.body, { error: 'storage-unavailable' });
  // The phone side of the same two answers.
  const shown = { key: ownReadKey({ ...who, month: '2026-12' }), own: published, seq: 1 };
  const read = async r => keepOwnSnapshot(shown, await readOwnMonth({ ...who, month: '2026-12', request: async () => r }), shown.key);
  assert.equal((await read({ ok: false, status: off.code })).own, null);
  assert.equal((await read({ ok: false, status: down.code })).own, published);
});
