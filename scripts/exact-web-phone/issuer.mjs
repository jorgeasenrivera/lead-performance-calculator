// Local-only. Only the shared Manager rotation tick may request a roll.
// All state, offers, people, clocks and IDs are selected by the server.
import { readFileSync } from "node:fs";
import { localClock, roomsOf } from "../../api/_rooms.mjs";
import { TEST_ID } from "../../api/_store-keys.mjs";
import { rollOffers, stationPlanOf, stationModeOf, tightenPlan, seatsOf } from "../../api/_stations.mjs";

const issue = readFileSync(new URL("issue.proof.sql",import.meta.url),"utf8");
const safe = s => typeof s==="string" && /^[a-z0-9][a-z0-9_-]{0,95}$/i.test(s);
const refused = {state:"refused"};

// In a trusted write, only surviving offers previously attested on *this
// precise old tuple* may be carried. A carry gets a new review ID. No old
// acknowledgement is reused and no legacy unverified round is adopted.
export async function carryOtherTickets(db,id,oldRow) {
  await db.query(`insert into offer_private.issuance(account,person,room_id,desk,starts,ends,tuple_id,stamp)
    select t.account,t.person,q.id,t.desk,t.starts,t.ends,q.ctid,q.updated_at
    from offer_private.issuance t join public.queue_public q on q.id=t.room_id
    join public.floor_people f on f.store=q.store and f.user_id=t.account and f.person_id=t.person
    where t.room_id=$1 and t.tuple_id=$2::tid and t.writer::text::numeric % 4294967296=$3::numeric
      and pg_current_xact_id()::text::numeric - t.writer::text::numeric between 1 and 2147483647
      and t.operation_id is null and t.ends::timestamptz>clock_timestamp()
      and q.xmin::text::numeric=pg_current_xact_id()::text::numeric % 4294967296
      and q.data->'offers'->t.desk->>'id'=t.person and q.data->'offers'->t.desk->>'at'=t.starts
      and q.data->'offers'->t.desk->>'until'=t.ends`,[id,oldRow.pos,oldRow.writer]);
}

async function roll(db,user,store,day) {
  const id=store+":"+day;
  const one=async (sql,args)=>(await db.query(sql,args)).rows[0];
  // Preliminary authority check before taking any room lock. Recheck under lock.
  const mayRoll=async lock=>!!await one(`select 1 from public.profiles
    where id=$1 and active and (role='admin' or
      (role='manager' and not pending and $2=any(stores) and wants is distinct from 'associate'))
    ${lock?"for share":""}`,[user,store]);
  if(!await mayRoll(false)) return refused;
  const q=await one(`select data,ctid::text as pos,xmin::text as writer from public.queue_public
    where id=$1 and store=$2 and qdate=$3 for update`,[id,store,day]);
  if(!q || !await mayRoll(true)) return refused;
  const cfg=(await one("select value from public.app_data where key='lpc:config:v2' for share"))?.value;
  const stores=cfg?.stores?.filter(st=>st?.id===store);
  const row=q.data;
  if(stores?.length!==1 || !roomsOf(cfg,store).line ||
     (stores[0].stationMode!=null && stores[0].stationMode!=="rotation") ||
     stationModeOf(cfg,store)!=="rotation" || row?.store!==store || row.date!==day ||
     row.closed || row.closedAt || row.open===false || !Array.isArray(row.line)) return refused;
  const plan=tightenPlan(stationPlanOf(cfg,store));
  const seats=seatsOf(plan).map(s=>String(s.n));
  if(seats.some(n=>!safe(n)) || new Set(seats).size!==seats.length) return refused;
  const at=(await one("select clock_timestamp() as t")).t;
  if(localClock(at).day!==day) return refused;
  const result=rollOffers(row,plan,at.getTime(),{skip:[TEST_ID]});
  if(!result.changed) return {state:"unchanged"};
  const offers=result.row.offers;
  // Use JSONB equality as well: object key order from a round-trip can differ.
  const changed=await one(`update public.queue_public set data=jsonb_set(data,'{offers}',$2::jsonb),
      updated_at=greatest(clock_timestamp(),updated_at+interval '1 millisecond')
    where id=$1 and ctid=$3::tid and xmin::text=$4 and data->'offers' is distinct from $2::jsonb
      and qdate=(clock_timestamp() at time zone 'America/New_York')::date returning id`,
    [id,offers,q.pos,q.writer]);
  if(!changed) return {state:"unchanged"};
  await carryOtherTickets(db,id,q);
  for(const [desk,o] of Object.entries(offers)) {
    // A timer tick preserving a legacy offer is not a new issuance.
    const prior=row.offers?.[desk];
    if(!o.id || o.at!==at.toISOString() ||
       (prior?.id===o.id && prior.at===o.at && prior.until===o.until)) continue;
    const link=await one("select user_id from public.floor_people where store=$1 and person_id=$2 for share",[store,o.id]);
    if(!link) continue; // Native/Manager access remains unchanged for unlinked people.
    const ticket=await db.query(issue,[id,desk,link.user_id,o.id]);
    if(ticket.rowCount!==1) throw Error("issuance not bound");
  }
  return {state:"changed"};
}

export function makeIssuer({auth,pool}) {
  return async (req,res)=>{
    res.setHeader("Cache-Control","private, no-store");
    const send=(status,payload)=>res.status(status).json(payload);
    if(req.method!=="POST") return send(405,refused);
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"]||"")) return send(415,refused);
    const body=req.body;
    if(!body || Object.keys(body).sort().join()!=="action,day,store" ||
       body.action!=="roll-phone-offers" || !safe(body.store) ||
       typeof body.day!=="string" || !/^\d{4}-\d\d-\d\d$/.test(body.day)) return send(400,refused);
    const jwt=/^Bearer ([^\s]+)$/.exec(req.headers.authorization||"")?.[1];
    if(!jwt) return send(401,refused);
    let db,discard=false,committing=false;
    try {
      const who=await auth.getUser(jwt);
      if(who?.error || !who?.data?.user?.id) return send(401,refused);
      db=await pool.connect();
      await db.query("begin isolation level read committed");
      await db.query("set local lock_timeout='4s'; set local statement_timeout='5s'; set local idle_in_transaction_session_timeout='6s'");
      const result=await roll(db,who.data.user.id,body.store,body.day);
      committing=result.state==="changed";
      await db.query(committing?"commit":"rollback");
      return send(result.state==="refused"?403:200,result);
    } catch {
      discard=!!db;
      if(db && !committing) await db.query("rollback").catch(()=>{});
      if(!res.headersSent && !res.destroyed) return send(503,{state:committing?"unknown":"unavailable"});
    } finally {db?.release(discard);}
  };
}
