import assert from "node:assert/strict";
import { test } from "node:test";
import { videoTotalsOf, videoRing, videoFilenameCoverage, videoCoverageUpdates } from "../api/_video-totals.mjs";
import { reconcileMonths } from "../api/_month-intent.mjs";

const band = ["", "BH Lead", "", "Engaged", "", "Appointment", ""];
const header = ["User", "Opps", "Personalized Video", "Opps", "Personalized Video", "Opps", "Personalized Video"];
const video = rows => videoTotalsOf([band, header, ...rows], "video");
const appt = rows => videoTotalsOf([
  ["", "Appt Data", "Appt Video"], ["User", "Total Scheduled", "Video Day of Appt"], ...rows,
], "appointment");

const coverage = { from: "2026-12-01", through: "2026-12-30" };
const covered = totals => Object.fromEntries(Object.entries(totals).map(([metric, pair]) =>
  [metric, pair && { ...pair, ...coverage }]));

test("report counts are weighted, scoped to their sections and include unlinked report rows", () => {
  const totals = {
    ...video([["A", "33", "12", "45", "6"], ["Unlinked", "684", "400", "1,400", "400"],
      header, ["Team total", "33", "12", "45", "6"], ["Grand Total", "717", "412", "1,445", "406"]]),
    ...appt([["A", "3", "1"], ["Unlinked", "400", "216"], ["Total", "403", "217"]]),
  };
  const cases = [
    ["apptVideoDayPct", 217, 403, 54],
    ["bhVideoPct", 412, 717, 57],
    ["engagedVideoPct", 406, 1445, 28],
  ];
  for (const [metric, videos, of, percentage] of cases) {
    assert.deepEqual(totals[metric], { videos, of }, metric);
    const ring = videoRing({ videoTotals: covered(totals) }, metric, [40, 60, 40, 60, 0]);
    assert.equal(ring.rate, videos / of, metric);
    assert.equal(Math.round(100 * ring.rate), percentage, metric);
    assert.equal(ring.goal, 40);
    assert.equal(ring.ratio, ring.rate / 0.4);
  }
  assert.equal(videoRing({ videoTotals: covered(totals) }, "bhVideoPct", []).rate, 412 / 717);
});

test("missing or malformed columns and counts cannot become zero or borrow another section", () => {
  for (const malformed of ["", null, "-", "-1", "1.3", "1a", "12%", "32,1", "9,007,199,254,740,992"]) {
    assert.equal(video([["A", "10", malformed, "11", "0"], ["Total", "10", "0", "11", "0"]]).bhVideoPct, null);
  }
  assert.equal(video([["A", "10", "11", "11", "0"]]).bhVideoPct, null);
  const missing = [...header]; missing[2] = "Canned Video";
  assert.deepEqual(videoTotalsOf([band, missing, ["A", "10", "2", "80", "30"], ["Total", "10", "2", "80", "30"]], "video"),
    { bhVideoPct: null, engagedVideoPct: { videos: 30, of: 80 } });
  assert.equal(videoTotalsOf([band, header], "activity"), null);
  assert.equal(videoTotalsOf([band, header], "video").bhVideoPct, null);
});

test("zero opportunities, unknown denominators and true zero rates stay distinct", () => {
  assert.deepEqual(video([["A", "0", "0", "2", "0"], ["Total", "0", "0", "2", "0"]]), {
    bhVideoPct: { videos: 0, of: 0 }, engagedVideoPct: { videos: 0, of: 2 },
  });
  assert.equal(videoRing({ videoTotals: covered(video([["A", "0", "0", "0", "0"], ["Total", "0", "0", "0", "0"]])) }, "bhVideoPct", [40]).rate, null);
  assert.equal(videoRing({ videoTotals: covered(appt([["A", "2", "0"], ["Total", "2", "0"]])) }, "apptVideoDayPct", [40]).rate, 0);
  assert.equal(videoRing({}, "bhVideoPct", [40]).rate, null);
});

