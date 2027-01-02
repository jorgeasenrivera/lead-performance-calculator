import assert from "node:assert/strict";
import test from "node:test";
import { dockReport } from "../scripts/device-dock/report.mjs";

test("dock report aggregates separate directions without serializing event data", () => {
  const frames = [0, 16, 32, 48, 74, 90, 106, 122, 138, 154];
  const report = dockReport([
    { direction: "Phone to Floor", start: 33, end: 75, selected: 40, targetMutation: 42, firstFrame: 48, visible: 74, outcome: "visible", ignored: "private" },
    { direction: "Phone to Floor", start: 94, end: 107, selected: 97, firstFrame: 106, visible: 106, outcome: "visible" },
    { direction: "Floor to Phone", start: 123, end: 138, firstFrame: 138, outcome: "interrupted" },
  ], frames, "manual");

  assert.deepEqual(report.idleFrameMs, { n: 2, p50: 16, max: 16 });
  const forward = report.directions["Phone to Floor"];
  assert.equal(forward.completed, 2);
  assert.deepEqual(forward.visibleMs, { n: 2, p50: 26.5, max: 41 });
  assert.deepEqual(forward.targetMutationMs, { n: 1, p50: 9, max: 9 });
  assert.deepEqual(forward.tapCrossingFrameMs, { n: 2, p50: 16, max: 16 });
  assert.deepEqual(forward.duringTapFrameMs, { n: 3, p50: 16, max: 26 });
  const reverse = report.directions["Floor to Phone"];
  assert.equal(reverse.interrupted, 1);
  assert.deepEqual(reverse.visibleMs, { n: 0, p50: null, max: null });
  assert.doesNotMatch(JSON.stringify(report), /private|ignored|"start"|"end"/);
});

test("dock report distinguishes timeout from stopping mid-tap", () => {
  const { directions } = dockReport([
    { direction: "Phone to Floor", start: 50, end: 80, outcome: "timeout" },
    { direction: "Phone to Floor", start: 90, end: 97, outcome: "stopped" },
  ], [], "page hidden");
  const forward = directions["Phone to Floor"];
  assert.equal(forward.timedOut, 1);
  assert.equal(forward.stopped, 1);
  assert.equal(forward.completed, 0);
  assert.deepEqual(forward.tapCrossingFrameMs, { n: 0, p50: null, max: null });
});
