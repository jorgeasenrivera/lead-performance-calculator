import { salesLeaderboardPreviewInput } from "../scripts/scheduler-performance/sales-leaderboard-preview-input.mjs";
import { salesSheetsPreviewInput } from "../scripts/scheduler-performance/sales-sheets-preview-input.mjs";
import { salesRoomsStatePreviewInput } from "../scripts/scheduler-performance/sales-rooms-state-preview-input.mjs";
import { salesHomeWeekPreviewInput } from "../scripts/scheduler-performance/sales-home-week-preview-input.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {salesHomeRailPreviewInput} from "../scripts/scheduler-performance/sales-home-rail-preview-input.mjs";
import {phoneOwnReadCoreInput} from "../scripts/scheduler-performance/phone-own-read-preview-input.mjs";

const source=readFileSync(new URL("../src/LeadPerformanceCalculator.jsx",import.meta.url),"utf8");
test("Sales Home keeps the queue action and accessible position on its rail",()=>{
  const corner=source.split("function MyCorner(")[1].split("<SalesHomeWeek")[0];
  assert.match(corner,/person.status === "waiting" && \(person.id !== meId \|\| me\?\.status === "waiting"\)/);
  assert.match(corner,/off the floor/);
  assert.match(corner,/queuePosition} ahead/);
  assert.match(corner,/Open Live Floor/);
  assert.match(corner,/canOpenFloor = roomListOf\(cfg, store\).includes\("floor"\)/);
  assert.doesNotMatch(corner,/Get on the floor|<McSpine|className="mc-asof"/);
  assert.match(corner,/className="mc-railw" onClick=\{\(\) => \{ buzz\(8\); toFloor\(\); \}\} aria-label=\{upLineLabel\}/);
  assert.doesNotMatch(corner,/className="mc-date"|<em>DOOR<\/em>/);
});
test("fixture accepts only the exact new Sales Home source and restores prior bytes",()=>{
  // Compare the restore with the preceding mobile Coach Core fixture, not a re-baseline.
  // On the Scheduler draft (#570) its own inverse runs first, as in the build; on main it changes nothing.
  const main=phoneOwnReadCoreInput(source);
  const restored=salesHomeRailPreviewInput(salesHomeWeekPreviewInput(salesRoomsStatePreviewInput(salesSheetsPreviewInput(salesLeaderboardPreviewInput(main)))));
  assert.notEqual(restored,salesHomeWeekPreviewInput(salesRoomsStatePreviewInput(salesSheetsPreviewInput(salesLeaderboardPreviewInput(main)))));
  assert.equal(createHash("sha256").update(restored).digest("hex"),"3d0f6e1515b43646cf4e136a1ed35d653815b1e5af4453b864f0bb19afa7b181");
  assert.equal(salesHomeRailPreviewInput(main+"\n"),main+"\n");
});