test("browser compare-and-swap keeps each pair atomic and preserves separate month and metrics", () => {
  const state = { __storeId: "fictional", months: { "2026-12": { videoTotals: video([["A", "10", "4", "40", "24"], ["Total", "10", "4", "40", "24"]]) },
    "2027-01": { videoTotals: video([["A", "20", "5", "25", "6"], ["Total", "20", "5", "25", "6"]]) } } };
  const base = () => structuredClone(state);
  const metric = state => state.months["2026-12"].videoTotals.bhVideoPct;
  const local = base(); metric(local).videos = 5;
  const server = base(); metric(server).of = 20;
  assert.throws(() => reconcileMonths(base(), local, server), { code: "MONTH_IMPORT_CONFLICT" });
  assert.throws(() => reconcileMonths(base(), base(), server, [["2026-12", "videoTotals", "bhVideoPct"]]),
    { code: "MONTH_IMPORT_CONFLICT" });
  assert.throws(() => reconcileMonths(base(), local, { ...server, __storeId: "other" }), { code: "MONTH_IMPORT_CONFLICT" });
  const separate = base(); separate.months["2026-12"].videoTotals.engagedVideoPct = null;
  const merged = reconcileMonths(base(), local, separate);
  assert.deepEqual(merged["2026-12"].videoTotals, { bhVideoPct: { videos: 5, of: 10 }, engagedVideoPct: null });
  assert.deepEqual(merged["2027-01"], state.months["2027-01"]);
  assert.deepEqual(reconcileMonths(base(), local, local), local.months);
});

test("a skipped report cannot reassert stale totals over a concurrent accepted import", () => {
  const baseline = { __storeId: "fictional", months: { "2026-12": { videoTotals: {
    bhVideoPct: { videos: 8, of: 10, ...coverage },
  } } } };
  const current = structuredClone(baseline);
  const intended = structuredClone(baseline);
  current.months["2026-12"].videoTotals.bhVideoPct = { videos: 0, of: 10, ...coverage, through: "2026-12-31" };
  intended.months["2026-12"].stats = { "fictional associate": { bhVideoPct: 1 } };
  const merged = reconcileMonths(baseline, intended, current);
  assert.deepEqual(merged["2026-12"].videoTotals, current.months["2026-12"].videoTotals);
  assert.deepEqual(merged["2026-12"].stats, intended.months["2026-12"].stats);
  intended.months["2026-12"].videoTotals.bhVideoPct = { videos: 6, of: 10, ...coverage, through: "2026-12-31" };
  assert.throws(() => reconcileMonths(baseline, intended, current, [["2026-12", "videoTotals", "bhVideoPct"]]),
    { code: "MONTH_IMPORT_CONFLICT" });
});

test("unequal opportunities and missing row coverage cannot become an exact roster mean", () => {
  const known = [["A", "1", "1", "0", "0"], ["B", "9", "0", "0", "0"], ["Total", "10", "1", "0", "0"]];
  assert.equal(videoRing({ videoTotals: covered(video(known)) }, "bhVideoPct", [40, 40, 40]).rate, 0.1);
  const incomplete = video([...known, ["C", "", "", "0", "0"]]);
  assert.equal(videoRing({ videoTotals: covered(incomplete) }, "bhVideoPct", [40, 40, 40]).rate, null);
  assert.equal(appt([["A", "2", "1"], ["Total", "2", "1"]]).apptVideoDayPct.of, 2);
  assert.equal(videoTotalsOf([["", "Appt Data", "Appt Video"],
    ["User", "Total Show", "Video Day of Appt"], ["A", "2", "1"]], "appointment").apptVideoDayPct, null);
});

test("a partial detail set or duplicate identity cannot certify the rate, and rows alone can", () => {
  assert.equal(video([["A", "3", "1", "5", "4"], ["Grand Total", "717", "412", "5", "4"]]).bhVideoPct, null);
  assert.deepEqual(video([["A", "3", "1", "5", "4"]]).bhVideoPct, { videos: 1, of: 3 });
  assert.equal(video([["A", "3", "1", "5", "4"], [" a ", "3", "1", "5", "4"],
    ["Grand Total", "6", "2", "10", "8"]]).bhVideoPct, null);
  assert.deepEqual(video([["A", "3", "1", "5", "4"], ["Team A subtotal", "3", "1", "5", "4"]]).bhVideoPct, { videos: 1, of: 3 });
});

test("only a single explicit, valid, ordered MTD range qualifies", () => {
  for (const name of ["video-2026-12-01_to_2026-12-30.csv", "video-2026-12-01-2026-12-30.csv"]) {
    assert.deepEqual(videoFilenameCoverage(name), coverage, name);
  }
  for (const name of ["video.csv", "video-2026-12.csv", "video-2026-12-30.csv",
    "video-2026-12-10-2026-12-11.csv", "video-2026-12-31-2026-12-01.csv",
    "video-2026-12-01-2027-01-02.csv", "video-2026-02-01-2026-02-30.csv",
    "video-2026-12-1_2026-12-30.csv", "video-2026-11-2026-12-01-2026-12-30.csv",
    "video-2026-12-01-2026-12-30-2026-12-31.csv", "video-2026-12-01-2026-12-30-copy.csv"]) {
    assert.equal(videoFilenameCoverage(name), null, name);
  }
  assert.deepEqual(videoFilenameCoverage("video-2028-02-01_to_2028-02-29.csv"),
    { from: "2028-02-01", through: "2028-02-29" });
});

