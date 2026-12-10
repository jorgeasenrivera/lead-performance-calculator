import { dailyReportPreviewInput } from "../scripts/scheduler-performance/daily-report-preview-input.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { DAILY_TOTALS_UNAVAILABLE, createDigestReader, createDigestSelection,
  digestIdentity, inspectLegacyDigests } from "../api/_digest-integrity.mjs";
import { BEFORE_COMMIT, BEFORE_MANAGER_BLOB, verifyBeforeManager, decisions, proposalPage, fixtureEntry } from "../scripts/daily-sales-integrity-proposal.mjs";

const record = (day, u, rest = {}, store = "store-a") => ({
  key: `lpc:store:${store}:digest:${day}`, value: { d: day, u, nu: u / 2, uu: u / 2, ...rest },
});
const unavailable = (state, status) => {
  assert.equal(state.status, status);
  assert.equal(state.daily, null, "unknown must not be a valid zero");
  assert.deepEqual(state.history, {}, "no legacy daily values reach a consumer");
  assert.equal(state.label, DAILY_TOTALS_UNAVAILABLE);
};
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };

for (const [name, rows] of [
  ["adjacent rising snapshots", [record("2026-09-10", 20), record("2026-09-11", 29)]],
  ["a multi-day gap", [record("2026-09-10", 20), record("2026-09-20", 40)]],
  ["a decreasing correction", [record("2026-09-10", 20), record("2026-09-11", 19)]],
  ["stale equal snapshots", [record("2026-09-10", 20), record("2026-09-11", 20)]],
  ["legacy zeroes", [record("2026-09-10", 0), record("2026-09-11", 0)]],
  ["a missing baseline", [record("2026-09-11", 20)]],
  ["the month boundary", [record("2026-09-30", 20), record("2026-10-01", 22)]],
  ["the year boundary", [record("2026-12-31", 20), record("2027-01-01", 22)]],
  ["the spring DST boundary", [record("2026-03-07", 20), record("2026-03-08", 22)]],
  ["the autumn DST boundary", [record("2026-10-31", 20), record("2026-11-01", 22)]],
]) test(`${name} cannot establish daily store sales`, () => {
  const before = structuredClone(rows);
  unavailable(inspectLegacyDigests("store-a", "2026-10-01", rows), "incomplete");
  assert.deepEqual(rows, before, "audit evidence is not altered");
});

test("missing, malformed, and identity-rejected evidence remain distinct", () => {
  unavailable(inspectLegacyDigests("store-a", "2026-10-01", []), "missing");
  unavailable(inspectLegacyDigests("store-a", "2026-10-01", null), "error");
  for (const row of [record("2026-09-10", 20, {}, "store-b"), record("2026-09-10", 20, { d: "2026-09-11" }),
    record("2026-09-31", 20), record("2026-09-10", 20, { storeId: "store-b" })])
    unavailable(inspectLegacyDigests("store-a", "2026-10-01", [row]), "rejected");
  for (const id of [undefined, "store-b"])
    unavailable(digestIdentity("store-a", id, "2026-10-01"), "rejected");
  assert.equal(digestIdentity("store-a", "store-a", "2026-10-01"), null);
});

test("load failures are not empty success, cached for the day, or disclosed", async () => {
  let calls = 0;
  const diagnostics = [];
  const reader = createDigestReader(async () => {
    if (++calls <= 2) throw new Error("PRIVATE backend details and business figures");
    return [record("2026-09-10", 20)];
  }, { diagnose: (value) => diagnostics.push(value) });
  unavailable(await reader.read("store-a", "2026-10-01"), "error");
  unavailable(await reader.read("store-a", "2026-10-01"), "error");
  unavailable(await reader.read("store-a", "2026-10-01"), "incomplete");
  assert.equal(calls, 3);
  assert.ok(!JSON.stringify(diagnostics).includes("PRIVATE"));
  assert.ok(diagnostics.every((item) => Object.keys(item).sort().join() === "component,day,reason,status,storeId"));
  assert.ok(diagnostics.every((item) => item.storeId === "store-a" && item.day === "2026-10-01"));
});

