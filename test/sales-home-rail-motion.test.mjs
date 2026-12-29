import assert from "node:assert/strict";
import test from "node:test";
import { railLightPosition } from "../src/sales-home-rail.mjs";

test("Home queue dots travel one 80px stripe in 400ms and reset seamlessly", () => {
  assert.deepEqual([0, 100, 200, 300, 400, 500].map(ms => railLightPosition(ms)), [0, 20, 40, 60, 0, 20]);
  assert.equal(railLightPosition(150, true), 0);
});
