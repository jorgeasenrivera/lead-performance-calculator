import test from "node:test";
import assert from "node:assert/strict";
import { frameReport } from "../scripts/device-frame/report.mjs";

test("keeps idle, held, and after-lift gaps separate", () => {
  const report = frameReport(
    [0, 16, 32, 1004, 1020, 1040, 1072, 1088, 1104, 1120],
    [[1028, "start"], [1095, "cancel"]],
    [[0, "Home"], [1104, "Floor"]], 0, 1120, "stopped",
  );
  assert.deepEqual(report.phasesMs.idle, { n: 2, over25: 0, p50: 16, p95: 16, max: 16 });
  assert.deepEqual(report.phasesMs.held, { n: 2, over25: 1, p50: 16, p95: 32, max: 32 });
  assert.equal(report.phasesMs.afterLift.n, 1);
  assert.equal(report.starts, 1);
  assert.equal(report.cancels, 1);
  assert.deepEqual(report.routes, [[0, "Home"], [1104, "Floor"]]);
});

test("empty captures disclose no frame estimates", () => {
  const report = frameReport([], [], [], 100, 101, "page hidden");
  assert.equal(report.durationMs, 1);
  assert.ok(Object.values(report.phasesMs).every(x => x.n === 0));
});
