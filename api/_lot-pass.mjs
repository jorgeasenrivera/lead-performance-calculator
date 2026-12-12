/**
 * Leaving the lot with the app closed.
 * -------------------------------------------------------------------------
 * The phone watches the lot as one circle and iOS wakes the app when it leaves
 * it, with no location background mode: region monitoring launches the app on
 * the crossing by itself. The app then has a few seconds and no page, so it
 * cannot use the session the page holds, which lasts about an hour and is long
 * gone by the time somebody drives to lunch.
 *
 * So, while somebody is on the floor, the phone trades its fresh session for a
 * LOT PASS: a signed note that says "this person, this store, this day, may be
 * marked away". It can do nothing else. It names nobody the session did not
 * name, it cannot put anybody back, take an up, or touch another day, and it
 * runs out after the night. A pass that leaked would let somebody mark one
 * salesperson away for one day, which they could undo with one press.
 *
 * Jorge, 10 December: "if the associate leaves the lot it will take them off
 * of live floor and the phone line as they forgot to clock out or go on
 * lunch". Away, not gone: their place is kept and Back puts them in again.
 *
 * Somebody with a customer is left alone. A test drive leaves the lot, and
 * taking a salesperson out of the line for it would punish the honest thing.
 * Only somebody standing in line, waiting, is marked away. Somebody at a phone
 * desk is left alone too: that desk is in the building.
 *
 * Pure on purpose, apart from the HMAC, so the tests can hold the rules.
 */
import crypto from "node:crypto";

const b64u = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64u = (s) => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");

/* The key is derived from the server's own secret, so there is nothing new to
   set in the environment and nothing that ever reaches a phone. */
export function lotKey(serverSecret) {
  return crypto.createHmac("sha256", String(serverSecret || "")).update("sage-lot-pass:v1").digest();
}

/* A pass runs out after the night of its day: 29 hours after midnight UTC is
   midnight or 1 AM in Eastern, whatever the season. */
export function passExpiry(date) {
  const t = Date.parse(String(date) + "T00:00:00Z");
  return Number.isFinite(t) ? Math.floor(t / 1000) + 29 * 3600 : 0;
}

export function mintLotPass({ personId, store, date }, key) {
  if (!personId || !store || !/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) return null;
  const body = b64u(JSON.stringify({ v: 1, p: String(personId), s: String(store), d: String(date), e: passExpiry(date) }));
  const sig = b64u(crypto.createHmac("sha256", key).update(body).digest());
  return body + "." + sig;
}

/** The pass's contents, or null when it is forged, malformed or spent. */
export function readLotPass(pass, key, nowSec = Math.floor(Date.now() / 1000)) {
  if (typeof pass !== "string" || pass.length > 600) return null;
  const [body, sig, extra] = pass.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const want = crypto.createHmac("sha256", key).update(body).digest();
  const got = fromB64u(sig);
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  let p = null;
  try { p = JSON.parse(fromB64u(body).toString("utf8")); } catch (e) { return null; }
  if (!p || p.v !== 1 || !p.p || !p.s || !p.d || !(p.e > nowSec)) return null;
  return { personId: p.p, store: p.s, date: p.d, exp: p.e };
}

/* One away mark, the same shape the page and the card write, with where it
   came from, so the desk can tell the lot from a press. */
function markAway(row, personId, now) {
  const next = JSON.parse(JSON.stringify(row));
  const p = next.line.find((x) => x && x.id === personId);
  p.awayReason = "away"; p.status = "away"; p.statusAt = now;
  next.history = next.history || [];
  next.history.push({ t: now, action: "away", id: personId, who: p.label || "", by: "self", from: "lot" });
  return next;
}

/** Live Floor: away, only when they are waiting in line. */
export function lotExitFloor(row, personId, now) {
  if (!row || !Array.isArray(row.line)) return { row, changed: false, why: "no line" };
  const p = row.line.find((x) => x && x.id === personId);
  if (!p) return { row, changed: false, why: "not in line" };
  if ((p.status || "waiting") !== "waiting") return { row, changed: false, why: p.status === "customer" ? "with a customer" : "already off" };
  return { row: markAway(row, personId, now), changed: true };
}

/** The phone line: away, only when they are waiting on the cord and not at a desk. */
export function lotExitPhone(row, personId, now, seatedAt = () => null) {
  if (!row || !Array.isArray(row.line)) return { row, changed: false, why: "no line" };
  const p = row.line.find((x) => x && x.id === personId);
  if (!p) return { row, changed: false, why: "not in line" };
  if (seatedAt(row, personId) != null) return { row, changed: false, why: "seated" };
  if ((p.status || "waiting") !== "waiting") return { row, changed: false, why: "already off" };
  return { row: markAway(row, personId, now), changed: true };
}
