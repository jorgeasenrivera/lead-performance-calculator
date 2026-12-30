import assert from "node:assert/strict";
import { test } from "node:test";
import { videoTotalsOf, videoRing } from "../api/_video-totals.mjs";
import { reconcileMonths } from "../api/_month-intent.mjs";

const band = ["", "BH Lead", "", "Engaged", "", "Appointment", ""];
const header = ["User", "Opps", "Personalized Video", "Opps", "Personalized Video", "Opps", "Personalized Video"];
const video = rows => videoTotalsOf([band, header, ...rows], "video");
const appt = rows => videoTotalsOf([
  ["", "Appt Data", "Appt Video"], ["User", "Total Scheduled", "Video Day of Appt"], ...rows,
], "appointment");

test("report counts are weighted, scoped to their sections and include unlinked report rows", () => {
  const totals = {
    ...video([["A", "3", "1", "33", "12"], ["Unlinked", "400", "216", "684", "400"],
      header, ["Team total", "403", "217", "717", "412"]]),
    ...appt([["A", "45", "6"], ["Unlinked", "1,400", "400"], ["Total", "1,445", "406"]]),
  };
  assert.deepEqual(totals, { bhVideoPct: { videos: 217, of: 403 }, engagedVideoPct: { videos: 412, of: 717 },
    apptVideoDayPct: { videos: 406, of: 1445 } });
  for (const [metric, percentage] of [["bhVideoPct", 54], ["engagedVideoPct", 57], ["apptVideoDayPct", 28]]) {
    const ring = videoRing({ videoTotals: totals }, metric, [40, 60, 40, 60, 0]);
    assert.equal(Math.round(100 * ring.rate), percentage);
    assert.equal(ring.goal, 40);
    assert.equal(ring.ratio, ring.rate / 0.4);
  }
  assert.equal(videoRing({ videoTotals: totals }, "bhVideoPct", []).rate, 217 / 403);
});

test("missing or malformed columns and counts cannot become zero or borrow another section", () => {
  for (const malformed of ["", null, "-", "-1", "1.3", "1a", "12%", "32,1", "9,007,199,254,740,992"]) {
    assert.equal(video([["A", "10", malformed, "11", "0"]]).bhVideoPct, null);
  }
  assert.equal(video([["A", "10", "11", "11", "0"]]).bhVideoPct, null);
  const missing = [...header]; missing[2] = "Canned Video";
  assert.deepEqual(videoTotalsOf([band, missing, ["A", "10", "2", "80", "30"]], "video"),
    { bhVideoPct: null, engagedVideoPct: { videos: 30, of: 80 } });
  assert.equal(videoTotalsOf([band, header], "activity"), null);
  assert.equal(videoTotalsOf([band, header], "video").bhVideoPct, null);
});

test("zero opportunities, unknown denominators and true zero rates stay distinct", () => {
  assert.deepEqual(video([["A", "0", "0", "2", "0"]]), {
    bhVideoPct: { videos: 0, of: 0 }, engagedVideoPct: { videos: 0, of: 2 },
  });
  assert.equal(videoRing({ videoTotals: video([["A", "0", "0"]]) }, "bhVideoPct", [40]).rate, null);
  assert.equal(videoRing({ videoTotals: appt([["A", "2", "0"]]) }, "apptVideoDayPct", [40]).rate, 0);
  assert.equal(videoRing({}, "bhVideoPct", [40]).rate, null);
});

test("browser compare-and-swap keeps each pair atomic and preserves separate month and metrics", () => {
  const state = { __storeId: "fictional", months: { "2026-12": { videoTotals: video([["A", "10", "4", "40", "24"]]) },
    "2027-01": { videoTotals: video([["A", "20", "5", "25", "6"]]) } } };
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

test("unequal opportunities and missing row coverage cannot become an exact roster mean", () => {
  const known = [["A", "1", "1", "0", "0"], ["B", "9", "0", "0", "0"]];
  assert.equal(videoRing({ videoTotals: video(known) }, "bhVideoPct", [40, 40, 40]).rate, 0.1);
  const incomplete = video([...known, ["C", "", "", "0", "0"]]);
  assert.equal(videoRing({ videoTotals: incomplete }, "bhVideoPct", [40, 40, 40]).rate, null);
  assert.equal(appt([["A", "2", "1"]]).apptVideoDayPct.of, 2);
  assert.equal(videoTotalsOf([["", "Appt Data", "Appt Video"],
    ["User", "Total Show", "Video Day of Appt"], ["A", "2", "1"]], "appointment").apptVideoDayPct, null);
});
