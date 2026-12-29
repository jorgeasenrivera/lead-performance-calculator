import assert from "node:assert/strict";
import test from "node:test";
import { railLightPosition } from "../src/sales-home-rail.mjs";

test("Home queue lights travel at the measured rate and stay inside the cap", () => {
  assert.deepEqual([0, 400, 800, 1200].map(ms => railLightPosition(ms, 300)), [0, 80, 160, 240]);
  assert.equal(railLightPosition(1600, 300), 20);
  assert.equal(railLightPosition(400, 300, { half: true }), 230);
  assert.equal(railLightPosition(400, 300, { reducedMotion: true }), 300);
  assert.equal(railLightPosition(400, 0), 0);
});
