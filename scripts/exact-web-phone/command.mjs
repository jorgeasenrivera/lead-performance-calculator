// Dormant, dependency-injected server handler. Never imported by a public route.
// Adapted from #601 exact-phone-offer. No browser-authoritative identity,
// native fallback, automatic retry, or public receipts.
import { carryOtherTickets } from "./issuer.mjs";
import { localClock, roomsOf } from "../../api/_rooms.mjs";
import { norm } from "../../api/_report-parsers.mjs";
import { TEST_ID } from "../../api/_store-keys.mjs";
import { stationGate } from "../../api/_station-gate.mjs";
import { OFFER_MS, offerOf, openSit, roomInUse, seatsOf, stationModeOf, stationOf,
  stationPlanOf, takeOffer, waitingFor } from "../../api/_stations.mjs";

const review = "review-phone-offer", accept = "accept-phone-offer", receipt = "phone-offer-receipt";
const uuid = v => typeof v === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v);
const key = v => typeof v === "string" && /^[a-zA-Z0-9_-]{1,96}$/.test(v);
const instant = v => typeof v === "string" && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const one = list => list?.length === 1 ? list[0] : null;
const match = (list, id) => Array.isArray(list) && one(list.filter(v => v?.id === id));
const refuse = (why = "unavailable") => ({ state: "refused", why });
const scopeKeys = ["store","day","offerId","desk","offeredAt","until"];
function valid(b) {
  if (!b || typeof b !== "object" || Array.isArray(b)) return false;
  if (b.action === review) return Object.keys(b).length === 1;
  return [accept, receipt].includes(b.action) &&
    Object.keys(b).sort().join() === [...scopeKeys,"operationId","action"].sort().join() &&
    key(b.store) && key(b.desk) && /^\d{4}-\d\d-\d\d$/.test(b.day) &&
    uuid(b.offerId) && uuid(b.operationId) && instant(b.offeredAt) && instant(b.until) && b.offeredAt < b.until;
}
function eligibility(config, data, store, day, row, person) {
  const st = match(config?.stores, store);
  const p = match(data?.roster, person);
  const role = p && match(config?.roles, p.roleId);
  const here = match(row.roster, person);
  const name = norm(p?.name);
  if (!st || !roomsOf(config, store).line || !roomInUse(config, store, row) ||
      (st.stationMode != null && st.stationMode !== "rotation") || stationModeOf(config, store) !== "rotation" ||
      row.closed || row.closedAt || row.open === false || !Array.isArray(row.line)) return "room-unavailable";
  if (!role || !p.roleId || role.coaching === false || role.tracked === false || p.active === false || p.test ||
      !here || here.test || !name || norm(here.name) !== name ||
      (data.__storeId != null && data.__storeId !== store) ||
      data.roster.filter(x => norm(x?.name) === name).length !== 1 ||
      (data.departed || []).some(x => norm(x?.name) === name) ||
      (data.excluded || []).some(x => norm(x) === name)) return "ineligible";
  const thresholds = st.thresholds || {};
  const standard = thresholds.green !== undefined || thresholds.yellow !== undefined
    ? thresholds.green ?? 20 : thresholds.phone?.green ?? 25;
  const grace = st.graceDays ?? 10;
  const reports = data.months?.[day.slice(0,7)]?.stats;
  const stats = reports && Object.hasOwn(reports, name) ? reports[name] : null;
  if ((reports != null && (typeof reports !== "object" || Array.isArray(reports))) ||
      (stats != null && (typeof stats !== "object" || Array.isArray(stats))) ||
      !Number.isFinite(standard) || standard < 0 || !Number.isInteger(grace) || grace < 0 ||
      (stats && [stats.phoneLeads, stats.phoneUnits].some(v => v != null && (!Number.isFinite(v) || v < 0))) ||
      (stats?.phoneLeads >= 10 && stats.phoneUnits == null)) return "invalid-standard";
  return stationGate({ stats, standard, inGrace: Number(day.slice(-2)) <= grace }).ok ? null : "below-standard";
}

