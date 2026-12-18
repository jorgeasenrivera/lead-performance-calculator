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

// Hashes are the untouched dad3b56 inputs, not a new baseline.
for (const [file, restore, expected] of [
  ["Manager.jsx", managerTargetsManagerInput, "e505c5c45735840942f557c0d9856698542bdf7ce6f244262614a2bc2ccae86c"],
  ["LeadPerformanceCalculator.jsx", managerTargetsCoreInput, "77bd488253671100b02d2179115a773f23856b9f9e623009b2d31edd3c52e945"],
  ["ManagerPagesNav.jsx", managerTargetsNavInput, "fd9c21a0a31558fd7b9bbdba5e14e346e677ed23be748f8d41f83bdf1e00ca89"],
]) {
  test(`Targets preview restores the approved ${file} and refuses drift`, () => {
    const raw = readFileSync(new URL(`../../src/${file}`, import.meta.url), "utf8");
    const source = file === "Manager.jsx" ? managerCoachManagerInput(raw) : managerCoachCoreInput(salesHomeRailPreviewInput(salesHomeWeekPreviewInput(salesRoomsStatePreviewInput(salesSheetsPreviewInput(salesLeaderboardPreviewInput(raw))))));
    const prior = restore(source);
    assert.notEqual(prior, source);
    assert.equal(createHash("sha256").update(prior).digest("hex"), expected);
    assert.equal(restore(prior), prior);
    const drift = source + "\n// unreviewed change\n";
    assert.equal(restore(drift), drift);
  });
}
