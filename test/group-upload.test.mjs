import { test } from "node:test";
import assert from "node:assert";
import { handle } from "../api/group-upload.mjs";
import { exportDay, planGroup, readGroupFile } from "../api/_group-upload.mjs";
import { videoRing } from "../api/_video-totals.mjs";
import { filing } from "../api/ingest.mjs";
import { notOurPeople } from "../src/not-our-people.mjs";
import Papa from "papaparse";
import { storeKey } from "../api/_store-keys.mjs";
import { VIDEO_TOP, v, video, appt } from "../scripts/group-upload/fixture.mjs";

function rig({ admin = true, today = "2027-01-02" } = {}) {
  const person = (name) => ({ id: name.toLowerCase().replace(" ", "-"), name, roleId: "r" });
  const db = new Map(Object.entries({
    "lpc:config:v2": { stores: [{ id: "n", name: "North Store" }, { id: "s", name: "South Store" }, { id: "w", name: "West Store" }, { id: "e", name: "Empty Store" }] },
    [storeKey("n")]: { rev: 4, roster: [person("Pat Blue"), person("Sam Green")], months: { "2027-01": { stats: { "pat blue": { displayName: "Pat Blue", units: 3, bhVideoPct: 11 } }, names: {}, imports: {} } } },
    [storeKey("s")]: { rev: 1, roster: [person("Lee Gray")], months: {} },
    [storeKey("w")]: { rev: 1, roster: [person("Ana West")], months: {} },
    [storeKey("e")]: { rev: 1, roster: [], months: {} },
  }));
  const boards = []; let n = 0;
  const deps = {
    caller: async () => (admin === null ? null : { admin, name: "Jo Admin" }),
    get: async (k) => structuredClone(db.get(k) ?? null), put: async (k, x) => { db.set(k, structuredClone(x)); },
    swap: async (k, fn) => { const cur = db.get(k); if (!cur) return { ok: false, why: "row does not exist" }; db.set(k, { ...fn(structuredClone(cur)), rev: cur.rev + 1 }); return { ok: true }; },
    board: async (id) => { boards.push(id); }, today: () => deps.day, day: today, now: () => `${deps.day}T14:00:00.000Z`, id: () => `up${++n}`,
  };
  const call = async (body, method = "POST") => {
    const res = { code: 0, out: null, status(c) { this.code = c; return this; }, json(o) { this.out = o; return this; } };
    await handle({ method, headers: {}, body }, res, deps);
    return res;
  };
  return { db, call, boards, deps, store: (id) => db.get(storeKey(id)) };
}
const file = (files, more = {}) => ({ action: "file", files, ...more });

test("only a group admin gets in, and nothing is written for anybody else", async () => {
  for (const [admin, code] of [[null, 401], [false, 403]]) {
    const r = rig({ admin }); const before = JSON.stringify([...r.db]);
    assert.equal((await r.call(file([video(), appt()]))).code, code);
    assert.equal(JSON.stringify([...r.db]), before);
  }
});

test("both files land at every store, and the store's rate is its Total row", async () => {
  const r = rig(); const res = await r.call(file([video(), appt()]));
  assert.equal(res.code, 200);
  const by = Object.fromEntries(res.out.upload.stores.map((s) => [s.id, s]));
  assert.deepEqual([by.n.status, by.s.status, by.w.status, by.e.status], ["ready", "ready", "missing", "setup"]);
  assert.deepEqual(res.out.upload.unknown, ["Somewhere Else"]);
  const M = r.store("n").months["2027-01"];
  // 16 from the Total row. The two people add up to 20, because they share deals.
  assert.deepEqual(M.videoTotals.bhVideoPct, { videos: 6, of: 16, from: "2027-01-01", through: "2027-01-02", group: "2027-01-02" });
  assert.equal(videoRing(M, "bhVideoPct", "2027-01", 99).rate, 6 / 16);
  assert.equal(M.videoTotals.apptVideoDayPct.of, 5);
  assert.equal(M.stats["pat blue"].bhVideoPct, 50);
  assert.equal(M.stats["pat blue"].units, 3, "what another report filed stays");
  assert.deepEqual(M.imports["2027-01-02"], { appointment: true, video: true });
  assert.deepEqual([...r.boards].sort(), ["n", "s"]);
});

