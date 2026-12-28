import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import pg from "pg";
import { createLinkedRoomProjection } from "./linked-room-projection.mjs";
import { acceptExactPhoneOffer } from "./exact-phone-offer.mjs";
import { decidePhone, liveEnvelope } from "../../api/_live-standing.mjs";
import { applyPhoneAction } from "../../api/_phone-action.mjs";
import { applyQueueAction } from "../../api/_queue-action.mjs";
import { contentState, decide } from "../../api/_queue-notify.mjs";
import { fcmStandingMessage, fcmUpMessage } from "../../api/_push-fcm.mjs";
import { localClock } from "../../api/_rooms.mjs";
import { waitingFor } from "../../api/_stations.mjs";

const socket = process.argv[2];
assert.match(socket || "", /^\/workspace\/scratch\/room-contract-pg$/);
const opts = { host: socket, port: 54279, user: "postgres", database: "postgres", password: "" };
const bootstrap = new pg.Client(opts);
await bootstrap.connect();
const database = `room_proof_${process.pid}_${Date.now()}`;
try {
  await bootstrap.query(`create database ${database}`);
} finally {
  await bootstrap.end();
}
opts.database = database;
const [admin, first, second] = Array.from({ length: 3 }, () => new pg.Client(opts));
await Promise.all([admin.connect(), first.connect(), second.connect()]);
const scalar = async (db, sql, args) => (await db.query(sql, args)).rows[0]?.value;
const day = localClock().day;
const store = "fictional";
const scope = `${store}:${day}`;
const account = "account-a";
const actor = "associate-a";
const other = "associate-b";
const config = { stores: [{ id: store, rooms: { floor: true, line: true } }] };
const revision = new Date(Date.now() - 60_000).toISOString();
const waiting = { id: actor, status: "waiting", joinedAt: revision };
const floor = { line: [waiting, { id: other }], history: [] };
const held = { id: actor, at: revision, seen: revision };
const phone = { ...floor, stations: { "1": held }, sits: [{ id: actor, st: "1", in: revision, out: null }] };
const authArgs = [scope, account, actor];
const seal = (value) => createHmac("sha256", "fixture-only-key").update(JSON.stringify(value)).digest("hex");

async function read() {
  return scalar(admin, `select jsonb_build_object(
    'floor', (select to_jsonb(t) from proof_floor t),
    'phone', (select to_jsonb(t) from proof_phone t),
    'pauses',(select count(*) from proof_receipt),
    'claims',(select count(*) from proof_exact_receipt)
  ) as value`);
}
async function seed(p = phone) {
  await admin.query("truncate proof_floor, proof_phone, proof_receipt, proof_exact_receipt, proof_permission");
  await admin.query("insert into proof_floor values ($1,$2,$3)", [scope, floor, revision]);
  await admin.query("insert into proof_phone values ($1,$2,$3)", [scope, p, revision]);
  await admin.query("insert into proof_permission values ($1,$3,$2,true,true,true,true)", authArgs);
}
const presence = (db, op, action, seen, prior = null) => scalar(db,
  "select proof_guarded_presence($1,$2,$3,'floor',$4,$5,$6,$7,$8) as value",
  [...authArgs, op, action, prior, seen.floor.updated_at, seen.phone.updated_at]);