test("an unavailable backend and rejected identity can both be retried", async () => {
  let n = 0;
  const reader = createDigestReader(async () => ++n === 1 ? [record("2026-09-10", 20, {}, "store-b")] : []);
  unavailable(await reader.read("store-a", "2026-10-01"), "rejected");
  unavailable(await reader.read("store-a", "2026-10-01"), "missing");
  assert.equal(n, 2);
});

test("a hung read times out and does not occupy the next retry", async () => {
  let n = 0;
  const reader = createDigestReader(() => ++n === 1 ? new Promise(() => {}) : [], { timeoutMs: 5 });
  unavailable(await reader.read("store-a", "2026-10-01"), "error");
  unavailable(await reader.read("store-a", "2026-10-01"), "missing");
  assert.equal(n, 2);
});

test("successful reads have bounded store/day caches and pending reads are shared", async () => {
  let time = 0, count = 0;
  const first = deferred();
  const reader = createDigestReader(() => { count++; return count === 1 ? first.promise : []; },
    { now: () => time, ttlMs: 10, maxEntries: 2 });
  const a = reader.read("store-a", "2026-10-01"), b = reader.read("store-a", "2026-10-01");
  await Promise.resolve(); assert.equal(count, 1);
  first.resolve([]); await Promise.all([a, b]);
  await reader.read("store-a", "2026-10-01"); assert.equal(count, 1);
  time = 11;
  await reader.read("store-a", "2026-10-01"); assert.equal(count, 2);
  await reader.read("store-a", "2026-10-02");
  await reader.read("store-b", "2026-10-02");
  await reader.read("store-a", "2026-10-01"); assert.equal(count, 5, "old entries are bounded, not retained forever");
  await reader.read("store-a", "2026-10-01", { force: true }); assert.equal(count, 6);
});

test("uncached A to B rejects A's late completion before it can paint under B", async () => {
  const a = deferred(), b = deferred(), seen = [], diagnostics = [];
  const reader = createDigestReader((store) => store === "store-a" ? a.promise : b.promise,
    { diagnose: (event) => diagnostics.push(event) });
  const selection = createDigestSelection(reader, (value) => seen.push(value));
  const pa = selection.select("store-a", "store-a", "2026-10-01");
  const pb = selection.select("store-b", "store-b", "2026-10-01");
  assert.equal(seen.at(-1).storeId, "store-b");
  assert.equal(seen.at(-1).status, "loading");
  b.resolve([]); await pb;
  a.resolve([record("2026-09-10", 20)]); await pa;
  assert.equal(seen.at(-1).storeId, "store-b");
  assert.equal(seen.at(-1).status, "missing");
  assert.ok(!seen.some((v) => v.storeId === "store-a" && v.status !== "loading"));
  assert.deepEqual(diagnostics.map((event) => event.storeId), ["store-b", "store-a"], "late diagnostics retain their source store, not the current selection");
});

test("invalid identities never enter the diagnostic sink", async () => {
  const diagnostics = [];
  const reader = createDigestReader(() => { throw new Error("must not load"); }, { diagnose: (event) => diagnostics.push(event) });
  unavailable(await reader.read("bad:private/input", "2026-10-01"), "rejected");
  unavailable(await reader.read("store-a", "not-a-day"), "rejected");
  assert.deepEqual(diagnostics, []);
});

test("negative cache capacity disables retention without looping", async () => {
  let count = 0;
  const reader = createDigestReader(async () => { count++; return []; }, { maxEntries: -1 });
  await reader.read("store-a", "2026-10-01");
  await reader.read("store-a", "2026-10-01");
  assert.equal(count, 2);
});

test("cached A to B to A, mismatched documents and unmount remain isolated", async () => {
  let reads = 0;
  const seen = [];
  const reader = createDigestReader(async (id) => { reads++; return [record("2026-09-10", 20, {}, id)]; });
  const selection = createDigestSelection(reader, (value) => seen.push(value));
  await selection.select("store-a", "store-a", "2026-10-01");
  await selection.select("store-b", "store-b", "2026-10-01");
  await selection.select("store-a", "store-a", "2026-10-01");
  assert.equal(reads, 2);
  await selection.select("store-b", "store-a", "2026-10-01");
  unavailable(seen.at(-1), "rejected"); assert.equal(reads, 2);
  const pending = selection.select("store-a", "store-a", "2026-10-01");
  selection.cancel(); const before = seen.length; await pending;
  assert.equal(seen.length, before);
});

