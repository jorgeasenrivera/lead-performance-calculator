import test from "node:test";
import assert from "node:assert/strict";
import { acceptExactPhoneOffer } from "../scripts/sales-room-contract/exact-phone-offer.mjs";
import { applyPhoneAction } from "../api/_phone-action.mjs";

const offeredAt = "2026-12-28T16:00:00.000Z";
const until = "2026-12-28T16:03:00.000Z";
const command = { store: "demo", day: "2026-12-28", room: "line", desk: "1", offeredAt, until, operationId: "op-a" };
const time = Date.parse(offeredAt) + 1000;

function fixture() {
  const current = {
    store: command.store, day: command.day, room: "line", roomOpen: true,
    actor: { active: true, userId: "account-a", personId: "associate-a", store: "demo" },
    config: { stores: [{ id: "demo", rooms: { line: true } }] },
    gate: { ok: true }, revision: "r1", receiptKey: "opaque-operation-key",
    row: { line: [{ id: "associate-a", status: "waiting" }],
      offers: { "1": { id: "associate-a", at: offeredAt, until } } },
  };
  let writes = 0;
  const args = {
    session: "fictional-session", command, now: () => time,
    read: async () => structuredClone(current),
    sealReceipt: () => "fictional-authenticated-receipt",
    verifyReceipt: ({ receipt }) => receipt.seal === "fictional-authenticated-receipt",
    compareAndSwap: async ({ snapshot, row, before }) => {
      assert.equal(before, until);
      if (snapshot.revision !== current.revision) return "conflict";
      current.row = row;
      current.revision = "r2";
      writes++;
      return "committed";
    },
  };
  return { current, args, writes: () => writes };
}

test("claims the exact offer once and replays without another write", async () => {
  const { current, args, writes } = fixture();
  const out = await Promise.all([acceptExactPhoneOffer(args), acceptExactPhoneOffer(args)]);
  assert.deepEqual(out.map((result) => result.replay).sort(), [false, true]);
  assert.equal(writes(), 1);
  assert.equal(current.row.stations["1"].id, "associate-a");
  assert.equal(current.row.sits[0].via, "line");
  assert.equal(current.row.exactOfferReceipts.length, 1);
  assert.equal(JSON.stringify(current.row).includes("account-a"), false);
  assert.equal((await acceptExactPhoneOffer({ ...args, command: { ...command, desk: "2" } })).why, "operation-reused");
  current.actor.active = false;
  assert.equal((await acceptExactPhoneOffer(args)).why, "unauthorized");
});

test("strict refusal never falls back to a different desk, legacy still does", async () => {
  const { current, args, writes } = fixture();
  const legacy = applyPhoneAction(current.config, "demo", current.row, "associate-a", "take-desk", offeredAt, { desk: "2" });
  assert.equal(legacy.desk, "1");
  assert.equal((await acceptExactPhoneOffer({ ...args, command: { ...command, desk: "2" } })).why, "offer-changed");
  assert.equal(writes(), 0);
});

for (const [label, mutate, expected] of [
  ["inactive actor", (s) => { s.actor.active = false; }, "unauthorized"],
  ["foreign store link", (s) => { s.actor.store = "other"; }, "unauthorized"],
  ["wrong row scope", (s) => { s.day = "2026-12-27"; }, "room-unavailable"],
  ["closed room", (s) => { s.roomOpen = false; }, "room-unavailable"],
  ["open mode", (s) => { s.config.stores[0].stationMode = "open"; }, "room-unavailable"],
  ["reissued offer", (s) => { s.row.offers["1"].at = until; }, "offer-changed"],
  ["different recipient", (s) => { s.row.offers["1"].id = "other"; }, "offer-changed"],
  ["paused associate", (s) => { s.row.line[0].status = "lunch"; }, "not-waiting"],
  ["already seated", (s) => { s.row.stations = { "2": { id: "associate-a" } }; }, "not-waiting"],
  ["manager took the seat", (s) => { s.row.stations = { "1": { id: "other" } }; }, "desk-unavailable"],
  ["below standard", (s) => { s.gate.ok = false; }, "below-standard"],
]) {
  test(label, async () => {
    const { current, args, writes } = fixture();
    mutate(current);
    assert.deepEqual(await acceptExactPhoneOffer(args), { state: "refused", why: expected });
    assert.equal(writes(), 0);
  });
}

test("CAS loss rechecks the current time and offer, including exact expiry", async () => {
  const { args, writes } = fixture();
  let clock = time;
  const result = await acceptExactPhoneOffer({
    ...args, now: () => clock,
    compareAndSwap: async () => {
      clock = Date.parse(until);
      return "conflict";
    },
  });
  assert.equal(result.why, "offer-changed");
  assert.equal(writes(), 0);
});

test("lost write response remains unknown until receipt reconciliation", async () => {
  const { args, writes } = fixture();
  const out = await acceptExactPhoneOffer({
    ...args, compareAndSwap: async (input) => {
      await args.compareAndSwap(input);
      throw Error("synthetic timeout");
    },
  });
  assert.deepEqual(out, { state: "unknown" });
  assert.deepEqual(await acceptExactPhoneOffer(args), { state: "accepted", desk: "1", replay: true });
  assert.equal(writes(), 1);
});

test("Eastern day, read failure and malformed requests fail closed", async () => {
  const { args, writes } = fixture();
  const midnight = Date.parse("2026-12-29T05:00:00.000Z");
  assert.equal((await acceptExactPhoneOffer({ ...args, now: () => midnight })).why, "wrong-day");
  assert.equal((await acceptExactPhoneOffer({ ...args, read: async () => { throw Error("read"); } })).state, "unavailable");
  assert.equal((await acceptExactPhoneOffer({ ...args, command: { ...command, until: "2026-12-28" } })).why, "invalid-command");
  assert.equal(writes(), 0);
});

test("an unauthenticated row receipt never produces an acknowledgement", async () => {
  const { current, args, writes } = fixture();
  current.row.exactOfferReceipts = [{ key: current.receiptKey, personId: current.actor.personId,
    desk: command.desk, offeredAt, until, seal: "forged" }];
  assert.equal((await acceptExactPhoneOffer(args)).state, "unavailable");
  assert.equal(writes(), 0);
});