// Run inside one transaction on a private, server-only connection. The
// verified auth subject, not request JSON, selects the linked salesperson.
async function decide(db, user, b, cancelled) {
  const single = async (sql, args) => one((await db.query(sql, args)).rows);
  if (b.action===receipt) {
    if(b.store!=="fixture") return refuse();
    const hit=await single("select * from offer_private.receipt($1,$2,$3,$4,$5,$6,$7)",
      [user,b.store+":"+b.day,b.offerId,b.operationId,b.desk,b.offeredAt,b.until]);
    if(!hit) return {state:"unknown"};
    const {action,...scope}=b;
    return {state:"accepted",...scope,acceptedAt:hit.accepted_at.toISOString()};
  }
  const links = await single("select * from offer_private.lookup($1)", [user]);
  const store = links?.store, person = links?.person_id;
  if (store !== "fixture" || !key(store) || !key(person) || person === TEST_ID) return refuse("unauthorized");
  const day = (await single("select (clock_timestamp() at time zone 'America/New_York')::date::text as day")).day;
  const id = store + ":" + day;
  if (b.action !== review && (b.store !== store || b.day !== day)) return refuse("scope-changed");
  const q = await single(`select * from offer_private.room($1,$2,$3)`, [id, store, day]);
  const current = await single("select * from offer_private.linked($1)", [user]);
  if (current?.store !== store || current.person_id !== person) return refuse("unauthorized");
  const profile = await single("select * from offer_private.profile($1)", [user]);
  if (!profile?.active || !["manager","overseer"].includes(profile.role) || !(profile.pending || profile.wants === "associate"))
    return refuse("unauthorized");
  const row = q?.data;
  if (row?.store !== store || row?.date !== day) return refuse("scope-changed");
  const app = async k => (await single("select * from offer_private.settings($1)", [k]))?.value;
  const config = await app("lpc:config:v2");
  const data = await app("lpc:store:" + store + ":v2");
  const reason = eligibility(config, data, store, day, row, person);
  if (reason) return refuse(reason);
  const args = [id, user, person];
  // Only a trusted issuer in the same transaction as the queue write can
  // create a reviewable ticket. Even an identical public tuple is insufficient.
  const ticket = await single(`select *, writer::text as xid from offer_private.${b.action===review?"review($1,$2,$3,$4,$5)":"ticket($1,$2,$3,$4)"}`, b.action === review ? [...args,q.writer,q.pos] : [...args,b.offerId]);
  if (!ticket) return refuse("offer-changed");
  const scope = {store, day, offerId:ticket.offer_id, desk:ticket.desk, offeredAt:ticket.starts, until:ticket.ends};
  if (b.action !== review && scopeKeys.some(k => b[k] !== scope[k])) return refuse("offer-changed");
  const clock = await single("select clock_timestamp() as at, pg_current_xact_id()::text as xid");
  const now = clock.at.getTime();
  if (localClock(clock.at).day !== day) return refuse("scope-changed");
  const ack = time => ({state:"accepted", ...scope, operationId:b.operationId, acceptedAt:time.toISOString()});
  if (ticket.operation_id) return ticket.operation_id === b.operationId ? ack(ticket.accepted_at) : refuse("consumed");

  const {desk, offeredAt, until} = scope;
  const offer = offerOf(row, desk);
  const age = BigInt(clock.xid) - BigInt(ticket.xid);
  if (!key(desk) || !instant(offeredAt) || !instant(until) ||
      age < 0n || age >= 2147483648n || BigInt(ticket.xid) % 4294967296n !== BigInt(q.writer) ||
      ticket.tuple_id !== q.pos || offer?.id !== person || offer.at !== offeredAt || offer.until !== until ||
      Date.parse(until) - Date.parse(offeredAt) > OFFER_MS ||
      now < Date.parse(offeredAt) || now >= Date.parse(until)) return refuse("offer-changed");
  const seat = one(seatsOf(stationPlanOf(config, store)).filter(s => String(s.n) === desk));
  const p = match(row.line, person);
  if (Object.values(row.offers).filter(item => item?.id === person).length !== 1 ||
      (row.stations !== undefined && (!row.stations || typeof row.stations !== "object" || Array.isArray(row.stations))) ||
      (row.sits !== undefined && !Array.isArray(row.sits))) return refuse("invalid-room");
  if (!seat || row.stations?.[desk] || stationOf(row, person) != null || openSit(row, person) ||
      !p || p.test || (p.status !== undefined && p.status !== "waiting") || !waitingFor(row).includes(p)) return refuse("not-eligible");
  if (b.action === review) return {state:"offered", ...scope};
  if (await single("select * from offer_private.used($1,$2)", [user,b.operationId]))
    return refuse("operation-reused");
  if (cancelled()) return refuse("cancelled");
  const claim = takeOffer(row, desk, {id: person, label: p.label || ""}, clock.at.toISOString());
  if (!claim.changed) return refuse("offer-changed");
  // Preserve untouched JSONB in PostgreSQL, including numbers unsafe in JS.
  const result = await single(`select * from offer_private.claim($1,$2,$3,$4,$5,$6,$7)`, [id,store,day,desk,claim.row.stations[desk],claim.row.sits.at(-1),ticket.offer_id]);
  if (!result || cancelled()) return refuse("offer-changed");
  await carryOtherTickets(db,id,q);
  const recorded = await single(`select * from offer_private.record($1,$2,$3)`, [ticket.offer_id,b.operationId,day]);
  return recorded && recorded.accepted_at < new Date(until) ? ack(recorded.accepted_at) : refuse("expired");
}

