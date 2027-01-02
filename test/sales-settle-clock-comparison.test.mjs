import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(new URL("../src/sales-up-line.mjs", import.meta.url), "utf8");
const recognizer = source.slice(source.indexOf("const box")).replaceAll("export function ", "function ");

function fixture(reduced = false) {
  let now = 0;
  let nextFrame = 0;
  const listeners = new Map();
  const frames = new Map();
  const selected = [];
  const classes = new Set();
  const page = {
    dataset: {}, clientWidth: 320, scrollLeft: 0,
    getBoundingClientRect: () => ({ width: 320 }),
    querySelector: () => null,
    closest: () => null,
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: name => listeners.delete(name),
    classList: { add: name => classes.add(name), remove: name => classes.delete(name) },
  };
  const inertEvents = { addEventListener() {}, removeEventListener() {} };
  const bind = runInNewContext(recognizer + "\nbindUpLineSwipe", {
    performance: { now: () => now },
    window: inertEvents, document: inertEvents,
    requestAnimationFrame(fn) { frames.set(++nextFrame, fn); return nextFrame; },
    cancelAnimationFrame: id => frames.delete(id),
    clearTimeout() {},
    // Linear easing isolates clock and ownership; endpoint tests do not depend on the curve.
    irisEase: progress => progress,
  });
  const cleanup = bind(page, {}, 0, null, tab => selected.push(tab), reduced);
  return {
    cleanup, page, selected, classes, frames,
    touch(name, x, time) {
      now = time;
      const point = { clientX: x, clientY: 200 };
      listeners.get(name)({
        type: name, touches: [point], changedTouches: [point],
        target: page,
        cancelable: true, preventDefault() {}, stopPropagation() {},
      });
    },
    frame(time) {
      now = time;
      assert.equal(frames.size, 1);
      const [id, draw] = frames.entries().next().value;
      frames.delete(id);
      draw(time);
    },
  };
}

function release(f) {
  f.touch("touchstart", 240, 0);
  f.touch("touchmove", 120, 16);
  if (f.frames.size) f.frame(24);
  f.touch("touchend", 120, 32);
}

test("delayed settle starts at the last painted position and keeps logical selection immediate", () => {
  const f = fixture();
  release(f);
  assert.deepEqual(f.selected, ["floor"]);
  f.frame(120);
  assert.equal(f.page.scrollLeft, 120);
  f.frame(295);
  assert.equal(f.page.scrollLeft, 220);
  f.frame(470);
  assert.equal(f.page.scrollLeft, 320);
  assert.equal(f.frames.size, 0);
  assert.equal(f.classes.size, 0);
  f.cleanup();
});

test("a regrab cancellation starts at the new painted position and cleans up after 280 ms", () => {
  const f = fixture();
  release(f);
  f.frame(120);
  f.frame(220);
  f.touch("touchstart", 100, 230);
  f.touch("touchmove", 160, 246);
  f.frame(250);
  const painted = f.page.scrollLeft;
  f.touch("touchcancel", 160, 252);
  f.frame(320);
  assert.equal(f.page.scrollLeft, painted);
  f.frame(600);
  assert.equal(f.page.scrollLeft, 320);
  assert.deepEqual(f.selected, ["floor"]);
  assert.equal(f.frames.size, 0);
  assert.equal(f.classes.size, 0);
  f.cleanup();
});

test("reduced motion selects and settles on lift without a frame", () => {
  const f = fixture(true);
  release(f);
  assert.deepEqual(f.selected, ["floor"]);
  assert.equal(f.page.scrollLeft, 320);
  assert.equal(f.frames.size, 0);
  assert.equal(f.classes.size, 0);
  f.cleanup();
});
