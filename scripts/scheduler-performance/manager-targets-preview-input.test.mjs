import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { managerTargetsManagerInput, managerTargetsCoreInput, managerTargetsNavInput } from "./manager-targets-preview-input.mjs";
import { scheduleRoomSaveManagerInput } from "./schedule-room-save-preview-input.mjs";
import { phoneOwnReadCoreInput } from "./phone-own-read-preview-input.mjs";

// On the Scheduler draft (#570) its own inverse runs first, as in the build, and
// must hand Targets main's Targets-only bytes; on main it changes nothing.
const TARGETS_ONLY = {
  "Manager.jsx": "97b26d975b689f49f8b1d6ab329d2c8b43eb7a9fc93e446c132cc8a4b664df01",
  "LeadPerformanceCalculator.jsx": "610986d4cd80bada77ce0902fad08383227fe5a4b420f8b80ccdd844d71e3752",
};
const scheduler = { "Manager.jsx": scheduleRoomSaveManagerInput, "LeadPerformanceCalculator.jsx": phoneOwnReadCoreInput };

// Hashes are the untouched dad3b56 inputs, not a new baseline.
for (const [file, restore, expected] of [
  ["Manager.jsx", managerTargetsManagerInput, "e505c5c45735840942f557c0d9856698542bdf7ce6f244262614a2bc2ccae86c"],
  ["LeadPerformanceCalculator.jsx", managerTargetsCoreInput, "77bd488253671100b02d2179115a773f23856b9f9e623009b2d31edd3c52e945"],
  ["ManagerPagesNav.jsx", managerTargetsNavInput, "fd9c21a0a31558fd7b9bbdba5e14e346e677ed23be748f8d41f83bdf1e00ca89"],
]) {
  test(`Targets preview restores the approved ${file} and refuses drift`, () => {
    let source = readFileSync(new URL(`../../src/${file}`, import.meta.url), "utf8");
    if (scheduler[file]) {
      source = scheduler[file](source);
      assert.equal(createHash("sha256").update(source).digest("hex"), TARGETS_ONLY[file]);
    }
    const prior = restore(source);
    assert.notEqual(prior, source);
    assert.equal(createHash("sha256").update(prior).digest("hex"), expected);
    assert.equal(restore(prior), prior);
    const drift = source + "\n// unreviewed change\n";
    assert.equal(restore(drift), drift);
  });
}
