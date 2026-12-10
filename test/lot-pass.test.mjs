/* Leaving the lot with the app closed (Jorge, 10 December): the pass can mark
   one person away on one store's day and nothing else, and only somebody
   waiting in line is moved. */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { lotKey, mintLotPass, readLotPass, passExpiry, lotExitFloor, lotExitPhone } from "../api/_lot-pass.mjs";

const key = lotKey("server-secret");
const now = "2026-12-10T17:00:00.000Z";
const nowSec = Date.parse(now) / 1000;

test("a pass reads back as what it was minted for, and runs out after the night", () => {
  const pass = mintLotPass({ personId: "p1", store: "classic-mazda", date: "2026-12-10" }, key);
  const got = readLotPass(pass, key, nowSec);
  assert.deepEqual({ ...got, exp: undefined }, { personId: "p1", store: "classic-mazda", date: "2026-12-10", exp: undefined });
  assert.equal(passExpiry("2026-12-10"), Date.parse("2026-12-11T05:00:00Z") / 1000, "1 AM Eastern in winter");
  assert.equal(readLotPass(pass, key, passExpiry("2026-12-10")), null, "spent at its expiry");
});

test("a pass cannot be forged, edited or read with another key", () => {
  const pass = mintLotPass({ personId: "p1", store: "s", date: "2026-12-10" }, key);
  const [body, sig] = pass.split(".");
  const other = Buffer.from(JSON.stringify({ v: 1, p: "p2", s: "s", d: "2026-12-10", e: nowSec + 9999 })).toString("base64url");
  assert.equal(readLotPass(other + "." + sig, key, nowSec), null, "somebody else's name under the same signature");
  assert.equal(readLotPass(pass, lotKey("another-secret"), nowSec), null);
  assert.equal(readLotPass(body, key, nowSec), null);
  assert.equal(readLotPass(pass + ".x", key, nowSec), null);
  assert.equal(readLotPass(null, key, nowSec), null);
  assert.equal(mintLotPass({ personId: "p1", store: "s", date: "today" }, key), null, "a day is a date");
});

const row = (status, extra = {}) => ({ line: [{ id: "p1", label: "Sam", status }, { id: "p2", label: "Ana", status: "waiting" }], history: [], ...extra });

test("Live Floor: only somebody waiting is marked away, and the record says the lot did it", () => {
  const r = lotExitFloor(row("waiting"), "p1", now);
  assert.equal(r.changed, true);
  const p = r.row.line[0];
  assert.equal(p.status, "away"); assert.equal(p.awayReason, "away");
  assert.deepEqual(r.row.history.at(-1), { t: now, action: "away", id: "p1", who: "Sam", by: "self", from: "lot" });
  assert.equal(r.row.line.length, 2, "nobody loses their place");
  assert.equal(r.row.line[1].status, "waiting", "and nobody else moves");
  assert.equal(lotExitFloor(row("customer"), "p1", now).changed, false, "a test drive is left alone");
  assert.equal(lotExitFloor(row("lunch"), "p1", now).changed, false);
  assert.equal(lotExitFloor(row("waiting"), "nobody", now).changed, false);
});

test("the phone line: waiting on the cord is marked away; at a desk is left alone", () => {
  assert.equal(lotExitPhone(row("waiting"), "p1", now).row.line[0].status, "away");
  assert.equal(lotExitPhone(row("waiting"), "p1", now, () => 3).changed, false);
  assert.equal(lotExitPhone(row("away"), "p1", now).changed, false);
});

test("the endpoint answers a lot exit before it asks for a session, and mints passes only for one", () => {
  const src = fs.readFileSync(new URL("../api/queue-action.mjs", import.meta.url), "utf8");
  const exit = src.indexOf('if (early.action === "lot-exit")');
  const jwt = src.indexOf('if (!jwt) return res.status(401)');
  assert.ok(exit > 0 && exit < jwt, "the closed app has no session to send");
  assert.ok(src.indexOf('if (action === "lot-pass")') > src.indexOf("const personId = links"),
    "a pass is minted for the person the session is linked to, never for one named in the body");
});
