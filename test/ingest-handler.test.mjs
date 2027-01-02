/**
 * The handler itself, run end to end.
 * -------------------------------------------------------------------------
 * Every other test here imports a function out of the pipeline and calls it.
 * That leaves the handler body — the part that actually runs when a report
 * arrives — checked by nothing, and a whole day of reports went to a 500
 * because of it:
 *
 *   {"ok":false,"error":"squash is not defined"}
 *
 * Consolidating the readers moved a one-line helper into the shared module
 * under a different name. Two call sites in the handler kept the old name.
 * The module still loaded, every unit test still passed, and the first line
 * of the handler threw on every message for four hours.
 *
 * So this walks a real message all the way through: a raw MIME body in, a
 * fake Supabase behind fetch, and a written store row out. A name that does
 * not exist anywhere along that path now fails here rather than in the inbox.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import handler from "../api/ingest.mjs";
import { storeKey, boardKey, restoreKey, reportFileKey } from "../api/_store-keys.mjs";

import worker from "../workers/lpc-mail.js";

const SECRET = "test-secret";
const STORE = { id: "classic-mazda", name: "Classic Mazda" };

/* Supabase, in memory. The handler reaches it through fetch and nothing else,
   so this is the whole of it: a GET that answers from a Map, a POST that puts,
   and the conditional PATCH the CAS save uses. */
function fakeSupabase(seed) {
  const db = new Map(Object.entries(seed));
  const writes = [];
  const fetch = async (url, opts = {}) => {
    const u = new URL(url);
    const key = decodeURIComponent((u.searchParams.get("key") || "").replace(/^eq\./, ""));
    const method = opts.method || "GET";
    const json = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });
    if (method === "GET") return json(db.has(key) ? [{ value: db.get(key) }] : []);
    if (method === "POST") {
      writes.push(...JSON.parse(opts.body).map(row => row.key));
      for (const row of JSON.parse(opts.body)) db.set(row.key, row.value);
      return json([]);
    }
    if (method === "PATCH") {
      // The revision guard: the row only moves if it is still where we left it.
      const cur = db.get(key) || {};
      const want = u.searchParams.get("value->>rev") || "";
      const held = want === "is.null" ? cur.rev == null : String(cur.rev) === want.replace(/^eq\./, "");
      if (!held) return json([]);
      const next = JSON.parse(opts.body).value;
      writes.push(key);
      db.set(key, next);
      return json([{ value: next }]);
    }
    throw new Error("unexpected " + method);
  };
  return { db, fetch, writes };
}

/* One CSV attachment, in a body PostalMime will read. */
function message({ to, subject, filename, csv }) {
  const b = "b0undary";
  return Buffer.from([
    `From: reports@example.com`, `To: ${to}`, `Subject: ${subject}`,
    `MIME-Version: 1.0`, `Content-Type: multipart/mixed; boundary="${b}"`, ``,
    `--${b}`, `Content-Type: text/plain`, ``, `report attached`, ``,
    `--${b}`, `Content-Type: text/csv; name="${filename}"`,
    `Content-Disposition: attachment; filename="${filename}"`, ``, csv, ``,
    `--${b}--`, ``,
  ].join("\r\n"), "utf8");
}

function call(raw, headers = {}) {
  const req = {
    method: "POST",
    headers: { "x-ingest-secret": SECRET, ...headers },
    async *[Symbol.asyncIterator]() { yield raw; },
  };
  const out = {};
  const res = { status(c) { out.code = c; return this; }, json(b) { out.body = b; return this; } };
  return handler(req, res).then(() => out);
}

const CSV = ["Delivery", "Name,Opportunities,Sold,Sold %,Units Delivered,Delivered %",
  "Fin Smith,110,7,6.4,5,4.5"].join("\n");

async function run(seed, msg) {
  const sb = fakeSupabase(seed);
  const realFetch = globalThis.fetch;
  const env = { ...process.env };
  globalThis.fetch = sb.fetch;
  process.env.INGEST_SECRET = SECRET;
  process.env.SUPABASE_URL = "https://sb.test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
  try { return { out: await call(msg), db: sb.db, writes: sb.writes }; }
  finally { globalThis.fetch = realFetch; process.env = env; }
}

const seeded = () => ({
  "lpc:config:v2": { stores: [STORE] },
  /* No roster yet, so the store takes everyone the report names rather than
     parking them for a manager to claim. */
  [storeKey(STORE.id)]: { roster: [], months: {}, rev: 3 },
});

