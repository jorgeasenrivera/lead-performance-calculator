import test from "node:test";
import assert from "node:assert/strict";
import {createProtectedRoomAdapter, resolveRoomActor} from "../scripts/sales-room-contract/protected-room-adapter.mjs";

const store = "fictional", day = "2026-12-28";
const legacySecret = "fictional-legacy-credential-only-0001";
const linkedSecret = "fictional-linked-credential-only-0002";
const body = {schema: "public", type: "UPDATE", table: "floor_public",
  record: {id: store + ":" + day, data: {line: [{id: "person", status: "lunch"}]}}};

test("legacy and linked producers share receipts and project coherent current rooms", async () => {
  const sent = [], receipts = new Map(), reservations = new Set();
  const snapshot = {store, day, revision: "2", at: day + "T19:00:00Z",
    config: {stores: [{id: store, rooms: {floor: true, line: true}}]},
    floor: {line: [{id: "person", status: "waiting"}]},
    phone: {line: [{id: "person", status: "waiting"}], stations: {"1": {id: "person"}}},
    destinations: [
      {id: "device-ios", platform: "ios", store, personId: "person"},
      ...["floor", "line"].map(room => ({id: "device-android", platform: "android", store, personId: "person", room}))
    ]};
  let reads = 0;
  const port = {
    read: async () => { reads++; return snapshot; },
    pending: async id => reservations.has(id),
    acknowledged: async id => receipts.get(id),
    reserve: async ({id}) => { reservations.add(id); return true; },
    dispatch: async delivery => { sent.push(delivery); return "acknowledged"; },
    advance: async (id, revision, state) => { receipts.set(id, {revision, state}); reservations.delete(id); },
    release: async ({id}) => reservations.delete(id)
  };
  const api = createProtectedRoomAdapter({legacySecret, linkedSecret, coordinate: async (scope, action) => {
    assert.deepEqual(scope, {store, day});
    return action(port);
  }});
  const legacy = () => api.legacy({serviceSecret: legacySecret, body});
  const linked = revision => api.linked({serviceSecret: linkedSecret,
    event: {type: "linked-room-committed", store, day, revision}});
  assert.equal((await legacy()).state, "processed");
  assert.equal(reads, 1);
  assert.equal(sent.length, 3);
  assert.equal(sent[0].state.floor.status, "up");
  assert.equal(sent[0].state.phone.state, "desk");
  assert.equal((await linked("2")).state, "processed");
  // Publish a newer Return through the linked producer before a duplicate
  // old Lunch callback arrives through the legacy producer.
  snapshot.revision = "3";
  snapshot.phone.stations = {"2": {id: "person"}};
  assert.equal((await linked("3")).state, "processed");
  const afterReturn = sent.length;
  assert.ok(afterReturn > 3);
  assert.equal((await linked("1")).state, "stale");
  assert.equal((await legacy()).state, "processed");
  assert.equal((await legacy()).state, "processed");
  assert.equal(sent.length, afterReturn);
  assert.ok(sent.every(delivery => delivery.revision !== "1"));
});

test("both credentials refuse the other producer before storage access", async () => {
  const api = createProtectedRoomAdapter({legacySecret, linkedSecret,
    coordinate: () => assert.fail("unauthenticated storage access")});
  assert.deepEqual(await api.legacy({serviceSecret: linkedSecret, body}), {state: "unauthorized"});
  assert.deepEqual(await api.linked({serviceSecret: legacySecret}), {state: "unauthorized"});
  assert.deepEqual(await api.legacy({serviceSecret: legacySecret,
    body: {...body, record: {id: "ticket:fixture"}}}), {state: "ignored"});
});

test("requires active profile and exactly one scoped link, retaining linked pending staff access", () => {
  const input = {accountId: "account", store,
    profile: {id: "account", active: true, pending: true, stores: []},
    links: [{user_id: "account", store, person_id: "person"}]};
  assert.deepEqual(resolveRoomActor(input), {accountId: "account", personId: "person"});
  assert.equal(resolveRoomActor({...input, links: []}), null);
  assert.equal(resolveRoomActor({...input, links: [...input.links, ...input.links]}), null);
  assert.equal(resolveRoomActor({...input, profile: {...input.profile, active: false}}), null);
  assert.equal(resolveRoomActor({...input, profile: {...input.profile, id: "other"}}), null);
  assert.equal(resolveRoomActor({...input, links: [{...input.links[0], store: "other"}]}), null);
});
