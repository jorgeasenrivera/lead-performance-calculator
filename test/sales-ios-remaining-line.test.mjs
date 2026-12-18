import { test } from "node:test";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
test("iOS keeps the remaining room after either exit; the last confirmed exit ends it", () => {
  const result = execFileSync(process.execPath, ["--experimental-vm-modules", "scripts/probe-sales-ios-remaining-line.mjs"], {encoding:"utf8"});
  assert.match(result, /final exit ends it/);
});