test("a store with no appointments yet is done, a stranger is held, and a stranger with nothing is dropped", async () => {
  const r = rig(); const res = await r.call(file([video(), appt()]));
  const s = r.store("s"), out = res.out.upload.stores.find((x) => x.id === "s");
  assert.equal(out.quiet, true); assert.equal(out.appointment, 0);
  assert.equal(s.months["2027-01"].imports["2027-01-02"].appointment, true);
  assert.deepEqual(out.held, ["New Face"]);
  assert.equal(s.months["2027-01"].stats["new face"], undefined);
  assert.equal(JSON.stringify(s).includes("Zero Row"), false);
});

test("one file on its own is fine and says what the other still owes", async () => {
  const r = rig(); const res = await r.call(file([appt()]));
  assert.equal(res.code, 200);
  assert.equal(res.out.upload.stores.find((x) => x.id === "n").video, null);
  assert.equal(r.store("n").months["2027-01"].imports["2027-01-02"].video, undefined);
});

test("the wrong file stops everything and says which one and why", async () => {
  const top = (t) => t.text.split("\r\n").map((l) => l.replace(/^(\ufeff?)[^,]*,/, "$1")).join("\r\n");
  const store = { name: "Custom-Video Report - Store 2027-01-02.csv", text: [VIDEO_TOP[0], VIDEO_TOP[1], v("North Store", "Total", [1, 1], [1, 1])].map((l) => l.replace(/^([^,]*),[^,]*/, "$1")).join("\n") };
  for (const [files, says] of [
    [[store], /Store version/], [[{ name: "Standard-Video 2027-01-02.csv", text: top(video()) }], /covers one store/],
    [[{ name: "notes 2027-01-02.csv", text: "a,b\n1,2" }], /isn't the group/], [[{ ...video(), name: "video.csv" }], /no export date/],
    [[video("2027-01-01"), appt()], /different days/], [[video(), video()], /two Video files/], [[video("2027-01-03")], /future/],
    [[video()], /only go into the month/, "2026-11"],
  ]) {
    const r = rig(); const before = JSON.stringify([...r.db]);
    const res = await r.call(file(files, { month: says.source.includes("only go") ? "2026-11" : undefined }));
    assert.equal(res.out.ok, false, String(says)); assert.match(res.out.plan.errors.join(" "), says);
    assert.equal(JSON.stringify([...r.db]), before, "nothing was written");
  }
});

test("a Total row that doesn't add up holds that store back and lets the rest through", async () => {
  const bad = video(); bad.text = bad.text.replace(v("North Store", "Total", [16, 6], [8, 2]), v("North Store", "Total", [16, 60], [8, 2]));
  const r = rig(); const res = await r.call(file([bad, appt()]));
  assert.equal(res.out.upload.stores.find((x) => x.id === "n").status, "problem");
  assert.equal(r.store("n").rev, 4); assert.equal(r.store("s").rev, 2);
});

test("totals that fell wait for a yes, and an older export never lands on a newer one", async () => {
  const r = rig({ today: "2027-01-09" });
  await r.call(file([video("2027-01-08", 3)]));
  const lower = await r.call(file([video("2027-01-09", 1)]));
  assert.equal(lower.out.ok, false); assert.match(lower.out.plan.warnings[0], /lower than your last upload/);
  assert.equal((await r.call(file([video("2027-01-09", 1)], { confirm: true }))).code, 200);
  const old = await r.call(file([video("2027-01-07", 9)], { confirm: true }));
  assert.equal(old.out.ok, false); assert.match(old.out.plan.errors[0], /newer Video report from 2027-01-09/);
});

test("last month's file on the 2nd can be sent to last month, and is caught if it isn't", async () => {
  const r = rig({ today: "2026-12-31" });
  await r.call(file([video("2026-12-31", 5)]));
  r.deps.day = "2027-01-02";
  const caught = await r.call(file([video("2027-01-02", 5)]));
  assert.equal(caught.out.ok, false); assert.match(caught.out.plan.warnings[0], /last month/);
  const sent = await r.call(file([video("2027-01-02", 5)], { month: "2026-12" }));
  assert.equal(sent.code, 200);
  assert.equal(r.store("n").months["2026-12"].videoTotals.bhVideoPct.through, "2026-12-31");
  assert.equal(r.store("n").months["2027-01"].videoTotals, undefined);
});

test("undo puts every store back and leaves what landed since", async () => {
  const r = rig(); const was = structuredClone(r.store("n").months);
  const { out } = await r.call(file([video(), appt()]));
  const n = r.store("n"); n.months["2027-01"].stats["pat blue"].units = 7;
  n.months["2027-01"].stats["sam green"].bhVideoPct = 42;
  const res = await r.call({ action: "undo", id: out.upload.id });
  assert.equal(res.code, 200);
  const M = r.store("n").months["2027-01"];
  assert.equal(M.stats["pat blue"].bhVideoPct, was["2027-01"].stats["pat blue"].bhVideoPct);
  assert.equal(M.stats["pat blue"].units, 7); assert.equal(M.stats["sam green"].bhVideoPct, 42);
  assert.equal(M.videoTotals?.bhVideoPct, undefined); assert.equal(M.imports["2027-01-02"]?.video, undefined);
  assert.deepEqual(Object.keys(r.store("s").pendingPeople || {}), []);
  assert.equal(r.store("n").importLog[0].type, "group-undo");
  const list = (await r.call(null, "GET")).out.uploads;
  assert.equal(list[0].undone.by, "Jo Admin");
  assert.equal((await r.call({ action: "undo", id: out.upload.id })).code, 409);
});

const byHand = (r, id, type, t, field, v) => {
  const s = r.store(id), m = s.months["2027-01"];
  s.importLog = [{ id: type + t, type, t, count: 2, by: "Store" }, ...(s.importLog || [])];
  for (const who of ["pat blue", "sam green"]) m.stats[who] = { ...m.stats[who], [field]: v, [type + "Updated"]: t.slice(0, 10) };
};

test("a store's own upload after the file was exported is newer, and stays", async () => {
  const r = rig({ today: "2027-01-03" });
  byHand(r, "n", "video", "2027-01-03T13:00:00Z", "bhVideoPct", 77);
  const { out } = await r.call(file([video(), appt()]));
  const M = r.store("n").months["2027-01"];
  assert.equal(M.stats["pat blue"].bhVideoPct, 77); assert.equal(M.videoTotals.bhVideoPct, undefined);
  assert.equal(M.videoTotals.apptVideoDayPct.of, 5, "the other report still lands");
  assert.deepEqual(out.upload.stores.find((s) => s.id === "n").newer, ["video"]);
});

test("the group file on the same day lands over a store's own, which covers the same day", async () => {
  const r = rig(); byHand(r, "n", "video", "2027-01-02T13:00:00Z", "bhVideoPct", 77);
  await r.call(file([video(), appt()]));
  assert.equal(r.store("n").months["2027-01"].stats["pat blue"].bhVideoPct, 50);
});

test("undo leaves alone a report the store uploaded itself since, matching figures and all", async () => {
  const r = rig(); const { out } = await r.call(file([video(), appt()]));
  byHand(r, "n", "video", "2027-01-02T16:00:00Z", "bhVideoPct", 50);
  await r.call({ action: "undo", id: out.upload.id });
  const M = r.store("n").months["2027-01"];
  assert.equal(M.stats["pat blue"].bhVideoPct, 50, "the same number the group put in, and now the store's own");
  assert.equal(M.stats["pat blue"].apptVideoDayPct, undefined);
  assert.equal(M.videoTotals?.bhVideoPct, undefined);
});

test("a store that can't be saved is named and the others still land", async () => {
  const r = rig(); const swap = r.deps.swap;
  r.deps.swap = async (k, fn) => (k === storeKey("s") ? { ok: false, why: "row kept changing under the import" } : swap(k, fn));
  const res = await r.call(file([video(), appt()]));
  assert.equal(res.code, 200); assert.equal(res.out.ok, false);
  assert.deepEqual(res.out.upload.stores.filter((s) => s.status === "failed").map((s) => s.name), ["South Store"]);
  assert.ok(r.store("n").months["2027-01"].videoTotals);
});

test("the export day comes from the file name or not at all", () => {
  assert.equal(exportDay("Custom-Video Report - Users 2027-01-02 (1).csv"), "2027-01-02");
  for (const n of ["x.csv", "2027-02-31.csv", "2027-01-01 - 2027-01-02.csv"]) assert.equal(exportDay(n), null);
  const plan = planGroup([readGroupFile([["", ""], ["Store", "User"]], "x.csv")], { stores: [], setUp: () => true, today: "2027-01-02" });
  assert.equal(plan.errors.length, 1);
});

/* A store's own Standard export: no Store column, no Total row. */
const standard = (day, from = "North Store") => {
  const rows = Papa.parse(video(day).text.replace("\ufeff", "")).data;
  return { type: "video", fileName: `Standard-Video ${day}.csv`, cleanCsv: true,
    rows: [...rows.slice(0, 2), ...rows.slice(2).filter((x) => x[0] === from && x[1] !== "Total")].map((x) => x.slice(1)) };
};

test("the group's rings hold for their own day, and a store's later file moves them", async () => {
  const r = rig(); await r.call(file([video(), appt()]));
  const ring = (day) => {
    const M = filing.applyToStore(r.store("n"), [standard(day)], "Store", day).next.months["2027-01"];
    return [M.videoTotals.bhVideoPct.of, videoRing(M, "bhVideoPct", [], ["Pat Blue", "Sam Green"], "2027-01").source];
  };
  assert.deepEqual(ring("2027-01-02"), [16, "Store report"], "the same day: the Total row stands over people who share deals");
  assert.deepEqual(ring("2027-01-03"), [20, "Store report"], "the next day: the store's own file is the newer one");
});

test("last month's group rings hold until a later export of last month", async () => {
  const r = rig(); await r.call(file([video(), appt()], { month: "2026-12" }));
  const { videoCoverageUpdates } = await import("../api/_video-totals.mjs");
  const saved = r.store("n").months["2026-12"].videoTotals;
  const moves = (day) => !!videoCoverageUpdates(saved, standard(day).rows, "video", `Standard-Video ${day}.csv`, "2026-12", day).bhVideoPct;
  assert.equal(moves("2027-01-02"), false); assert.equal(moves("2027-01-03"), true);
});

test("a report that doesn't list this store's people stays out", () => {
  const here = (data, people) => notOurPeople([[], [], ...people.map(([name, opps = "4"]) => [name, opps, "0", "0%"])], data);
  const store = { roster: [{ name: "Pat Blue" }, { name: "Sam  Green" }], aliases: { "samuel green": "sam green" }, excluded: ["House Sales", "Kim Red", "Team A"], departed: [{ name: "Old Hand" }] };
  const own = standard("2027-01-02").rows, theirs = standard("2027-01-02", "South Store").rows;
  assert.equal(notOurPeople(own, store), null);
  assert.deepEqual(notOurPeople(theirs, store), ["Lee Gray", "New Face"]);
  assert.equal(here(store, [["Pat Blue"], ["House Sales"], ["Kim Red"], ["Team A"], ["Old Hand"]]), null, "names already turned away say nothing beside somebody who works here");
  assert.deepEqual(here(store, [["Kim Red"], ["Team A"]]), ["Kim Red", "Team A"], "and everything when nobody does, which is how it kept getting through");
  assert.deepEqual(here(store, [["Website Leads"], ["Walk In"]]), ["Website Leads", "Walk In"], "pulled by lead source");
  assert.equal(here(store, [["Pat Blue"], ["Samuel Green"], ["New Hire"]]), null, "one new hire among two, one of them renamed");
  assert.deepEqual(here(store, [["Pat Blue"], ["New One"]]), ["New One"], "half");
  assert.equal(here(store, [["Pat Blue"], ["Never Used", "0"], ["Nor This", ""]]), null, "accounts with nothing in them");
  assert.equal(here({ roster: [] }, [["Anybody"]]), null, "a store's first report");
  assert.equal(here(store, []), null);
});
