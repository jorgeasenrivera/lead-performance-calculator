import { test } from "node:test";
import assert from "node:assert";
import { freshShort, freshText, lastUpload, staleDays } from "../src/report-freshness.mjs";

const now = new Date("2027-01-05T18:00:00Z");
const up = (type, t, more = {}) => ({ id: type + t, type, t, ...more });
const both = (t, more) => [up("appointment", t, more), up("video", t, more)];

test("both reports read as one line with one time, in the store's own clock", () => {
  assert.equal(freshText({ importLog: both("2027-01-05T13:12:00Z") }, now), "Appointment and Video updated today 8:12 AM");
  assert.equal(freshText({ importLog: both("2027-01-04T13:12:00Z") }, now), "Appointment and Video updated yesterday 8:12 AM");
  // 11 PM on the 4th at the store is already the 5th in UTC.
  assert.equal(freshShort({ importLog: both("2027-01-05T04:00:00Z") }, now), "Updated yesterday 11:00 PM");
});

test("one behind the other says each, and none says so plainly", () => {
  const log = [up("appointment", "2027-01-05T13:12:00Z"), up("video", "2027-01-03T13:12:00Z")];
  assert.match(freshText({ importLog: log }, now), /^Appointment updated today 8:12 AM · Video updated Sun, Jan 3, 8:12 AM$/);
  assert.equal(staleDays({ importLog: log }, now), 2);
  assert.equal(freshText({}, now), "No Appointment or Video figures yet this month");
  assert.equal(staleDays({}, now), null);
});

test("an upload that was undone, or that went to last month, is not this month's news", () => {
  const log = [up("group-undo", "2027-01-05T14:00:00Z", { group: "g2" }), ...both("2027-01-05T13:00:00Z", { group: "g2", month: "2027-01" }),
    ...both("2027-01-02T13:00:00Z", { group: "g1", month: "2026-12" }), ...both("2027-01-04T13:00:00Z", { group: "g0", month: "2027-01" })];
  assert.equal(lastUpload({ importLog: log }, "video", now).group, "g0");
});

test("another store's file, dropped here by mistake, is not an update", () => {
  const log = [up("video", "2027-01-05T15:00:00Z", { count: 0 }), up("video", "2027-01-04T13:12:00Z", { count: 9 })];
  assert.equal(lastUpload({ importLog: log }, "video", now).count, 9);
  // The group file's own zero is a store with no appointments yet.
  assert.equal(lastUpload({ importLog: [up("appointment", "2027-01-05T13:12:00Z", { count: 0, group: "g", month: "2027-01" })] }, "appointment", now).group, "g");
});
