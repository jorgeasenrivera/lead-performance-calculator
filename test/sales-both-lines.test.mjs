import { test } from "node:test";
import assert from "node:assert/strict";
import { beginBothDeparture, canLeaveBoth, finishBothDeparture, matchesConfirmedVisit } from "../src/sales-both-lines.mjs";
const scope = { account: "jules", store: "demo", date: "2026-12-18" };
const at = "2026-12-18T21:12:00Z";
const entry = { id: "jules", joinedAt: "2026-12-18T16:04:00Z" };
const on = { enabled: true, entry };
const make = () => beginBothDeparture(scope, { floor: on, phone: on }, at);
function demo() {
  const calls = [];
  const lanes = Object.fromEntries(["floor", "phone"].map(key => {
    const data = { member: true, holdsDesk: key === "phone", entry };
    const state = { data, fail: false, loseReply: false, async read() { return { ...data }; },
      async apply(op) {
        calls.push(key);
        if (state.fail) throw Error("refused");
        data.member = data.holdsDesk = false;
        data.entry = null;
        data[key === "floor" ? "checkoutAt" : "exitAt"] = op.at;
        if (state.loseReply) throw Error("reply lost");
      },
    };
    return [key, state];
  }));
  return { calls, lanes };
}
test("both lines must be on and have a current visit from the linked account", () => {
  assert.equal(canLeaveBoth(scope, { floor: on, phone: { ...on, enabled: false } }), false);
  assert.equal(canLeaveBoth(scope, { floor: on, phone: { enabled: true } }), false);
  assert.equal(canLeaveBoth(scope, { floor: on, phone: { ...on, entry: { ...entry, id: "other" } } }), false);
  assert.ok(make());
});
test("Phone seat clears before the Floor tracker is recorded once", async () => {
  const { calls, lanes } = demo();
  const r = await finishBothDeparture(make(), () => scope, lanes);
  assert.equal(r.outcome, "done");
  assert.deepEqual(calls, ["phone", "floor"]);
  assert.equal(lanes.phone.data.holdsDesk, false);
  assert.equal(lanes.floor.data.checkoutAt, at);
});
test("Phone refusal doesn't touch the Floor", async () => {
  const { calls, lanes } = demo();
  lanes.phone.fail = true;
  const r = await finishBothDeparture(make(), () => scope, lanes);
  assert.equal(r.outcome, "unconfirmed");
  assert.equal(r.room, "phone");
  assert.deepEqual(calls, ["phone"]);
});
test("partial failure retries only the unfinished line", async () => {
  const { calls, lanes } = demo();
  lanes.floor.fail = true;
  const r = await finishBothDeparture(make(), () => scope, lanes);
  assert.equal(r.outcome, "unconfirmed");
  assert.deepEqual(r.operation.confirmed, { phone: true });
  lanes.floor.fail = false;
  const final = await finishBothDeparture(r.operation, () => scope, lanes);
  assert.equal(final.outcome, "done");
  assert.deepEqual(calls, ["phone", "floor", "floor"]);
});
test("lost response with a matching durable receipt is success, not another mutation", async () => {
  const { calls, lanes } = demo();
  lanes.phone.loseReply = lanes.floor.loseReply = true;
  const op = make();
  assert.equal((await finishBothDeparture(op, () => scope, lanes)).outcome, "done");
  assert.equal((await finishBothDeparture(op, () => scope, lanes)).outcome, "done");
  assert.deepEqual(calls, ["phone", "floor"]);
});
test("another checkout, date, or new visit cannot satisfy this confirmation", async () => {
  const { calls, lanes } = demo();
  assert.equal(matchesConfirmedVisit(make(), "phone", { line: [{ ...entry, joinedAt: "changed" }] }), false);
  Object.assign(lanes.phone.data, { member: false, holdsDesk: false, exitAt: "other" });
  assert.equal((await finishBothDeparture(make(), () => scope, lanes)).outcome, "visit-changed");
  assert.deepEqual(calls, []);
});
test("sign-out, store switch, or date rollover while reading stops the second write", async () => {
  for (const key of ["account", "store", "date"]) {
    const { calls, lanes } = demo();
    let current = scope;
    const baseRead = lanes.phone.read.bind(lanes.phone);
    lanes.phone.read = async () => {
      if (!lanes.phone.data.member) current = { ...scope, [key]: "other" };
      return baseRead();
    };
    const r = await finishBothDeparture(make(), () => current, lanes);
    assert.equal(r.outcome, "scope-changed");
    assert.deepEqual(calls, ["phone"]);
  }
});

test("rejoining Phone while Floor saves suppresses the both-lines send-off", async () => {
  const { calls, lanes } = demo();
  const apply = lanes.floor.apply.bind(lanes.floor);
  lanes.floor.apply = async op => {
    await apply(op);
    Object.assign(lanes.phone.data, { member: true, entry: { ...entry, joinedAt: "new" } });
  };
  const r = await finishBothDeparture(make(), () => scope, lanes);
  assert.equal(r.outcome, "visit-changed");
  assert.deepEqual(r.operation.confirmed, {floor:true});
  assert.deepEqual(calls, ["phone", "floor"]);
});
