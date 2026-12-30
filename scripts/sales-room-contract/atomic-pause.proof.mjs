import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const sql = await readFile(new URL("./atomic-pause.proof.sql", import.meta.url), "utf8");
const db = new PGlite();
const revision = "2026-12-28T16:00:00.000Z";
const scope = "fictional:2026-12-28";
const actor = "associate-a";
const other = "associate-b";
const waiting = { id: actor, status: "waiting", joinedAt: revision };
const held = { id: actor, at: revision, seen: revision };
const sit = { id: actor, st: "1", in: revision, out: null };
const floor = { line: [waiting, { id: other }], history: [] };
const phone = { line: [waiting, { id: other }], stations: { "1": held }, sits: [sit], history: [] };

async function seed(f = floor, p = phone) {
  await db.exec("truncate proof_floor, proof_phone, proof_receipt");
  await db.query("insert into proof_floor values ($1,$2,$3)", [scope, f, revision]);
  if (p) await db.query("insert into proof_phone values ($1,$2,$3)", [scope, p, revision]);
}
async function state() {
  const { rows: [row] } = await db.query(`
    select (select to_jsonb(f) from proof_floor f) as floor,
      (select to_jsonb(p) from proof_phone p) as phone,
      (select count(*)::int from proof_receipt) as receipts`);
  return row;
}
async function act(action, op, prior = null, reviewed = null, origin = "floor") {
  const { rows: [row] } = await db.query("select proof_presence($1,$2,$3,$4,$5,$6,$7,$8) as result",
    [scope, actor, origin, op, action, prior, reviewed?.floor?.updated_at ?? revision, reviewed?.phone?.updated_at ?? revision]);
  return row.result;
}

try {
  await db.exec(sql);
  for (const action of ["lunch", "away"]) {
    await seed();
    assert.equal(await act(action, "pause"), "committed");
    const paused = await state();
    for (const lane of [paused.floor, paused.phone]) {
      assert.equal(lane.data.line[0].status, action);
      assert.equal(lane.data.line[0].joinedAt, revision);
      assert.deepEqual(lane.data.line[1], { id: other });
    }
    assert.deepEqual(paused.phone.data.stations["1"], held);
    assert.deepEqual(paused.phone.data.sits, [sit]);
    assert.equal(await act(action, "pause"), "replay");
    assert.equal(await act(action === "away" ? "lunch" : "away", "pause"), "operation-reused");
    assert.equal(await act("return", "wrong", "unrelated", paused), "not-our-pause");
    assert.equal(await act("return", "back", "pause", paused), "committed");
    assert.equal(await act("return", "back", "pause", paused), "replay");
    const back = await state();
    assert.equal(back.floor.data.line[0].status, "waiting");
    assert.equal(back.phone.data.line[0].status, "waiting");
    assert.deepEqual(back.phone.data.stations["1"], held);
    assert.deepEqual(back.phone.data.sits, [sit]);
    assert.equal(back.receipts, 2);
  }
  console.log("Lunch and Away, both queues, held desk, replay and Return passed");

  await seed(floor, { ...phone, stations: {}, sits: [], offers: { "1": { id: actor, at: revision, passed: [other] } } });
  assert.equal(await act("away", "offered"), "committed");
  const paused = await state();
  assert.deepEqual(paused.phone.data.offers["1"], { id: null, at: revision, passed: [other] });
  assert.equal(await act("return", "back", "offered", paused), "committed");
  assert.equal((await state()).phone.data.offers["1"].id, null);
  console.log("Waiting offer ended without a pass or resurrection");

  await seed(floor, { ...phone, line: [{ id: other }] });
  const nonmember = await state();
  assert.equal(await act("away", "missing-origin", null, null, "line"), "not-in-origin");
  assert.equal(await act("away", "nonmember"), "committed");
  assert.deepEqual((await state()).phone, nonmember.phone);
  await seed(floor, null);
  const missing = await state();
  assert.equal(await act("away", "unknown"), "unavailable");
  assert.deepEqual(await state(), missing);
  await seed({ ...floor, line: [{ ...waiting, status: "customer" }] });
  const busy = await state();
  assert.equal(await act("lunch", "guest"), "not-waiting");
  assert.deepEqual(await state(), busy);
  console.log("Known nonmember, missing row, and active guest refusal passed");

  await seed();
  await db.query("update proof_phone set updated_at = updated_at + interval '1 second'");
  const won = await state();
  assert.equal(await act("away", "manager-race"), "stale");
  assert.deepEqual(await state(), won);
  await seed();
  const race = await Promise.all([act("lunch", "one"), act("away", "two")]);
  assert.deepEqual(race.sort(), ["committed", "stale"]);
  assert.equal((await state()).receipts, 1);
  const heldPause = await state();
  await db.query("update proof_phone set data = data - 'stations', updated_at = updated_at + interval '1 second'");
  const released = await state();
  assert.equal(await act("return", "released", "one", heldPause), "stale");
  assert.equal(await act("return", "released", "one", released), "not-our-pause");
  assert.deepEqual(await state(), released);
  console.log("Stale Manager revision, competing requests, explicit release refusal passed");

  await seed();
  const initial = await state();
  await db.exec(`create function proof_fail() returns trigger language plpgsql as $$
    begin raise exception 'synthetic second write failure'; end; $$;
    create trigger proof_fail before update on proof_phone for each row execute function proof_fail();`);
  await assert.rejects(act("lunch", "fault"), /synthetic second write failure/);
  assert.deepEqual(await state(), initial);
  await db.exec("drop trigger proof_fail on proof_phone");
  assert.equal(await act("lunch", "fault"), "committed");
  console.log("Second write failure rolled back both rows and receipt, exact retry passed");
} finally {
  await db.close();
}
