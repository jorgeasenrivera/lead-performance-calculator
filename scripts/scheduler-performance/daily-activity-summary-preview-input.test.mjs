import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { dailyActivitySummaryPreviewInput } from "./daily-activity-summary-preview-input.mjs";

const source = readFileSync(new URL("../../src/Manager.jsx", import.meta.url), "utf8");
const sha = source => createHash("sha256").update(source).digest("hex");
test("reviewed Daily Activity summary restores the shipped Manager input", () => {
  // Historical copies and later reviewed candidates need not include this exact source.
  if (!source.includes('className="co-daily-summary"') && !source.includes("selectedDayActivitySummary")) return;
  assert.equal(sha(dailyActivitySummaryPreviewInput(source)), "66811a3e49c8069590597ccb5896622493304e30fa6a8cd085555fa64413bfac");
});
test("a modified or unrelated Manager is not treated as reviewed", () => {
  const modified = source + "\n// unreviewed\n";
  assert.equal(dailyActivitySummaryPreviewInput(modified), modified);
});
