/* The three video rings print the store's rate, not progress to goal. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { videoTotalsOf, videoRing } from "../api/_video-totals.mjs";

/* The layout DriveCentric exports, cut to the columns that matter. Every
   section repeats the same column names, which is the trap. */
const VIDEO = [
  ["", "BH Lead", "", "", "", "Engaged", "", "", "", "Appointment", "", ""],
  ["User", "Opps", "Personalized Video", "Personalized Video %", "Canned Video",
    "Opps", "Personalized Video", "Personalized Video %", "Canned Video",
    "Opps", "Personalized Video", "Personalized Video %"],
  ["A", "10", "9", "0.9", "1", "10", "5", "0.5", "0", "4", "4", "1"],
  ["B", "90", "18", "0.2", "0", "1,190", "115", "0.0966", "2", "6", "0", "0"],
  ["C", "0", "0", "-", "0", "0", "0", "-", "0", "0", "0", "-"],
];
const APPT = [
  ["", "Appt Data", "", "Appt Video", ""],
  ["User", "Total Created", "Total Scheduled", "Video Day of Appt", "Video Day of Appt %"],
  ["A", "8", "4", "4", "1"],
  ["B", "2", "36", "9", "0.25"],
];

test("each ring adds up its own section of the report", () => {
  assert.deepEqual(videoTotalsOf(VIDEO, "video"), {
    bhVideoPct: { videos: 27, of: 100 },
    engagedVideoPct: { videos: 120, of: 1200 },
  });
  assert.deepEqual(videoTotalsOf(APPT, "appointment"), { apptVideoDayPct: { videos: 13, of: 40 } });
});

test("a printed total row is not counted a second time", () => {
  const more = [...APPT, ["Total", "10", "40", "13", "0.325"]];
  assert.deepEqual(videoTotalsOf(more, "appointment"), { apptVideoDayPct: { videos: 13, of: 40 } });
});

test("any other report, or a file missing a column, leaves the totals alone", () => {
  assert.equal(videoTotalsOf(VIDEO, "activity"), null);
  assert.equal(videoTotalsOf([["", ""], ["User", "Total Scheduled"], ["A", "4"]], "appointment"), null);
  assert.equal(videoTotalsOf([], "video"), null);
});

test("the ring is the store's rate, not the average progress to goal", () => {
  const M = { videoTotals: videoTotalsOf(VIDEO, "video") };
  const people = [{ got: 0.5, min: 40 }, { got: 0.0966, min: 40 }];
  const ring = videoRing(M, "engagedVideoPct", people);
  // The old figure for these two was (1 + 0.24) / 2, which printed 62%.
  assert.equal(Math.round(ring.rate * 100), 10);
  assert.equal(ring.goal, 40);
  assert.ok(ring.ratio < 0.6);
});

test("a month from before the counts were kept shows the people's average rate", () => {
  const ring = videoRing({}, "bhVideoPct", [{ got: 0.9, min: 40 }, { got: 0.2, min: 40 }, { got: null, min: 50 }]);
  assert.equal(Math.round(ring.rate * 100), 37);
  assert.equal(ring.goal, 40);
});

test("nobody graded means no ring", () => {
  assert.equal(videoRing({}, "bhVideoPct", []), null);
});