test("the shipped Manager holds every legacy consumer without changing real activity or monthly code", () => {
  const source = fs.readFileSync(new URL("../src/Manager.jsx", import.meta.url), "utf8");
  const proposed = source;
  assert.equal(proposed.split("useDigestIntegrity(store.id, data.__storeId)").length - 1, 3);
  assert.ok(!proposed.includes("function buildDigest"));
  assert.ok(!proposed.includes("saveShared(digestKey"));
  assert.ok(!proposed.includes("ruWritten"));
  assert.ok(!proposed.includes("loadDigests("));
  // Fingerprints of the immutable reviewed-before commit, not a second copy
  // of the application or a transform that could mask the shipped code.
  const preserved = [
  [
    "function CheckOutTracker(",
    "function drawDayReport(",
    "2fb78b31f76376f122f442a57013648b729d9654b5802a6b158b19edb5c64e4d"
  ],
  [
    "function ImportPanel(",
    "function TrendsPanel(",
    "3a5dc5255ccd3e5f40f316e815b0b26a4ee8c948ea3a5b3e344c6e532fcde48b"
  ],
  [
    "const statedSplitOf =",
    "\n};",
    "c092112ae3cf800cf570b5249be8eeafce8fd73031e3603367d1312dd90d69e9"
  ]
];
  for (const [start, end, expected] of preserved) {
    const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
    assert.ok(a >= 0 && b > a, `preservation anchor: ${start}`);
    // The Daily Report UI candidate can be projected to the old code only
    // by the separately pinned exact-diff adapter.
    const input = dailyReportPreviewInput(source);
    const startAt = input.indexOf(start), endAt = input.indexOf(end, startAt + start.length);
    let section = input.slice(startAt, endAt);
    if (start === "function CheckOutTracker(") {
      // X11 approves these presentation-only replacements. Undo exactly those
      // spellings for the original fingerprint; every calculation and handler
      // must still match the immutable baseline, not a newly blessed hash.
      const visualOnly = [
        ['<SignalHeading title={"Daily Activity"} meta={freshLine.replace(/^numbers as of/, "As of")}><div className="s2-greet">Daily Activity · {dayLabel} · {freshLine}</div>', '<div className="s2-greet">Daily Activity · {dayLabel} · {freshLine}</div>', 1],
        ['<h2 className="s2-store">{store.name}</h2></SignalHeading>', '<h2 className="s2-store">{store.name}</h2>', 1],
        ['<SignalCopy full={"The schedule"} short={"Schedule"} />', 'The schedule', 1],
        ['<SignalCopy full={"Hit their minimums"} short={"At minimums"} />', 'Hit their minimums', 1],
        ['<SignalPenaltyRank rank={i + 1} />', '<span className={"da-medal m" + (i + 1)}>{i + 1}</span>', 2],
        // Jorge approved these copy-only edits on the copy pass page (18 Nov, PR 535).
        ["<p className=\"da-hint\">The schedule has them in, the report has run, and nothing is against their name. Off stops the day counting against them; On counts it as normal. Left alone, it closes as a day off after midnight.</p>", "<p className=\"da-hint\">The schedule has them in, the report has run, and nothing is against their name. Off stops the day counting against them; On counts it as normal. Left alone, it closes out as a day off after midnight.</p>", 1],
      ];
      for (const [after, before, count] of visualOnly) {
        assert.equal(section.split(after).length - 1, count, `approved visual anchor: ${after}`);
        section = section.replaceAll(after, before);
      }
    }
    if (start === "function ImportPanel(") {
      const visualOnly = [
        ['<SignalHeading title={title} meta={sub}><div className="s2-greet">{sub}</div>', '<div className="s2-greet">{sub}</div>'],
        ['<h2 className="s2-store">{title}</h2></SignalHeading>', '<h2 className="s2-store">{title}</h2>'],
        ['<SignalCopy full={`${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} · the dashboard flips channels the moment a report lands`} short={<><PixIcon glyph="calendar" size={11} /> {new Date().toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}</>} />', '`${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} · the dashboard flips channels the moment a report lands`'],
        // Jorge approved these copy-only edits on the copy pass page (18 Nov, PR 535).
        ["<p className=\"hint act-backfill\">Pull the report in DriveCentric for the <strong>whole of {monthLabel(aMonth)}</strong>, first day to last. It's filed as that month's totals and leaves day-by-day history alone.</p>", "<p className=\"hint act-backfill\">Pull the report in DriveCentric for the <strong>whole of {monthLabel(aMonth)}</strong>, first day to last. It is filed as that month's totals and does not touch day-by-day history.</p>"],
        ["? \"The Standard Daily Activity report pulled for the whole month. It becomes that month's totals, which the month-end recap reads.\"", "? \"The Standard Daily Activity report pulled across the whole month. It becomes that month's totals, which is what the month-end recap reads.\""],
        ["<div className=\"dz2-s\">CSV or PDF, straight from DriveCentric. It works out which report it is\n          and files it where it belongs. A wrong-slot drop is flagged, never lost.</div>", "<div className=\"dz2-s\">CSV or PDF, straight from DriveCentric. It reads the file, works out which\n          report it is, and files it where it belongs. A wrong-slot drop is flagged, never lost.</div>"],
        ["Performance is measured month to date and resets on the 1st. Each import replaces that report's\n        previous numbers instead of adding to them, and every import goes in the audit log. A day's\n        activity is saved apart from the month, so the Check Out sheet and the history stay accurate day to\n        day.", "Performance is measured month-to-date and resets automatically on the 1st. Each import replaces the\n        previous numbers for that report rather than adding to them, and every import is recorded in the\n        audit log. A day's activity is saved separately from the month, so the Check Out sheet and the\n        history stay accurate day to day."],
      ];
      for (const [after, before] of visualOnly) {
        assert.equal(section.split(after).length - 1, 1, `approved import heading: ${after}`);
        section = section.replace(after, before);
      }
    }
    assert.equal(createHash("sha256").update(section).digest("hex"), expected,
      `${start} remains byte-for-byte unchanged from ${BEFORE_COMMIT}`);
  }
  assert.equal(proposed.split("statedSplitOf(M)").length - 1, 2, "the hero and phone still read the same monthly stock split");
  assert.ok(!proposed.includes("From tomorrow this also shows who cleared"));
  assert.ok(!proposed.includes("until two daily readings"));
  assert.ok(!proposed.includes("The line draws once two days"));
  assert.ok(!proposed.includes('data-daily-unavailable="desktop-best-day"'), "the calendar has one quiet unavailable footer");
  assert.ok(proposed.includes('data-daily-unavailable="desktop-day-detail"'));
  assert.ok(proposed.includes('Pace: {pace.daysDone} of {pace.daysAll} selling days elapsed'));
  assert.equal(decisions.length, 4);
  assert.equal((proposalPage().match(/data-choice=/g) || []).length, 4);
});

