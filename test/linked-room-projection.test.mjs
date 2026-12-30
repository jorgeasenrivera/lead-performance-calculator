import test from "node:test";
import assert from "node:assert/strict";
import { createLinkedRoomProjection } from "../scripts/sales-room-contract/linked-room-projection.mjs";

const secret = "disposable-linked-projection-fixture-only";
const store = "fictional";
const day = "2026-12-28";
const event = { type: "linked-room-committed", store, day, revision: "1" };

function fixture() {
  const destinations = [
    { platform: "ios", id: "ios", store, personId: "person" },
    { platform: "android", id: "android", store, personId: "person", room: "floor" },
    { platform: "android", id: "android", store, personId: "person", room: "line" },
    { platform: "android", id: "foreign", store: "other", personId: "person", room: "line" },
  ];
  const snapshot = {
    store, day, revision: "1", at: "2026-12-28T19:00:00Z", destinations,
    config: { stores: [{ id: store, rooms: { floor: true, line: true } }] },
    floor: { line: [{ id: "person", status: "lunch" }] },
    phone: { line: [{ id: "person", status: "lunch" }], stations: { "1": { id: "person" } } },
  };
  const sent = [];
  const ledger = new Map();
  const reserved = new Map();
  const port = {
    read: async () => snapshot,
    pending: async (id) => reserved.has(id),
    acknowledged: async (id) => ledger.get(id),
    advance: async (id, revision, state) => { ledger.set(id, { revision, state }); reserved.delete(id); },
    reserve: async (delivery) => {
      if (reserved.has(delivery.id)) return false;
      reserved.set(delivery.id, delivery);
      return true;
    },
    release: async ({ id }) => { reserved.delete(id); },
    dispatch: async (delivery) => { sent.push(delivery); return "acknowledged"; },
  };
  let calls = 0;
  const project = createLinkedRoomProjection({ secret, coordinate: async (_, callback) => { calls++; return callback(port); } });
  return { snapshot, sent, port, calls: () => calls, run: (overrides = {}) => project({ serviceSecret: secret, event, ...overrides }) };
}

test("rejects unauthorized calls before reading; leaves legacy events with their existing route", async () => {
  const { run, calls } = fixture();
  for (const serviceSecret of [undefined, "wrong", {}, "fictional-wall-key"]) {
    assert.equal((await run({ serviceSecret })).state, "unauthorized");
  }
  assert.equal((await run({ event: { type: "UPDATE", table: "floor_public" } })).state, "ignored");
  assert.equal((await run({ event: { ...event, revision: "0" } })).state, "invalid");
  assert.equal(calls(), 0);
});

test("Return cannot be overwritten by delayed Lunch; one iOS and two Android destinations", async () => {
  const { run, snapshot, sent } = fixture();
  assert.equal((await run()).state, "processed");
  assert.deepEqual(sent.map(({ channel }) => channel), ["merged", "floor", "line"]);
  assert.equal(sent[0].state.floor.status, "lunch");
  assert.equal(sent[2].state.desks[0].mine, true);
  snapshot.revision = "2";
  snapshot.floor.line[0].status = "waiting";
  snapshot.phone.line[0].status = "waiting";
  const back = { ...event, revision: "2" };
  assert.equal((await run({ event: back })).state, "processed");
  assert.equal((await run()).state, "stale");
  assert.equal((await run({ event: back })).state, "processed");
  assert.equal(sent.length, 6);
  assert.equal(sent[3].state.floor.status, "up");
  assert.equal(sent[5].state.state, "desk");
  snapshot.revision = "3";
  await run({ event: { ...event, revision: "3" } });
  assert.equal(sent.length, 6);
});

test("unknown room data or scope refuses without sending or ending a lane", async () => {
  const { run, snapshot, sent, port } = fixture();
  assert.equal((await run({ event: { ...event, revision: "2" } })).state, "unavailable");
  snapshot.phone = null;
  assert.equal((await run()).state, "unavailable");
  snapshot.phone = { line: [] };
  snapshot.config.stores[0].rooms.line = false;
  assert.equal((await run()).state, "refused");
  port.read = async () => { throw Error("offline"); };
  assert.equal((await run()).state, "unavailable");
  assert.deepEqual(sent, []);
});

test("definite outage is retryable; ambiguous send never auto-replays that destination", async () => {
  const { run, sent, port } = fixture();
  const dispatch = port.dispatch;
  port.dispatch = async () => "not-sent";
  assert.equal((await run()).state, "unavailable");
  port.dispatch = async (delivery) => { await dispatch(delivery); throw Error("timeout"); };
  assert.equal((await run()).state, "uncertain");
  port.dispatch = dispatch;
  assert.equal((await run()).state, "uncertain");
  assert.equal((await run()).state, "uncertain");
  assert.deepEqual(sent.map(({ channel }) => channel), ["merged", "floor", "line"]);
});