async function waitingOnLock(client) {
  for (let i = 0; i < 120; i++) {
    if (await scalar(admin, "select wait_event_type as value from pg_stat_activity where pid=$1", [client.processID]) === "Lock") return;
    await delay(10);
  }
  assert.fail("separate PostgreSQL session never waited for the lock");
}
async function legacyWrite(table, before, next) {
  assert.ok(["proof_floor", "proof_phone"].includes(table));
  assert.equal((await admin.query(`update ${table} set data=$1, updated_at=clock_timestamp()
    where id=$2 and updated_at=$3`, [next, scope, before.updated_at])).rowCount, 1);
}
function projection(rows) {
  return liveEnvelope({ config, store, date: day, meId: actor, floorRow: rows.floor.data, queueRow: rows.phone.data });
}
function assertAndroid(before, after, floorStatus, phoneStatus) {
  const env = projection(after);
  for (const [room, row, status] of [["floor", "floor", floorStatus], ["line", "phone", phoneStatus]]) {
    const items = decide(before[row].data, after[row].data);
    let item = items.find((entry) => entry.id === actor);
    if (room === "line" && !["up", "nudge", "end"].includes(item?.kind)) {
      item = decidePhone(config, store, before[row].data, after[row].data).find((entry) => entry.id === actor) || item;
    }
    assert.ok(item, `${room} emits an update`);
    assert.notEqual(item.kind, "end");
    const buzz = ["up", "nudge", "offer"].includes(item.kind);
    const state = contentState({ status: item.status || "waiting", ahead: item.ahead ?? 0, up: item.kind === "up" },
      { v: 2, floor: env.floor, phone: env.phone });
    const makeMessage = buzz ? fcmUpMessage : fcmStandingMessage;
    const tag = `${store}:${room}:${actor}`;
    const message = makeMessage({ token: "fixture", title: "In the line", body: "", tag,
      data: { store, kind: room, state: JSON.stringify(state) } });
    assert.equal(message.message.data.kind, buzz ? "up" : "position");
    assert.equal(buzz ? message.message.android.notification.tag : message.message.data.tag, tag);
    assert.equal(JSON.parse(message.message.data.state)[row].status, status);
  }
}

function setupOffer(ms = 12_000) {
  const at = new Date(Date.now() - 500).toISOString();
  const until = new Date(Date.now() + ms).toISOString();
  const command = { store, day, room: "line", desk: "1", offeredAt: at, until, operationId: "offer-op" };
  return { command, open: { ...floor, offers: { "1": { id: actor, at, until } } } };
}

function offerArgs(client, command, { beforeWrite, afterWrite, afterCommit } = {}) {
  return {
    session: "fictional-session", command,
    read: async ({ operationId }) => {
      const auth = (await admin.query("select * from proof_permission where scope=$1 and account=$2", [scope, account])).rows[0];
      const row = (await read()).phone;
      const receiptKey = seal([scope, account, operationId]);
      const receipt = await scalar(admin, "select receipt as value from proof_exact_receipt where scope=$1 and account=$2 and key=$3",
        [scope, account, receiptKey]);
      return { store, day, room: "line", revision: row.updated_at, receiptKey, roomOpen: auth.phone_open, config,
        actor: { active: auth.active, userId: account, personId: auth.person, store }, gate: { ok: auth.gate_ok },
        row: { ...row.data, exactOfferReceipts: receipt ? [receipt] : [] } };
    },
    sealReceipt: ({ receipt }) => seal(Object.values(receipt)),
    verifyReceipt: ({ receipt: { seal: signature, key, personId, desk, offeredAt, until, at } }) =>
      signature === seal([key, personId, desk, offeredAt, until, at]),
    compareAndSwap: async ({ snapshot, row }) => {
      const { exactOfferReceipts, ...data } = row;
      await beforeWrite?.();
      await client.query("begin");
      try {
        const result = await scalar(client, "select proof_guarded_offer($1,$2,$3,$4,$5,$6) as value",
          [...authArgs, snapshot.revision, data, exactOfferReceipts.at(-1)]);
        await afterWrite?.();
        await client.query("commit");
        await afterCommit?.();
        return result;
      } catch (error) {
        await client.query("rollback");
        if (error.code === "P7001") return "conflict";
        throw error;
      }
    },
  };
}

