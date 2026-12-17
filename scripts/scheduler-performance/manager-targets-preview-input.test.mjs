import { managerCoachCoreInput, managerCoachManagerInput } from "./manager-coach-preview-input.mjs";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { managerTargetsManagerInput, managerTargetsCoreInput, managerTargetsNavInput } from "./manager-targets-preview-input.mjs";
import { scheduleRoomSaveManagerInput } from "./schedule-room-save-preview-input.mjs";
import { phoneOwnReadCoreInput } from "./phone-own-read-preview-input.mjs";

// On the Scheduler draft (#570) its own inverse runs first, as in the build, and
// must hand Coach and Targets main's exact bytes; on main it changes nothing.
const MAIN_BYTES = {
  "Manager.jsx": "525a5cbfd7628c542c413a24a738b275d5c3dadc048ea0cc4830ab542849bb5a",
  "LeadPerformanceCalculator.jsx": "3d0f6e1515b43646cf4e136a1ed35d653815b1e5af4453b864f0bb19afa7b181",
};
const scheduler = { "Manager.jsx": scheduleRoomSaveManagerInput, "LeadPerformanceCalculator.jsx": phoneOwnReadCoreInput };

// Hashes are the untouched dad3b56 inputs, not a new baseline.
for (const [file, restore, expected] of [
  ["Manager.jsx", managerTargetsManagerInput, "e505c5c45735840942f557c0d9856698542bdf7ce6f244262614a2bc2ccae86c"],
  ["LeadPerformanceCalculator.jsx", managerTargetsCoreInput, "77bd488253671100b02d2179115a773f23856b9f9e623009b2d31edd3c52e945"],
  ["ManagerPagesNav.jsx", managerTargetsNavInput, "fd9c21a0a31558fd7b9bbdba5e14e346e677ed23be748f8d41f83bdf1e00ca89"],
]) {
  test(`Targets preview restores the approved ${file} and refuses drift`, () => {
    let raw = readFileSync(new URL(`../../src/${file}`, import.meta.url), "utf8");
    if (scheduler[file]) {
      raw = scheduler[file](raw);
      assert.equal(createHash("sha256").update(raw).digest("hex"), MAIN_BYTES[file]);
    }
    const source = file === "Manager.jsx" ? managerCoachManagerInput(raw) : managerCoachCoreInput(raw);
    const prior = restore(source);
    assert.notEqual(prior, source);
    assert.equal(createHash("sha256").update(prior).digest("hex"), expected);
    assert.equal(restore(prior), prior);
    const drift = source + "\n// unreviewed change\n";
    assert.equal(restore(drift), drift);
  });
}
