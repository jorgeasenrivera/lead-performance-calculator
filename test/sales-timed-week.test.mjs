import test from "node:test";
import assert from "node:assert/strict";
import {shiftTime,timedWeekDates,timedWeekModel} from "../src/sales-timed-week.mjs";

const date="2026-12-29";
const row=(date,status,intervals=[])=>({date,status,intervals});
test("Sunday through Saturday, even across the year boundary",()=>{
  assert.deepEqual(timedWeekDates(date),["2026-12-27","2026-12-28","2026-12-29","2026-12-30","2026-12-31","2027-01-01","2027-01-02"]);
  assert.deepEqual(timedWeekDates("2026-02-30"),[]);
  assert.deepEqual(timedWeekDates(undefined),[]);
});
test("exact minute shifts and split shifts stay intact; don't guess missing shifts",()=>{
  const {days}=timedWeekModel(date,[
    row("2026-12-27","off"),row(date,"working",[[655,1135]]),
    row("2026-12-31","working",[[540,780],[840,1020]]),
    row("2027-01-01","closed"), row("2027-01-02","unknown"),
  ]);
  assert.deepEqual(days.map(x=>x.status),["off","missing","working","missing","working","closed","missing"]);
  assert.deepEqual(days[2].times,[[655,1135]]);
  assert.deepEqual(days[4].times,[[540,780],[840,1020]]);
  assert.deepEqual(days[2].times[0].map(shiftTime),["10:55 AM","6:55 PM"]);
});
test("bad, overlapping, contradictory and duplicate entries do not render shifts",()=>{
  for (const intervals of [[[640,600]],[[655,1135],[800,1180]],[[655.5,1135]],[[-1,60]],[[655,1441]],null]) {
    assert.equal(timedWeekModel(date,[row(date,"working",intervals)]).days[2].status,"missing");
  }
  assert.equal(timedWeekModel(date,[row(date,"off",[[655,1135]])]).days[2].status,"missing");
  assert.equal(timedWeekModel(date,[row(date,"off"),row(date,"working",[[655,1135]])]).days[2].status,"missing");
});
test("the axis expands for early or late shifts, and other weeks cannot extend it",()=>{
  const view=timedWeekModel(date,[row(date,"working",[[365,1399]]),row("2027-01-03","working",[[0,1440]])]);
  assert.equal(view.first,360);
  assert.equal(view.last,1440);
  assert.equal(shiftTime(1440),"12:00 AM");
});
test("withdrawing the published inputs clears the week without substituting store hours",()=>{
  assert.equal(timedWeekModel(date,[row(date,"working",[[655,1135]])]).days[2].status,"working");
  assert.ok(timedWeekModel(date,null).days.every(x=>x.status==="missing"&&!x.times.length));
});