// ---- the four hours of 500s: a real message, all the way through ----
test("a report addressed to a store is read, filed and written", async () => {
  const { out, db } = await run(seeded(), message({
    to: `lpc-classicmazda@hollercrmreports.com`,
    subject: "Daily Internet Delivery", filename: "delivery-internet.csv", csv: CSV,
  }));
  // A ReferenceError anywhere in the handler lands here as a 500, which is
  // exactly the shape the live failure took.
  assert.equal(out.code, 200, JSON.stringify(out.body));
  assert.equal(out.body.ok, true, JSON.stringify(out.body));
  assert.equal(out.body.stores[0].store, STORE.id, JSON.stringify(out.body.stores));
  const wrote = db.get(storeKey(STORE.id));
  assert.equal(wrote.rev, 4, "the save should have moved the revision on");
  assert.ok(JSON.stringify(wrote.months).includes("fin smith"), Object.keys(wrote.months));
});

// ---- and the address is what places a CSV, so mis-addressing must be refused ----
test("a CSV sent to an address that names no store is refused, not guessed", async () => {
  const { out } = await run(seeded(), message({
    to: "reports@hollercrmreports.com",
    subject: "Daily Internet Delivery", filename: "delivery-internet.csv", csv: CSV,
  }));
  assert.equal(out.code, 422, JSON.stringify(out.body));
  assert.equal(out.body.ok, false, JSON.stringify(out.body));
});

// ---- a message carrying nothing is not a failure ----
test("a message with no attachment is not an error", async () => {
  const { out } = await run(seeded(), Buffer.from(
    ["From: a@b.c", "To: lpc-classicmazda@hollercrmreports.com", "Subject: fyi",
     "Content-Type: text/plain", "", "no report today", ""].join("\r\n"), "utf8"));
  assert.equal(out.code, 200, JSON.stringify(out.body));
  assert.equal(out.body.ok, true, JSON.stringify(out.body));
});

// ---- the secret still guards the door ----
test("a request without the shared secret gets nowhere", async () => {
  const sb = fakeSupabase(seeded());
  const realFetch = globalThis.fetch;
  globalThis.fetch = sb.fetch;
  process.env.INGEST_SECRET = SECRET;
  try {
    const out = await call(Buffer.from("", "utf8"), { "x-ingest-secret": "wrong" });
    assert.equal(out.code, 401, JSON.stringify(out.body));
  } finally { globalThis.fetch = realFetch; }
});

// ---- the board row names everyone who can claim a name, not only the wall ----
test("a refreshed board row lists every roster person under people, whatever their role", async () => {
  const seed = seeded();
  seed[storeKey(STORE.id)] = {
    rev: 3, months: {},
    roster: [
      { id: "p-fin", name: "Fin Smith", roleId: "sales" },
      { id: "p-jo", name: "Jo Manager", roleId: "manager" },
      { id: "p-test", name: "Test Account", roleId: null },
      { id: "p-old", name: "Old Timer", roleId: "sales" },
    ],
    departed: [{ id: "p-old", name: "Old Timer" }],
  };
  /* A wall that has been opened once, so the pipeline refreshes it. */
  seed[boardKey(STORE.id)] = { storeId: STORE.id, roles: [{ id: "sales" }], roster: [], months: {} };
  const { out, db } = await run(seed, message({
    to: `lpc-classicmazda@hollercrmreports.com`,
    subject: "Daily Internet Delivery", filename: "delivery-internet.csv", csv: CSV,
  }));
  assert.equal(out.code, 200, JSON.stringify(out.body));
  const board = db.get(boardKey(STORE.id));
  assert.deepEqual(board.roster.map((r) => r.id), ["p-fin"], "the wall keeps the board roles only");
  assert.deepEqual(board.people.map((r) => r.id).sort(), ["p-fin", "p-jo", "p-test"], "everyone still on the roster can claim a name");
  assert.ok(!board.people.some((r) => r.id === "p-old"), "the departed cannot");
});

