import { salesLeaderboardPreviewInput } from "./sales-leaderboard-preview-input.mjs";
import { salesSheetsPreviewInput } from "./sales-sheets-preview-input.mjs";
import { salesRoomsStatePreviewInput } from "./sales-rooms-state-preview-input.mjs";
import { salesHomeWeekPreviewInput } from "./sales-home-week-preview-input.mjs";
import { salesHomeRailPreviewInput } from "./sales-home-rail-preview-input.mjs";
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
  "Manager.jsx": "24b3a960e4f5d8b559e11a9b9b47bca551a29b339a975ec31281cd01bbdde9a0",
  "LeadPerformanceCalculator.jsx": "828fbf14712d9b5de0fc0c06daa428bc3c47443d54bc47d1837aa9905ba480dc",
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
    const source = file === "Manager.jsx" ? managerCoachManagerInput(raw) : managerCoachCoreInput(salesHomeRailPreviewInput(salesHomeWeekPreviewInput(salesRoomsStatePreviewInput(salesSheetsPreviewInput(salesLeaderboardPreviewInput(raw))))));
    const prior = restore(source);
    assert.notEqual(prior, source);
    assert.equal(createHash("sha256").update(prior).digest("hex"), expected);
    assert.equal(restore(prior), prior);
    const drift = source + "\n// unreviewed change\n";
    assert.equal(restore(drift), drift);
  });
}
