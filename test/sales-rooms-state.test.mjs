// On the Scheduler draft (#570) its own inverse runs first, as in the build; on main it changes nothing.
import { phoneOwnReadCoreInput } from "../scripts/scheduler-performance/phone-own-read-preview-input.mjs";
import { salesLeaderboardPreviewInput } from "../scripts/scheduler-performance/sales-leaderboard-preview-input.mjs";
import { salesSheetsPreviewInput } from "../scripts/scheduler-performance/sales-sheets-preview-input.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { salesRoomsStatePreviewInput } from "../scripts/scheduler-performance/sales-rooms-state-preview-input.mjs";
import { salesIntegratedPreviewInput } from "../scripts/scheduler-performance/sales-integrated-preview-input.mjs";
const src = readFileSync(new URL("../src/LeadPerformanceCalculator.jsx",import.meta.url),"utf8");
test("sales milestones stay above clocks without rewriting room state", () => {
  const phone = src.slice(src.indexOf("function SfLineLive"),src.indexOf("function QueueSignIn"));
  assert.match(phone,/kind === "seat" \? \([\s\S]*?glyph="handset"/);
  assert.match(phone,/className="sfl-title"[\s\S]*<SfLineTimers[\s\S]*<SfDeskRow[\s\S]*<SfStatusSelect/);
  const floor = src.slice(src.indexOf("function FloorSignIn"));
  assert.match(floor,/className="mcf-title sfr-guest-title"[\s\S]*?<McTimers/);
  const milestone = salesSheetsPreviewInput(salesLeaderboardPreviewInput(phoneOwnReadCoreInput(salesIntegratedPreviewInput(src))));
  const old = salesRoomsStatePreviewInput(milestone);
  assert.notEqual(old,milestone);
  const actions = x => x.match(/const pick = \(k\) => \{\n    if \(k === "leave"\)[\s\S]*?\n  \};/)[0];
  assert.equal(actions(old),actions(milestone));
});