test("video attachments only advance qualified private MTD counts and never publish them", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-31T18:00:00Z") });
  const initial = seeded();
  const other = { id: "fictional-other", name: "Fictional Other" };
  initial["lpc:config:v2"].stores.push(other);
  initial[storeKey(other.id)] = { roster: [], months: { "2025-10": { stats: {} } } };
  initial[storeKey(STORE.id)].months["2025-10"] = { stats: {}, videoTotals: { bhVideoPct: { videos: 8, of: 10 } } };
  initial[boardKey(STORE.id)] = { roles: [{ id: "sales" }] };
  const month = "2026-12";
  const file = (start, end) => `video-${start}_to_${end}.csv`;
  const pair = (videos, of, through = "2026-12-30") => ({ videos, of, from: "2026-12-01", through });
  const report = (value, filename = file("2026-12-01", "2026-12-30"), tail = []) => message({
    to: "lpc-classicmazda@hollercrmreports.com", subject: "Video", filename,
    csv: ["User,BH Lead,,,Engaged,,",
      "User,Opps,Personalized Video,Personalized Video %,Opps,Personalized Video,Personalized Video %",
      `Fin Smith,717,${value},0.57,1445,${value === "" ? "" : "406"},0.28`,
      `Grand Total,717,${value},0.57,1445,${value === "" ? "" : "406"},0.28`, ...tail].join("\n"),
  });
  const appointment = await run(initial, message({
    to: "lpc-classicmazda@hollercrmreports.com", subject: "Appointment video", filename: "appointment-2026-12-01_to_2026-12-30.csv",
    csv: ["User,Appt Data,Appt Video", "User,Total Scheduled,Video Day of Appt",
      "Fin Smith,3,1", "Fictional Unlinked,400,216", "Grand Total,403,217"].join("\n"),
  }));
  assert.equal(appointment.out.code, 200, JSON.stringify(appointment.out.body));
  let seed = Object.fromEntries(appointment.db);
  for (const [value, name, through, expected, tail] of [
    ["412", undefined, "2026-12-30", 412],
    ["412", undefined, "2026-12-30", 412],
    ["1", undefined, "2026-12-30", 412], // no verified revision for the same window
    ["1", file("2026-12-10", "2026-12-11"), "2026-12-30", 412],
    ["1", file("2026-12-31", "2026-12-01"), "2026-12-30", 412],
    ["1", file("2026-12-01", "2026-12-29"), "2026-12-30", 412],
    ["", file("2026-12-01", "2026-12-31"), "2026-12-30", 412],
    ["2", file("2026-12-01", "2026-12-31"), "2026-12-30", 412, ['"Team subtotal']],
    ["0", file("2026-12-01", "2026-12-31"), "2026-12-31", 0],
    ["412", undefined, "2026-12-31", 0],
    ["412", "video.csv", "2026-12-31", 0],
  ]) {
    const { out, db } = await run(seed, report(value, name, tail));
    assert.equal(out.code, 200, JSON.stringify(out.body));
    const doc = db.get(storeKey(STORE.id));
    assert.deepEqual(doc.months[month].videoTotals,
      { apptVideoDayPct: pair(217, 403), bhVideoPct: pair(expected, 717, through), engagedVideoPct: pair(406, 1445, through) });
    assert.deepEqual(doc.months["2025-10"], initial[storeKey(STORE.id)].months["2025-10"]);
    assert.deepEqual(db.get(storeKey(other.id)), initial[storeKey(other.id)]);
    assert.doesNotMatch(JSON.stringify(db.get(boardKey(STORE.id))), /videoTotals/);
    seed = Object.fromEntries(db);
  }
});

test("explicit fully prior-month video ranges leave current email import state untouched", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2027-01-01T18:00:00Z") });
  const initial = seeded();
  initial[storeKey(STORE.id)].roster = [{ id: "p-fin", name: "Fin Smith", roleId: "sales" }];
  initial[boardKey(STORE.id)] = { roles: [{ id: "sales" }] };
  const send = (seed, type, coverage, count) => run(seed, message({
    to: "lpc-classicmazda@hollercrmreports.com", subject: type,
    filename: [type, coverage].filter(Boolean).join("-") + ".csv",
    csv: (type === "appointment" ? [
      "User,Appt Data,Appt Video,", "User,Total Scheduled,Video Day of Appt,Video Day of Appt %",
      ...["Fin Smith", "Fictional Unlinked", "Grand Total"].map((name, i) =>
        i === 1 ? `${name},0,0,0` : `${name},10,${count},${count / 10}`),
    ] : [
      "User,BH Lead,,,Engaged,,",
      "User,Opps,Personalized Video,Personalized Video %,Opps,Personalized Video,Personalized Video %",
      ...["Fin Smith", "Fictional Unlinked", "Grand Total"].map((name, i) =>
        i === 1 ? `${name},0,0,0,0,0,0` : `${name},10,${count},${count / 10},10,${count},${count / 10}`),
    ]).join("\n"),
  }));
  for (const [type, metric, olderCount] of [["appointment", "apptVideoDayPct", 7], ["video", "bhVideoPct", 8]]) {
    const prior = "2026-12-01_to_2026-12-31";
    const before = await send(initial, type, prior, olderCount);
    const current = await send(initial, type, "2027-01-01_to_2027-01-01", 2);
    const after = await send(Object.fromEntries(current.db), type, prior, olderCount);
    const currentMonth = current.db.get(storeKey(STORE.id)).months["2027-01"];
    assert.equal(current.out.code, 200, JSON.stringify(current.out.body));
    assert.equal(currentMonth.stats['fin smith'][metric], 0.2);
    assert.equal(currentMonth.videoTotals[metric].videos, 2);
    assert.equal(currentMonth.imports["2027-01-01"][type], true);
    assert.equal(before.out.code, 422, JSON.stringify(before.db.get(storeKey(STORE.id)).months));
    assert.deepEqual(Object.fromEntries(before.db), initial);
    assert.equal(after.out.code, 422);
    assert.deepEqual(after.db, current.db);
    assert.deepEqual(before.writes, []);
    assert.deepEqual(after.writes, []);

    for (const coverage of ["", "2026-12-31", "2026-12-31_to_2026-12-01",
      "2026-12-31_to_2027-01-01", "2027-01-01_to_2027-01-31", "2027-02-01_to_2027-02-01"]) {
      const { out, db } = await send(initial, type, coverage, 3);
      assert.equal(out.code, 200, JSON.stringify(out.body));
      const month = db.get(storeKey(STORE.id)).months["2027-01"];
      assert.equal(month.stats['fin smith'][metric], 0.3);
      assert.equal(month.videoTotals?.[metric], undefined);
    }
  }
});

