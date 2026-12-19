import { salesLeaderboardPreviewInput } from "./sales-leaderboard-preview-input.mjs";
import { salesSheetsPreviewInput } from "./sales-sheets-preview-input.mjs";
import { salesRoomsStatePreviewInput } from "./sales-rooms-state-preview-input.mjs";
import { salesHomeWeekPreviewInput } from "./sales-home-week-preview-input.mjs";
import { salesHomeRailPreviewInput } from "./sales-home-rail-preview-input.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { managerCoachCoreInput, managerCoachManagerInput } from "./manager-coach-preview-input.mjs";
import { phoneOwnReadCoreInput } from "./phone-own-read-preview-input.mjs";
import { scheduleRoomSaveManagerInput } from "./schedule-room-save-preview-input.mjs";
// On the Scheduler draft (#570) its own inverse runs first, as in the build; on main it changes nothing.
const scheduler = { "LeadPerformanceCalculator.jsx": phoneOwnReadCoreInput, "Manager.jsx": scheduleRoomSaveManagerInput };
const sha = s => createHash("sha256").update(s).digest("hex");
for (const [file, restore, baseline] of [
  ["LeadPerformanceCalculator.jsx", ((source) => managerCoachCoreInput(salesHomeRailPreviewInput(salesHomeWeekPreviewInput(salesRoomsStatePreviewInput(salesSheetsPreviewInput(salesLeaderboardPreviewInput(source))))))), "610986d4cd80bada77ce0902fad08383227fe5a4b420f8b80ccdd844d71e3752"],
  ["Manager.jsx", managerCoachManagerInput, "97b26d975b689f49f8b1d6ab329d2c8b43eb7a9fc93e446c132cc8a4b664df01"],
]) {
  test(`mobile Coach inverse restores exact Targets ${file} and never accepts drift`, () => {
    const source = scheduler[file](readFileSync(new URL(`../../src/${file}`, import.meta.url), "utf8"));
    assert.equal(sha(restore(source)), baseline);
    assert.equal(restore(source + "\n"), source + "\n");
  });
}
