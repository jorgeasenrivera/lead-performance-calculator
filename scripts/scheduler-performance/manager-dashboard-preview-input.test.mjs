// On the Scheduler draft (#570) its own inverse runs first, as in the build; on main it changes nothing.
import { scheduleRoomSaveManagerInput } from "./schedule-room-save-preview-input.mjs";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { managerDashboardPreviewInput } from "./manager-dashboard-preview-input.mjs";

test("the Dashboard candidate restores the exact previously reviewed Manager input", () => {
  const source = scheduleRoomSaveManagerInput(readFileSync("src/Manager.jsx", "utf8"));
  const restored = managerDashboardPreviewInput(source);
  assert.equal(createHash("sha256").update(restored).digest("hex"), "525a5cbfd7628c542c413a24a738b275d5c3dadc048ea0cc4830ab542849bb5a");
  assert.equal(managerDashboardPreviewInput(restored), restored);
  assert.equal(managerDashboardPreviewInput(source + "\n"), source + "\n");
});