test("only newer reconciled same-month observations replace qualified totals", () => {
  const rows = count => [band, header, ["A", "10", count, "10", count], ["Grand Total", "10", count, "10", count]];
  const update = (saved, count, days = "2026-12-01-2026-12-30", month = "2026-12", today = "2026-12-31") =>
    videoCoverageUpdates(saved, rows(count), "video", `video-${days}.csv`, month, today);
  const first = update({}, "8");
  assert.deepEqual(first.bhVideoPct, { videos: 8, of: 10, ...coverage });
  for (const days of ["2026-12-30", "2026-12-10-2026-12-11", "2026-12-31-2026-12-01", "2026-12-01-2026-12-20",
    "2026-12-01-2026-12-30", "2026-12-01-2027-01-01"]) assert.deepEqual(update(first, "1", days), {}, days);
  assert.deepEqual(update(first, "8"), {}, "an exact replay does not reassert a write");
  assert.deepEqual(update(first, "", "2026-12-01-2026-12-31"), {}, "malformed newer counts cannot clear");
  assert.deepEqual(update(first, "1", undefined, "2026-11"), {}, "manual month mismatch");
  assert.deepEqual(update(first, "1", "2026-12-01-2026-12-31", "2026-12", "2026-12-30"), {}, "future coverage");
  assert.deepEqual(update(first, "0", "2026-12-01-2026-12-31").bhVideoPct,
    { videos: 0, of: 10, from: "2026-12-01", through: "2026-12-31" });
  assert.equal(videoRing({ videoTotals: { bhVideoPct: { videos: 8, of: 10 } } }, "bhVideoPct", [50]).rate, null);
});

test("appointment totals require unique, independently bounded qualifying sections", () => {
  const data = ["User", "Appt Data", "Appt Video"];
  const headings = ["User", "Total Scheduled", "Video Day of Appt"];
  const details = ["A", "3", "1"];
  const grand = ["Grand Total", "3", "1"];
  assert.deepEqual(videoTotalsOf([data, headings, details, grand], "appointment").apptVideoDayPct,
    { videos: 1, of: 3 });
  assert.equal(videoTotalsOf([["User", "Appt Data", "Unrelated", "Appt Video"],
    ["User", "Total Show", "Total Scheduled", "Video Day of Appt"],
    ["A", "2", "3", "1"], ["Grand Total", "2", "3", "1"]], "appointment").apptVideoDayPct, null);
  assert.equal(videoTotalsOf([[...data, "Appt Video"],
    [...headings, "Video Day of Appt"], [...details, "1"], [...grand, "1"]], "appointment").apptVideoDayPct, null);
  assert.equal(videoTotalsOf([[...data, "Appt Data"], [...headings, "Total Scheduled"],
    [...details, "3"], [...grand, "3"]], "appointment").apptVideoDayPct, null);
  assert.equal(videoTotalsOf([["User", "BH Lead", "", "Engaged", "", "Engaged", ""],
    ["User", "Opps", "Personalized Video", "Opps", "Personalized Video", "Opps", "Personalized Video"],
    ["A", "3", "1", "4", "2", "6", "3"], ["Grand Total", "3", "1", "4", "2", "6", "3"]], "video").engagedVideoPct, null);
});