test("the after browser build uses checked-in Manager, while before uses the immutable reviewed commit", () => {
  const script = fs.readFileSync(new URL("../scripts/daily-sales-integrity-proposal.mjs", import.meta.url), "utf8");
  assert.equal(BEFORE_COMMIT, "8d2befb7db44fb8ab8dcd855a5d09ccd62005906");
  assert.ok(script.includes('if (before && file.endsWith("/src/Manager.jsx")) return beforeManager;'));
  assert.ok(!script.includes("dailyIntegrityTransform"));
});

test("a substituted before fixture is rejected instead of disguising the regression", () => {
  assert.equal(BEFORE_MANAGER_BLOB, "e306078d145c3cb7816a14543147367580e76b89");
  assert.throws(() => verifyBeforeManager("not the reviewed source"), /immutable reviewed blob/);
  assert.throws(() => verifyBeforeManager(fs.readFileSync(new URL("../src/Manager.jsx", import.meta.url), "utf8")),
    /immutable reviewed blob/, "the protected after source cannot masquerade as before");
});

test("before and after activity upload timestamps are pinned to their fictional report days", () => {
  const entry = fixtureEntry();
  const seed = JSON.parse(entry.match(/^const seed = (.+);$/m)[1]);
  let rows = 0;
  for (const [day, records] of Object.entries(seed.data.activity)) {
    for (const record of Object.values(records)) {
      assert.equal(record.uploadedAt, day + "T16:00:00Z");
      rows++;
    }
  }
  assert.ok(rows > 100, "the preservation fixture includes nonempty multi-day activity");
});