function projectionWorker() {
  const delivered = [];
  const secret = "disposable-fixture-projection-service-only";
  const project = createLinkedRoomProjection({ secret, coordinate: async (_, callback) => {
    await admin.query("select pg_advisory_lock(hashtextextended($1,0))", [scope]);
    try {
      return await callback({
        read: async () => {
          const rows = await read(); // One SQL statement, one primary snapshot.
          return { store, day, at: new Date().toISOString(), revision: String(rows.pauses), config,
            floor: rows.floor.data, phone: rows.phone.data, destinations: [
              { id: "ios", store, platform: "ios", personId: actor },
              { id: "android", store, platform: "android", room: "floor", personId: actor },
              { id: "android", store, platform: "android", room: "line", personId: actor },
            ] };
        },
        pending: (id) => scalar(admin, `select exists (select from linked_room_projection_delivery
          where store=$1 and business_day=$2 and destination=$3 and reserved is not null) as value`, [store, day, id]),
        acknowledged: (id) => scalar(admin, `select jsonb_build_object('revision', acknowledged::text,
          'state', acknowledged_state) as value from linked_room_projection_delivery
          where store=$1 and business_day=$2 and destination=$3 and acknowledged>0`, [store, day, id]),
        reserve: async ({ id, revision, state }) => (await admin.query(`
          insert into linked_room_projection_delivery(store,business_day,destination,reserved,reserved_state)
          values($1,$2,$3,$4,$5) on conflict(store,business_day,destination)
          do update set reserved=excluded.reserved,reserved_state=excluded.reserved_state
          where linked_room_projection_delivery.reserved is null
          and linked_room_projection_delivery.acknowledged < excluded.reserved`, [store, day, id, revision, state])).rowCount === 1,
        advance: async (id, revision) => {
          assert.equal((await admin.query(`update linked_room_projection_delivery
            set acknowledged=reserved,acknowledged_state=reserved_state,reserved=null,reserved_state=null
            where store=$1 and business_day=$2 and destination=$3 and reserved=$4`, [store, day, id, revision])).rowCount, 1);
        },
        release: async ({ id, revision }) => admin.query(`update linked_room_projection_delivery
          set reserved=null,reserved_state=null where store=$1 and business_day=$2 and destination=$3 and reserved=$4`,
          [store, day, id, revision]),
        dispatch: async (delivery) => { delivered.push(delivery); return "acknowledged"; },
      });
    } finally {
      await admin.query("select pg_advisory_unlock(hashtextextended($1,0))", [scope]);
    }
  } });
  return { delivered, run: (revision) => project({ serviceSecret: secret,
    event: { type: "linked-room-committed", store, day, revision } }) };
}