test("mixed email matches current-only mutations exactly; worker stops on 422", async t => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2027-01-01T18:00:00Z") });
  const key = storeKey(STORE.id);
  const seed = seeded();
  seed[key].roster = [{ id: "p-fin", name: "Fin Smith", roleId: "sales" }];
  const accepted = "appointment-2027-01-01_to_2027-01-01.csv";
  const rejected = "video-2026-12-01_to_2026-12-31.csv";
  const acceptedCsv = ["User,Appt Data,Appt Video,", "User,Total Scheduled,Video Day of Appt,Video Day of Appt %",
    "Fin Smith,10,2,0.2", "Grand Total,10,2,0.2"].join("\n");
  const rejectedCsv = ["User,BH Lead,,,Engaged,,",
    "User,Opps,Personalized Video,Personalized Video %,Opps,Personalized Video,Personalized Video %",
    "Fin Smith,10,8,0.8,10,8,0.8", "Fictional Unlinked,10,7,0.7,10,7,0.7",
    "Grand Total,20,15,0.75,20,15,0.75"].join("\n");
  const current = message({ to: "lpc-classicmazda@hollercrmreports.com", subject: "Reports",
    filename: accepted, csv: acceptedCsv });
  const mixed = Buffer.from(current.toString().replace("--b0undary--", [
    "--b0undary", `Content-Type: text/csv; name="${rejected}"`,
    `Content-Disposition: attachment; filename="${rejected}"`, "", rejectedCsv, "",
    "--b0undary--",
  ].join("\r\n")));
  const control = await run(structuredClone(seed), current);
  const result = await run(structuredClone(seed), mixed);
  assert.equal(control.out.code, 200);
  assert.equal(result.out.code, 422);
  assert.equal(result.out.body.error, "some attachments could not be filed");
  assert.deepEqual(result.out.body.stores, control.out.body.stores);
  assert.deepEqual(result.out.body.stores[0].results.map(x => x.file), [accepted]);
  assert.deepEqual(result.out.body.failures.map(x => x.file), [rejected]);
  assert.deepEqual(result.out.body.skippedFiles, result.out.body.failures);
  const normalized = db => {
    const data = structuredClone(db);
    for (const row of data.get(key).importLog) delete row.id;
    return data;
  };
  assert.deepEqual(normalized(result.db), normalized(control.db));
  assert.deepEqual(result.writes, control.writes);
  for (const destination of [key, restoreKey(STORE.id), reportFileKey(STORE.id, "2027-01-01", accepted)]) {
    assert.equal(result.writes.filter(k => k === destination).length, 1, destination);
  }
  assert.equal(result.db.get(reportFileKey(STORE.id, "2027-01-01", accepted)).b64,
    control.db.get(reportFileKey(STORE.id, "2027-01-01", accepted)).b64);
  assert.ok(!result.db.has(reportFileKey(STORE.id, "2027-01-01", rejected)));
  assert.deepEqual(result.db.get(key).months["2027-01"].imports, { "2027-01-01": {appointment:true} });

  const logs = t.mock.method(console, "error", () => {});
  const realFetch = globalThis.fetch;
  let requests = 0;
  const mail = () => ({ to: "fictional@example.test", raw: new Response(mixed).body });
  const env = { INGEST_URL: "https://fictional.test/ingest", INGEST_SECRET: "fictional" };
  try {
    globalThis.fetch = async () => {
      requests++;
      return new Response(JSON.stringify(result.out.body), { status: 422 });
    };
    await worker.email(mail(), env);
    assert.equal(requests, 1);
    assert.equal(logs.mock.calls[0].arguments[2], 422);
    assert.ok(logs.mock.calls[0].arguments[3].includes(rejected));
    globalThis.fetch = async () => {
      requests++;
      return new Response("fictional failure", { status: 500 });
    };
    await assert.rejects(worker.email(mail(), env), /ingest failed with 500/);
    assert.equal(requests, 2);
    assert.equal(logs.mock.calls[1].arguments[2], 500);
  } finally {
    globalThis.fetch = realFetch;
  }
});
