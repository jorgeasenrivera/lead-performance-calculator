import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dailyReportPreviewInput } from "./daily-report-preview-input.mjs";
const sha = source => createHash("sha256").update(source).digest("hex");
test("projects only the review candidate to the identical historical Manager bytes", async () => {
 const source = await readFile(new URL("../../src/Manager.jsx", import.meta.url), "utf8");
 const restored = dailyReportPreviewInput(source);
 assert.notEqual(restored, source);
 assert.equal(sha(restored), "6602c799a7aefd3ab20d9a154d652611081de038cf9536ab58126887f1232fac");
 for (const altered of [source+"\n",source.replace("No activity report has landed today.", "Report ready.")]) {
  assert.notEqual(altered, source);
  assert.equal(dailyReportPreviewInput(altered), altered);
 }
});
