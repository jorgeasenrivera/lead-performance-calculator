import { test } from "node:test";
import assert from "node:assert/strict";
import { calendarDay } from "../src/sales-calendar-day.mjs";

const key = "2026-12-29";
function answer({ status, intervals = [], revision = 1, legacy = false, fallback = false, row, today = key } = {}) {
  const publishedDays = status ? [{ date:key, status, intervals }] : [];
  const read = { snapshots: { "2026-12": { own: { revision } } } };
  return calendarDay(key, today, { [key]:row }, { publishedDays, read },
    legacy ? [key] : [], new Set(fallback ? [key] : []));
}

test("A published absence differs from unknown, unentered, malformed and unpublished", () => {
  assert.equal(answer().shift, "Not on published schedule");
  for (const status of ["unknown","unentered","working"]) {
    assert.equal(answer({ status }).shift, "No shift data");
  }
  assert.equal(answer({ status:"working", intervals:[[540,480]] }).shift, "No shift data");
  assert.equal(answer({ revision:0 }).shift, "No shift data");
  assert.equal(answer({ today:"2026-12-28" }).report, "unknown");
  assert.equal(answer().report, "no-report");
});

test("Known statuses and legacy days off do not invent hours", () => {
  for (const [status, label] of Object.entries({ off:"Day off", vacation:"Vacation", closed:"Store closed", unavailable:"Unavailable" })) {
    assert.equal(answer({ status }).shift, label);
    assert.deepEqual(answer({ status }).times, []);
  }
  assert.equal(answer({ status:"unknown", legacy:true }).shift, "Day off");
  assert.equal(answer({ fallback:true }).shift, "Not on published schedule");
  assert.equal(calendarDay(key,key,{}, { publishedDays:[], read:null },[],new Set([key])).shift, "Day off");
});

test("An early split shift wins over legacy off and preserves exact daily activity", () => {
  const intervals = [[305,540],[655,1135]];
  const row = { units:0, calls:0, video:3 };
  const item = answer({ status:"working", intervals, legacy:true, row });
  assert.deepEqual(item.times, intervals);
  assert.equal(item.shift, "5:05 AM – 9:00 AM · 10:55 AM – 6:55 PM ET");
  assert.equal(item.report, "reported");
  assert.equal(item.row, row);
});
