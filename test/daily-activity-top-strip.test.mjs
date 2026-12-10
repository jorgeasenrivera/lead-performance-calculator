import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectedDayActivitySummary } from '../src/daily-activity-top-strip.mjs';

const dailyActivityTopStrip = (input) => selectedDayActivitySummary(input).totals;
const roster = (...entries) => entries.map(([id, activityKey]) => ({ id, activityKey }));
const eligible = roster(['a','avery'], ['b','blake']);
const blank = { calls: null, video: null, apptScheduled: null };

const cases = [
  {
    title: 'no report row is not zero',
    input: { eligibleRoster: eligible, selectedDayRecords: {} },
    expected: blank,
  },
  {
    title: 'explicit zero in each field survives even without other rows; outreach is opt-in',
    input: { eligibleRoster: eligible, selectedDayRecords: { avery: { calls: 0, video: 0, apptScheduled: 0, text: 9 } } },
    expected: { calls: 0, video: 0, apptScheduled: 0 },
  },
  {
    title: 'finite exact fields only; no aliases, stale dates, MTD, or grading fallback',
    input: { eligibleRoster: eligible, outreach: true, selectedDayRecords: {
      avery: { calls: '12', text: NaN, video: Infinity, apptScheduled: null, apptCreated: 8,
        videos: 5, set: 9, hasData: true },
      blake: { calls: 3, text: 0, video: 0, apptScheduled: 2, off: true, qual: false },
      service: { calls: 99, text: 99, video: 99, apptScheduled: 99 },
      '2026-12-09': { avery: { calls: 999 } },
      otherStore: { avery: { calls: 999 } },
    } },
    expected: { calls: 3, text: 0, video: 0, apptScheduled: 2 },
  },
  {
    title: 'selected report rows only, not search or qualification, and partial metrics sum independently',
    input: { eligibleRoster: eligible, outreach: true,
      query: 'avery', rows: [{ id: 'a' }], grading: { active: ['a'] }, otherDay: { avery: { calls: 500 } },
      selectedDayRecords: {
        avery: { calls: 3, text: 6, video: 0, apptScheduled: 1 },
        blake: { calls: 7, video: 4, apptScheduled: 2, off: true, qualified: false },
      } },
    expected: { calls: 10, text: 6, video: 4, apptScheduled: 3 },
  },
  {
    title: 'roster duplicates and shared import keys never count a row twice',
    input: {
      eligibleRoster: roster(['a','avery'], ['a','avery'], ['b','avery'], ['c','blake']),
      selectedDayRecords: { avery: { calls: 3 }, blake: { calls: 5 } },
    },
    expected: { ...blank, calls: 8 },
  },
  {
    title: 'conflicting record keys for one ID do not pick a winner',
    input: {
      eligibleRoster: roster(['a','avery'], ['a','otherName'], ['b','blake']),
      selectedDayRecords: { avery: { calls: 3 }, otherName: { calls: 5 }, blake: { video: 2 } },
    },
    expected: { ...blank, video: 2 },
  },
  {
    title: 'inherited data or metric fields never count',
    input: { eligibleRoster: eligible, outreach: true, selectedDayRecords: Object.assign(
      Object.create({ avery: { calls: 100, video: 100 } }),
      { blake: Object.assign(Object.create({ video: 200 }), { calls: 1 }) },
    ) },
    expected: { calls: 1, text: null, video: null, apptScheduled: null },
  },
  {
    title: 'empty eligible set and invalid inputs fail to unknown, with Texts if enabled',
    input: { eligibleRoster: null, outreach: true, selectedDayRecords: [] },
    expected: { calls: null, text: null, video: null, apptScheduled: null },
  },
];

for (const { title, input, expected } of cases) {
  test(title, () => assert.deepEqual(dailyActivityTopStrip(input), expected));
}

test('caller-selected day/store isolation with the same roster in multiple rows', () => {
  const stores = {
    a: { '2026-12-10': { avery: { calls: 1 }, blake: { calls: 2 } }, '2026-12-09': { avery: { calls: 100 } } },
    b: { '2026-12-10': { avery: { calls: 8 } } },
  };
  const select = (store, day) => dailyActivityTopStrip({
    eligibleRoster: eligible, selectedDayRecords: stores[store]?.[day],
  }).calls;
  assert.equal(select('a','2026-12-10'),3);
  assert.equal(select('a','2026-12-09'),100);
  assert.equal(select('b','2026-12-10'),8);
  assert.equal(select('b','2026-12-09'),null);
});

test('reported count tracks genuine observations, not RockEd, timestamps or attendance', () => {
  const selectedDayRecords = {
    avery: { tasksPosted: 0, forcedOff: true },
    blake: { qual: true, uploadedAt: '2026-12-10T13:00:00Z' },
    other: { calls: 500 },
  };
  assert.deepEqual(selectedDayActivitySummary({ eligibleRoster: eligible, selectedDayRecords }),
    { totals: blank, reported: 1, eligible: 2 });
});