try {
  await admin.query(await readFile(new URL("./atomic-pause.proof.sql", import.meta.url), "utf8"));
  await admin.query(await readFile(new URL("./guarded-adapter.proof.sql", import.meta.url), "utf8"));
  await admin.query(await readFile(new URL("./projection-ledger.proposal.sql", import.meta.url), "utf8"));
  await first.query("set role proof_gateway");
  await second.query("set role proof_staff");
  for (const query of ["select * from proof_exact_receipt", "update proof_phone set data='{}'",
    "select proof_guarded_presence(null,null,null,null,null,null,null,null,null)"]) {
    await assert.rejects(second.query(query), { code: "42501" });
  }
  await second.query("set role proof_gateway");
  await assert.rejects(second.query("select * from proof_receipt"), { code: "42501" });
  await assert.rejects(second.query("select proof_presence(null,null,null,null,null,null,null,null)"), { code: "42501" });
  console.log("Staff cannot call the port or write rooms; gateway receives only the two guarded calls");

  await seed();
  const initial = await read();
  await first.query("begin");
  assert.equal(await presence(first, "pause", "lunch", initial), "committed");
  const replay = presence(second, "pause", "lunch", initial);
  await waitingOnLock(second);
  assert.deepEqual(await read(), initial);
  await first.query("commit");
  assert.equal(await replay, "replay");
  const paused = await read();
  assert.equal(paused.pauses, 1);
  assert.equal(projection(paused).floor.status, "lunch");
  assert.equal(projection(paused).phone.state, "off");
  assert.equal(projection(paused).phone.desks.find((desk) => desk.n === "1").mine, true);
  assert.deepEqual(waitingFor(paused.phone.data).map((p) => p.id), [other]);
  assertAndroid(initial, paused, "lunch", "lunch");

  await first.query("begin");
  assert.equal(await presence(first, "return", "return", paused, "pause"), "committed");
  const racingPause = presence(second, "late", "away", paused);
  await waitingOnLock(second);
  assert.deepEqual(await read(), paused);
  await first.query("commit");
  assert.equal(await racingPause, "stale");
  const returned = await read();
  assert.equal(projection(returned).floor.status, "up");
  assert.equal(projection(returned).phone.state, "desk");
  assert.deepEqual(returned.phone.data.stations, phone.stations);
  assert.deepEqual(returned.phone.data.sits, phone.sits);
  assertAndroid(paused, returned, "up", "waiting");
  const outOfOrder = projection({ floor: paused.floor, phone: returned.phone });
  assert.equal(outOfOrder.floor.status, "lunch");
  assert.equal(outOfOrder.phone.state, "desk");
  console.log("Known rollout blocker reproduced: a delayed Floor webhook's old after-row can mix with the newer Phone state");
  console.log("Independent pause/replay and Return/racing pause lock waits; merged and per-lane projections passed");

  await seed();
  const worker = projectionWorker();
  const start = await read();
  assert.equal(await presence(first, "push-pause", "lunch", start), "committed");
  assert.equal((await worker.run("1")).state, "processed");
  const pushedPause = await read();
  assert.equal(await presence(first, "push-return", "return", pushedPause, "push-pause"), "committed");
  assert.equal((await worker.run("2")).state, "processed");
  assert.equal((await worker.run("1")).state, "stale");
  assert.equal((await worker.run("2")).state, "processed");
  assert.deepEqual(worker.delivered.map(({ channel, revision }) => [channel, revision]), [
    ["merged", "1"], ["floor", "1"], ["line", "1"], ["merged", "2"], ["floor", "2"], ["line", "2"],
  ]);
  assert.equal(worker.delivered[3].state.floor.status, "up");
  assert.equal(worker.delivered[5].state.state, "desk");
  console.log("Fenced end-to-end projection: coherent PostgreSQL rows and durable acknowledgements reject delayed Lunch and duplicates");

  await seed();
  const beforeLegacy = await read();
  await admin.query("begin");
  await legacyWrite("proof_floor", beforeLegacy.floor, applyQueueAction(floor, actor, "take", revision).row);
  const losesToLegacy = presence(second, "legacy-race", "away", beforeLegacy);
  await waitingOnLock(second);
  await admin.query("commit");
  assert.equal(await losesToLegacy, "stale");
  assert.equal((await read()).phone.data.line[0].status, "waiting");
  console.log("Legacy guest write wins; linked pause leaves Phone untouched");

  await seed();
  const beforeRevocation = await read();
  await admin.query("begin");
  await admin.query("update proof_permission set active=false");
  const revoked = presence(second, "revoked", "away", beforeRevocation);
  await waitingOnLock(second);
  await admin.query("commit");
  assert.equal(await revoked, "unauthorized");
  assert.deepEqual(await read(), beforeRevocation);
  console.log("Concurrent revocation wins before room mutation");

  const { command, open } = setupOffer();
  await seed(open);
  const beforeOffer = await read();
  const lostResponse = await acceptExactPhoneOffer(offerArgs(first, command, {
    afterWrite: async () => assert.deepEqual(await read(), beforeOffer),
    afterCommit: () => { throw Error("fictional transport loss"); },
  }));
  assert.equal(lostResponse.state, "unknown");
  const claim = await read();
  assert.equal(claim.claims, 1);
  assert.equal(projection(claim).phone.state, "desk");
  assert.equal(projection(claim).phone.desk, "1");
  const departed = applyPhoneAction(config, store, claim.phone.data, actor, "leave-desk", new Date().toISOString());
  assert.equal(departed.changed, true);
  await legacyWrite("proof_phone", claim.phone, departed.row);
  assert.equal((await acceptExactPhoneOffer(offerArgs(second, command))).replay, true);
  const afterLeave = await read();
  assert.equal(afterLeave.claims, 1);
  assert.deepEqual(afterLeave.phone.data.stations, {});
  await admin.query("update proof_permission set active=false");
  assert.equal((await acceptExactPhoneOffer(offerArgs(second, command))).why, "unauthorized");
  console.log("Commit visibility before response, lost response, Native leave and private receipt replay passed");

  const failed = setupOffer();
  await seed(failed.open);
  const beforeFailure = await read();
  const failure = await acceptExactPhoneOffer(offerArgs(first, failed.command, {
    afterWrite: () => { throw Error("fictional adapter failure before commit"); },
  }));
  assert.equal(failure.state, "unknown");
  assert.deepEqual(await read(), beforeFailure);
  assert.equal((await acceptExactPhoneOffer(offerArgs(second, failed.command))).replay, false);
  console.log("Rollback before response and successful same-key retry on another session passed");

  const gated = setupOffer();
  await seed(gated.open);
  const beforeGate = await read();
  let signalReady;
  let release;
  const reached = new Promise((resolve) => { signalReady = resolve; });
  const proceed = new Promise((resolve) => { release = resolve; });
  const losesGate = acceptExactPhoneOffer(offerArgs(first, gated.command, {
    beforeWrite: async () => { signalReady(); await proceed; },
  }));
  await reached;
  await admin.query("begin");
  await admin.query("update proof_permission set gate_ok=false");
  release();
  await waitingOnLock(first);
  await admin.query("commit");
  assert.equal((await losesGate).why, "below-standard");
  assert.deepEqual(await read(), beforeGate);
  console.log("Concurrent gate change wins after helper read and before claim");

  const swapped = setupOffer();
  await seed(swapped.open);
  let swapCalls = 0;
  const notSubstituted = await acceptExactPhoneOffer(offerArgs(first, swapped.command, {
    beforeWrite: async () => {
      swapCalls++;
      const previous = (await read()).phone;
      const replaced = {...previous.data, offers: {"2": previous.data.offers["1"]}};
      await legacyWrite("proof_phone", previous, replaced);
    },
  }));
  assert.equal(notSubstituted.why, "offer-changed");
  assert.equal(swapCalls, 1);
  assert.equal((await read()).claims, 0);
  assert.equal((await read()).phone.data.offers["2"].id, actor);
  const occupied = setupOffer();
  await seed({...occupied.open, stations: {"2": held}});
  assert.equal((await acceptExactPhoneOffer(offerArgs(first, occupied.command))).why, "already-seated");
  assert.equal((await read()).phone.data.stations["2"].id, actor);
  const scoped = setupOffer();
  await seed(scoped.open);
  assert.equal((await acceptExactPhoneOffer(offerArgs(first, {...scoped.command, store: "elsewhere"}))).why, "unauthorized");
  assert.equal((await acceptExactPhoneOffer(offerArgs(first, {...scoped.command, day: "2000-01-01"}))).why, "wrong-day");
  assert.equal((await read()).claims, 0);
  console.log("CAS replacement desk, existing held seat, wrong store/day all refused without a write");

  const legacyDeadline = setupOffer(1000);
  await seed(legacyDeadline.open);
  const current = (await read()).phone;
  const legacyPlan = applyPhoneAction(config, store, current.data, actor, "take-desk",
    new Date().toISOString(), {desk:"1"});
  assert.equal(legacyPlan.changed, true);
  await admin.query("begin");
  await admin.query("select id from proof_phone where id=$1 for update", [scope]);
  await first.query("reset role");
  const legacyPatch = first.query("update proof_phone set data=$1,updated_at=clock_timestamp() where id=$2 and updated_at=$3",
    [legacyPlan.row, scope, current.updated_at]);
  await waitingOnLock(first);
  await delay(Math.max(0, Date.parse(legacyDeadline.command.until)-Date.now())+100);
  await admin.query("commit");
  assert.equal((await legacyPatch).rowCount,1);
  await first.query("set role proof_gateway");
  assert.equal((await read()).phone.data.stations["1"].id,actor);
  console.log("Existing revision-only PATCH reproduces accepting an expired offer after lock wait");

  const short = setupOffer(1200);
  await seed(short.open);
  const beforeExpiry = await read();
  const expired = await acceptExactPhoneOffer(offerArgs(first, short.command, {
    afterWrite: async () => {
      assert.deepEqual(await read(), beforeExpiry);
      await delay(Math.max(0, Date.parse(short.command.until) - Date.now()) + 150);
    },
  }));
  assert.equal(expired.why, "offer-changed");
  assert.deepEqual(await read(), beforeExpiry);
  console.log("Deadline crossing after SQL write but before COMMIT rolls back desk and receipt");
} finally {
  await Promise.allSettled([admin.end(), first.end(), second.end()]);
}