test("each ring prefers qualified coverage and falls back to valid linked associate rates", () => {
  const names = ["A", " a ", "B", "C", "D", "E"];
  const december = {
    stats: {
      a: { apptVideoDayPct: 0.9, bhVideoPct: 0, engagedVideoPct: null },
      b: { apptVideoDayPct: 0.8, bhVideoPct: 0.6, engagedVideoPct: "0.8" },
      c: { bhVideoPct: null, engagedVideoPct: -1 },
      d: { bhVideoPct: Infinity, engagedVideoPct: 1.1 },
      e: { bhVideoPct: "0.9", engagedVideoPct: NaN },
      unlinked: { bhVideoPct: 1, engagedVideoPct: 1 },
    },
    videoTotals: covered({ apptVideoDayPct: { videos: 0, of: 10 }, bhVideoPct: { videos: 0, of: 0 } }),
  };
  assert.deepEqual(videoRing(december, "apptVideoDayPct", [40], names, "2026-12"),
    { rate: 0, source: "Store report", goal: 40, ratio: 0 });
  const bhAverage = videoRing(december, "bhVideoPct", [40], names, "2026-12");
  assert.equal(bhAverage.rate, 0.3);
  assert.equal(bhAverage.source, "Associate average");
  assert.equal(bhAverage.ratio, 0.3 / 0.4);
  assert.deepEqual(videoRing(december, "engagedVideoPct", [40], names, "2026-12"),
    { rate: null, source: "No report", goal: 40, ratio: null });

  const january = {
    stats: { a: { bhVideoPct: 0 } },
    videoTotals: covered({ bhVideoPct: { videos: 9, of: 10 } }),
  };
  assert.equal(videoRing(january, "bhVideoPct", [], names, "2027-01").source, "Associate average");
  assert.equal(videoRing(january, "bhVideoPct", [], names, "2027-01").rate, 0);
  january.videoTotals.bhVideoPct = { videos: 1, of: 4, from: "2027-01-01", through: "2027-01-05" };
  assert.equal(videoRing(january, "bhVideoPct", [], names, "2027-01").source, "Store report");
  assert.equal(videoRing(january, "bhVideoPct", [], names, "2027-01").rate, 0.25);
  assert.equal(videoRing(december, "bhVideoPct", [], names, "2026-12").rate, 0.3);
});

/* The shape DriveCentric sends: no total row, and one date in the name. */
test("a Standard export qualifies for the month it is imported into", () => {
  const rows = count => [band, header, ["A", "10", count, "10", "4"], ["B", "0", "0", "0", "0"]];
  const update = (name, count = "8", saved = {}, month = "2026-12", today = "2026-12-31") =>
    videoCoverageUpdates(saved, rows(count), "video", name, month, today).bhVideoPct;
  const first = update("Standard-Video 2026-12-30 (1).csv");
  assert.deepEqual(first, { videos: 8, of: 10, from: "2026-12-01", through: "2026-12-30", exported: "2026-12-30" });
  const saved = { bhVideoPct: first };
  assert.equal(videoRing({ stats: { a: { videoUpdated: "2026-12-30" } }, videoTotals: saved }, "bhVideoPct", [40]).source, "Store report");
  assert.equal(update("Standard-Video 2026-12-30 (2).csv", "7", saved).videos, 7, "the same day again is a correction");
  assert.equal(update("Standard-Video 2026-12-29.csv", "1", saved), undefined, "an older pull is not");
  assert.equal(update("Standard-Video 2027-01-02.csv", "9", saved, "2026-12", "2027-01-02").through, "2026-12-31", "a finished month pulled in January");
  assert.equal(update("Standard-Video 2026-12-31.csv", "9", {}, "2027-01", "2027-01-02"), undefined, "an old file in a new month");
  assert.equal(update("Standard-Video 2027-01-02.csv"), undefined, "a date that has not happened");
  assert.deepEqual(videoFilenameCoverage("Standard-Appointment 2026-12-30.csv", "2026-12"),
    { from: "2026-12-01", through: "2026-12-30", exported: "2026-12-30" });
});

test("another store's Standard export cannot set this store's ring", () => {
  const exported = { videos: 9, of: 10, from: "2026-12-01", through: "2026-12-26", exported: "2026-12-26" };
  const ring = (stats, metric = "bhVideoPct") =>
    videoRing({ stats, videoTotals: { [metric]: exported } }, metric, [40], ["A"], "2026-12");
  assert.equal(ring({ a: { bhVideoPct: 0.2, videoUpdated: "2026-12-26" } }).source, "Store report");
  assert.equal(ring({ a: { bhVideoPct: 0.2, videoUpdated: "2026-12-27" } }).rate, 0.9);
  const stale = ring({ a: { bhVideoPct: 0.2, videoUpdated: "2026-12-20" } });
  assert.deepEqual([stale.source, stale.rate], ["Associate average", 0.2]);
  assert.equal(ring({ a: { appointmentUpdated: "2026-12-26" } }).source, "No report");
  assert.equal(ring({}).source, "No report");
  assert.equal(ring({ a: { appointmentUpdated: "2026-12-26" } }, "apptVideoDayPct").source, "Store report");
});