export function makeOfferHandler({ auth, pool, receiptPool, demoStore }) {
  return async (req, res) => {
    res.setHeader("Cache-Control", "private, no-store");
    const send = (code, body) => res.status(code).json(body);
    if (demoStore !== "fixture") return send(403,refuse());
    if (req.method !== "POST") return send(405,refuse("post-only"));
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) return send(415,refuse("json-only"));
    let command;
    try { command = typeof req.body === "string" ? JSON.parse(req.body) : req.body; }
    catch { return send(400,refuse("invalid-command")); }
    if (!valid(command)) return send(400,refuse("invalid-command"));
    const bearer = /^Bearer ([^\s]+)$/.exec(req.headers.authorization || "");
    if (!bearer) return send(401,refuse("unauthorized"));
    const cancelled = () => req.aborted || req.signal?.aborted || res.destroyed;
    let db, committing = false, discard = false;
    try {
      const verified = await auth.getUser(bearer[1]);
      const user = verified?.data?.user?.id;
      if (verified?.error || !uuid(user)) return send(401,refuse("unauthorized"));
      db = await (command.action===receipt ? receiptPool : pool).connect();
      await db.query(command.action===receipt ? "begin read only" : "begin isolation level read committed");
      await db.query("set local lock_timeout='4s'; set local statement_timeout='5s'; set local idle_in_transaction_session_timeout='6s'");
      const result = await decide(db,user,command,cancelled);
      if (result.state !== "accepted" || cancelled()) {
        await db.query("rollback");
        if (cancelled()) return send(409,refuse("cancelled"));
        return send(result.state === "refused" ? 409 : 200,result);
      }
      committing = true;
      await db.query("commit");
      return send(200,result);
    } catch (error) {
      discard = !!db;
      if (db && !committing) await db.query("rollback").catch(() => {});
      if (committing && error?.code === "P7001" && !res.headersSent && !res.destroyed)
        return send(409,refuse("expired"));
      if (!res.headersSent && !res.destroyed)
        return send(503,{state: committing ? "unknown" : "unavailable"});
    } finally { db?.release(discard); }
  };
}
