import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { managerImportParityInput } from "./manager-import-parity-preview-input.mjs";
// On the Scheduler draft (#570) its own inverse runs first, as in the build; on main it changes nothing.
import { scheduleRoomSaveManagerInput } from "./schedule-room-save-preview-input.mjs";
test("mobile Import parity restores exact Coaching bytes and refuses drift", () => {
  const source = scheduleRoomSaveManagerInput(readFileSync(new URL("../../src/Manager.jsx", import.meta.url), "utf8"));
  const restored = managerImportParityInput(source);
  assert.notEqual(restored, source);
  assert.equal(createHash("sha256").update(restored).digest("hex"), "e23dc11e44801f8134027a55a65d345cf46bd5bc8407d582ce3e7a301805cbb4");
  assert.equal(managerImportParityInput(source + "\n"), source + "\n");
});
