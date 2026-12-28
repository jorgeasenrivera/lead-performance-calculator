import test from "node:test";
import assert from "node:assert/strict";
import {salesMotionKey, readSalesMotion, writeSalesMotion, reduceSalesMotion} from "../src/sales-motion-preference.mjs";

test("browser preference is isolated by account", () => {
  const values = new Map();
  const storage = () => ({getItem: key => values.get(key), setItem: (key, value) => values.set(key, value)});
  const a = salesMotionKey("one"), b = salesMotionKey("two");
  assert.equal(writeSalesMotion(storage, a, true), true);
  assert.equal(readSalesMotion(storage, a), true);
  assert.equal(readSalesMotion(storage, b), false);
  assert.equal(writeSalesMotion(storage, a, false), true);
  assert.equal(readSalesMotion(storage, a), false);
  assert.equal(writeSalesMotion(storage, salesMotionKey(null), true), false);
});

test("application and OS preferences independently request reduced motion", () => {
  for (const app of [false, true]) for (const system of [false, true]) {
    assert.equal(reduceSalesMotion(app, () => ({matches: system})), app || system);
  }
});

test("storage and media-query failure fall back cleanly", () => {
  const fail = () => { throw Error("blocked"); };
  assert.equal(readSalesMotion(fail, salesMotionKey("one")), false);
  assert.equal(writeSalesMotion(fail, salesMotionKey("one"), true), false);
  assert.equal(reduceSalesMotion(false, fail), false);
  assert.equal(reduceSalesMotion(true, fail), true);
});
