import test from "node:test";
import assert from "node:assert/strict";
import { monthCells, reportDay, weekDates, weekStart } from "../src/sales-home-week.mjs";

test("the seven-day week includes today, including across December and January", () => {
  assert.equal(weekStart("2027-01-01"), "2026-12-27");
  assert.deepEqual(weekDates(weekStart("2027-01-01")), ["2026-12-27","2026-12-28","2026-12-29","2026-12-30","2026-12-31","2027-01-01","2027-01-02"]);
  assert.equal(weekStart("2026-12-20"), "2026-12-20");
});
test("month dates retain calendar columns through leap years and DST", () => {
  const feb = monthCells("2028-02-29");
  assert.equal(feb.indexOf("2028-02-01"), 2);
  assert.equal(feb.at(-1), "2028-02-29");
  assert.deepEqual(weekDates("2026-03-08"), ["2026-03-08","2026-03-09","2026-03-10","2026-03-11","2026-03-12","2026-03-13","2026-03-14"]);
});
test("explicit day off, no report, reported zero, and half credits stay distinct", () => {
  const day = { key:"2026-12-18",today:"2026-12-19" };
  assert.equal(reportDay({...day,off:true}),"off");
  assert.equal(reportDay(day),"no-report");
  assert.equal(reportDay({...day,row:{units:0}}),"reported");
  assert.equal(reportDay({...day,row:{units:0.5}}),"reported");
  assert.equal(reportDay({...day,key:"2026-12-20"}),"unknown");
});
