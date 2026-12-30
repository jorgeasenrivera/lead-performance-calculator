// Only a new disposable database on a private, peer-authenticated local socket.
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
import { makeIssuer } from "./issuer.mjs";
import { tick } from "./manager-fixture.mjs";
import { makeOfferHandler } from "./command.mjs";
import { localClock } from "../../api/_rooms.mjs";
import { rollOffers } from "../../api/_stations.mjs";

const host = process.argv[2];
assert.ok(host?.startsWith("/") && statSync(host).uid === process.getuid() && !(statSync(host).mode & 0o077));
const options = {host,port:54663,user:process.env.USER,ssl:false,application_name:"exact_phone_lab"};
const admin = new pg.Client({...options,database:"postgres"});
await admin.connect();
const database = "lab_" + randomUUID().replaceAll("-","");
await admin.query("create database " + database);
const pool = new pg.Pool({...options,database});
const query = (sql,args) => pool.query(sql,args);
const get = async (sql,args) => (await query(sql,args)).rows[0];
const source = name => readFileSync(new URL(name,import.meta.url),"utf8");
const issueSQL = source("issue.proof.sql");
const me = randomUUID(), other = randomUUID();
const person = "worker", store = "fixture", desk = "1";
const day = localClock().day, id = store + ":" + day, key = "lpc:store:fixture:v2";
const agent = {id:person,name:"Casey Example",roleId:"sell",label:"Casey E."};
const plan = {seats:[{n:desk},{n:"2"}]};
const config = {roles:[{id:"sell"}],stores:[{id:store,rooms:{line:true},stationPlan:plan,stationMode:"rotation",
  thresholds:{phone:{green:25}},graceDays:0}]};
const stats = {phoneLeads:20,phoneUnits:6};
const data = {__storeId:store,roster:[agent],months:{[day.slice(0,7)]:{stats:{"casey example":stats}}}};
const auth = {getUser: async token => ({data:{user:{id:({mine:me,peer:other})[token]}}})};
const review = {action:"review-phone-offer"};
const accept = offer => ({action:"accept-phone-offer",...offer,operationId:randomUUID()});
const receipt = cmd => ({...cmd,action:"phone-offer-receipt"});
const init = async () => {
  const legacy = source("../../supabase/reference/2026-09-12-baseline.sql");
  await query("create schema auth; create table auth.users(id uuid primary key)");
  for (const name of ["profiles","app_data","queue_public","floor_public","floor_people"]) {
    const start = legacy.indexOf("create table if not exists public."+name+" (");
    assert.ok(start>=0);
    await query(legacy.slice(start,legacy.indexOf(");",start)+2));
  }
  for (const index of legacy.match(/^create unique index if not exists floor_people_one_per_.*;$/gm)) await query(index);
  await query(source("../../supabase-account-kind.sql").match(/alter table public.profiles\s+add column if not exists wants text;/)[0]);
  await query(source("private.proof.sql"));
  // Confirm no PUBLIC access was inherited via defaults. No roles or grants installed.
  assert.equal((await get(`select count(*) as n from (
    select (aclexplode(coalesce(nspacl,acldefault('n',nspowner)))).grantee as principal
      from pg_namespace where nspname='offer_private'
    union all select (aclexplode(coalesce(relacl,acldefault('r',relowner)))).grantee
      from pg_class where oid='offer_private.issuance'::regclass) a where principal=0`)).n,"0");
  await query("insert into auth.users values ($1),($2)",[me,other]);
  await query("insert into profiles(id,wants) values ($1,'associate'),($2,'associate')",[me,other]);
  await query("insert into floor_people(id,user_id,store,person_id) values ('one',$1,'fixture','worker'),('two',$2,'fixture','another')",[me,other]);
  await query("insert into app_data(key,value) values ('lpc:config:v2',$1),($2,$3)",[config,key,data]);
  await query("insert into queue_public(id,store,qdate) values ($1,$2,$3),('elsewhere','other',$3)",[id,store,day]);
  await query("insert into floor_public(id,store,fdate) values ($1,$2,$3)",[id,store,day]);
  console.log("PASS", (await get("show server_version")).server_version,"legacy columns + unique links + private ACL");
};
const rowFor = (now=Date.now()-1000,ttl=180000) => rollOffers({store,date:day,roster:[agent],
  line:[{id:person,label:agent.label,status:"waiting"}],history:[],sits:[],stations:{}},
  {seats:[{n:desk}]},now,{offerMs:ttl}).row;
async function issue(row=rowFor()) {
  const db = await pool.connect();
  try {
    await db.query("begin");
    await db.query("update queue_public set data=$1,updated_at=clock_timestamp() where id=$2",[row,id]);
    const issued = (await db.query(issueSQL,[id,desk,me,person])).rows[0];
    assert.ok(issued);
    await db.query("commit");
    return {store, day, desk, offerId:issued.offer_id, offeredAt:row.offers[desk].at,until:row.offers[desk].until};
  } finally { db.release(); }
}
const state = async () => get("select data,xmin::text as rev,ctid::text as pos,updated_at::text as stamp from queue_public where id=$1",[id]);
const untouched = async () => (await query(`select id,data,xmin::text from floor_public union all
  select id,data,xmin::text from queue_public where id<>$1 order by 1`,[id])).rows;

let connects=0;
async function call(body, {token="mine",lost=false,signal,abortAfterUpdate,delayCommit=0}={}) {
  const handler = makeOfferHandler({auth,pool:{connect:async () => {
    connects++;
    const client = await pool.connect();
    return {release:bad=>client.release(bad),query:async (sql,args)=>{
      if (sql==="commit" && delayCommit) await sleep(delayCommit);
      const answer=await client.query(sql,args);
      if (abortAfterUpdate && sql.startsWith("update public.queue_public")) abortAfterUpdate.abort();
      if (lost && sql==="commit") throw Error("connection lost after commit");
      return answer;
    }};
  }}});
  let code;
  const response = await handler({method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body,signal},
    {setHeader(){},status(n){code=n;return this},json(payload){return payload}});
  assert.ok(code);
  return response;
}
async function deny(cmd, options={}, expected="refused") {
  const before=await state();
  const out=await call(cmd,options);
  assert.equal(out.state,expected,JSON.stringify(out));
  assert.deepEqual(await state(),before);
  return out.why;
}
async function waitBlocked() {
  for(let i=0;i<100;i++) {
    const row=await get("select 1 from pg_stat_activity where datname=current_database() and wait_event_type='Lock' and query like 'select data,%for update'");
    if(row) return;
    await sleep(10);
  }
  throw Error("request never blocked on the actual queue lock");
}
async function locked(cmd, during) {
  const holder=await pool.connect();
  await holder.query("begin");
  await holder.query("select id from queue_public where id=$1 for update",[id]);
  const blocked=deny(cmd);
  try {await waitBlocked();await during();}
  finally {await holder.query("commit");holder.release();}
  return blocked;
}
async function exercise() {
  const untouchedBefore = await untouched();
  const same=rowFor();
  assert.deepEqual(rowFor(Date.parse(same.offers[desk].at)).offers, same.offers);
  const first=await issue(same);
  assert.deepEqual(await call(review),{state:"offered",...first});
  const cmd=accept(first);
  for(const change of [{day:"2001-01-01"},{store:"other"},{desk:"2"},{offerId:randomUUID()},
    {offeredAt:new Date().toISOString()},{until:new Date().toISOString()},{personId:"worker"},{action:"take-desk"}])
    await deny({...cmd,...change});
  for(const token of ["peer","invalid"]) await deny(cmd,{token});
  const ctrl = new AbortController();
  await deny(cmd,{signal:ctrl.signal,abortAfterUpdate:ctrl});
  assert.equal((await call(receipt(cmd))).state,"unknown");
  await query("update queue_public set data=data-'offers' where id=$1",[id]);
  await deny(cmd);
  const second=await issue(same);
  assert.notEqual(first.offerId,second.offerId);
  await deny(cmd);
  const stale=accept(second);
  await query("update queue_public set data=data where id=$1",[id]);
  await deny(stale);
  await deny(review);
  assert.equal((await query(issueSQL,[id,desk,me,person])).rowCount,0);
  console.log("PASS wrong identity/store/day/desk/issue, abort rollback, cancellation, same tuple reissued, identical legacy re-save");
  for(const change of [r=>r.line[0].status="lunch",r=>r.line=[],r=>r.stations["2"]={id:person},
    r=>r.stations["1"]={id:"peer"},r=>r.closed=true,r=>r.roster=[],r=>r.date="2001-01-01"]) {
    const row=rowFor();change(row);await deny(accept(await issue(row)));
  }
  const fresh=accept(await issue());
  await query("update profiles set active=false where id=$1",[me]);
  await deny(fresh);
  await query("update profiles set active=true,pending=false,wants='manager' where id=$1",[me]);
  await deny(fresh);
  await query("update profiles set pending=true,wants='associate' where id=$1",[me]);
  await query("insert into floor_people(id,user_id,store,person_id) values ('three',$1,'other','other-person')",[me]);
  await deny(fresh);
  await query("delete from floor_people where id='three'");
  console.log("PASS revoked, manager-only and ambiguous identity refused");
  const setConfig = cfg => query("update app_data set value=$1 where key='lpc:config:v2'",[cfg]);
  const setData = value => query("update app_data set value=$1 where key=$2",[value,key]);
  for(const change of [c=>c.stores[0].rooms.line=false,c=>c.stores[0].stationMode="open",
    c=>c.roles[0].tracked=false,c=>c.stores[0].stationPlan={seats:[{n:"2"}]}]){
    const cfg=structuredClone(config);change(cfg);await setConfig(cfg);await deny(fresh);
  }
  await setConfig(config);
  for(const change of [d=>d.departed=[{name:agent.name}],d=>d.excluded=[agent.name],
    d=>d.roster.push({...agent,id:"duplicate"}),d=>d.__storeId="elsewhere"]){
    const bad=structuredClone(data);change(bad);await setData(bad);await deny(fresh);
  }
  const low=structuredClone(data);
  low.months[day.slice(0,7)].stats["casey example"].phoneUnits=1;
  assert.equal(await locked(fresh,()=>setData(low)),"below-standard");
  const grace=structuredClone(config);grace.stores[0].graceDays=31;await setConfig(grace);
  assert.equal((await call(review)).state,"offered");
  await setConfig(config);
  await setData({...data,months:{}});
  assert.equal((await call(review)).state,"offered");
  await setData(data);
  assert.equal(await locked(fresh,()=>query("update profiles set role='admin' where id=$1",[me])),"unauthorized");
  await query("update profiles set role='manager' where id=$1",[me]);
  await locked(fresh,()=>query("update floor_people set person_id='new' where user_id=$1",[me]));
  await query("update floor_people set person_id='worker' where user_id=$1",[me]);
  console.log("PASS locked role, relink and below-standard changes, disabled/free, waiting and seat fences");
  const pending=accept(await issue());
  const holder=await pool.connect();
  await holder.query("begin");
  await holder.query("update queue_public set data=jsonb_set(data,'{line,0,status}',to_jsonb('lunch'::text)) where id=$1",[id]);
  const waiting=call(pending);
  try {await waitBlocked();}
  finally {await holder.query("commit");holder.release();}
  assert.equal((await waiting).state,"refused");
  assert.equal((await state()).data.line[0].status,"lunch");
  assert.deepEqual((await state()).data.stations,{});
  console.log("PASS concurrent lunch replaced previously reviewed waiting status");
  const near=accept(await issue(rowFor(Date.now()-100,950)));
  await locked(near,()=>sleep(1050));
  console.log("PASS expiry during PostgreSQL lock wait");
  const late=accept(await issue(rowFor(Date.now()-50,1000)));
  assert.equal(await deny(late,{delayCommit:1100}),"expired");
  assert.equal((await call(receipt(late))).state,"unknown");
  console.log("PASS deferred COMMIT cutoff rolled back seat and receipt");
  const race=await issue();
  const pair=[accept(race),accept(race)];
  const barrier=await pool.connect();
  await barrier.query("begin");
  await barrier.query("select id from queue_public where id=$1 for update",[id]);
  const pendingPair=Promise.all(pair.map(b=>call(b)));
  try {
    for (let n=0;n<100;n++) {
      const waiting=await get("select count(distinct pid) n from pg_stat_activity where datname=current_database() and wait_event_type='Lock' and query like 'select data,%for update'");
      if (waiting.n==="2") break;
      assert.ok(n<99,"two independent blocked sessions required");
      await sleep(10);
    }
  } finally {await barrier.query("commit");barrier.release();}
  const results=await pendingPair;
  const winner=results.findIndex(r=>r.state==="accepted");
  assert.deepEqual(results.map(r=>r.state).sort(),["accepted","refused"]);
  const after=await state();
  assert.equal((await get("select count(*) as count from offer_private.issuance where accepted_at is not null")).count,"1");
  assert.equal(after.data.sits.length,1);
  assert.equal(after.data.sits[0].via,"line");
  assert.equal(after.data.stations[desk].id,person);
  assert.deepEqual(after.data.offers,{});
  assert.ok(!JSON.stringify(after.data).includes(me));
  for(const k of [race.offerId,...pair.map(b=>b.operationId)]) assert.ok(!JSON.stringify(after.data).includes(k));
  assert.deepEqual(await call(pair[winner]),results[winner]);
  assert.deepEqual(await call(receipt(pair[winner])),results[winner]);
  await deny(receipt(pair[winner]),{token:"peer"});
  assert.deepEqual(await state(),after);
  const next=accept(await issue());
  await deny({...next,operationId:pair[winner].operationId});
  const before=connects;
  assert.deepEqual(await call(next,{lost:true}),{state:"unknown"});
  assert.equal(connects,before+1);
  const committed=await state();
  const recovered=await call(receipt(next));
  assert.equal(recovered.state,"accepted");
  assert.equal(recovered.operationId,next.operationId);
  assert.deepEqual(await state(),committed);
  assert.deepEqual(await untouched(),untouchedBefore);
  console.log("PASS two-session race, one sit, exact duplicate, no public receipt, lost COMMIT reply, no retry, untouched Floor and other store");
}
async function issuanceProof() {
  const before=await untouched();
  const manager=randomUUID();
  await query("insert into auth.users values($1)",[manager]);
  await query("insert into profiles(id,role,pending,stores) values ($1,'manager',false,array['fixture'])",[manager]);
  const who={getUser:async token=>token==="manager"?{data:{user:{id:manager}}}:auth.getUser(token)};
  const request={action:"roll-phone-offers",store,day};
  async function run(body=request,token="manager",port=pool) {
    const handler=makeIssuer({auth:who,pool:port});
    return handler({method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body},
      {setHeader(){},status(){return this},json(payload){return payload}});
  }
  // Recreate the original timestamp + tuple after two distinct updates, as
  // permitted by queue_public, then prove an old-style equality check succeeds.
  const same=rowFor();
  const old=accept(await issue(same));
  const saved=await state();
  await query("update queue_public set data=data-'offers',updated_at=clock_timestamp() where id=$1",[id]);
  await query("update queue_public set data=$2,updated_at=$3 where id=$1",[id,same,saved.stamp]);
  const again=await state();
  assert.deepEqual(again.data,saved.data);
  assert.equal(again.stamp,saved.stamp);
  assert.notEqual(again.rev,saved.rev);
  assert.equal((await query("select id from queue_public where id=$1 and updated_at=$2 and data->'offers'=$3",[id,saved.stamp,same.offers])).rowCount,1);
  await deny(old);
  assert.equal((await run()).state,"unchanged");
  await deny(review);
  console.log("PASS reproduced reused updated_at + identical tuple on new row version, no old acceptance or adoption");
  const empty={...same,offers:{}};
  const seed=async row=>query("update queue_public set data=$1,updated_at=clock_timestamp() where id=$2",[row,id]);
  await seed(empty);
  const blank=await state();
  for(const token of ["mine","invalid","peer"]) assert.equal((await run(request,token)).state,"refused");
  for(const extra of [{store:"other"},{day:"2001-01-01"},{offers:{}},{person:"worker"},{now:Date.now()}])
    assert.equal((await run({...request,...extra})).state,"refused");
  await query("update profiles set pending=true where id=$1",[manager]);
  assert.equal((await run()).state,"refused");
  await query("update profiles set pending=false where id=$1",[manager]);
  for(const st of [{rooms:{line:false}},{stationMode:"open"}]){
    const cfg={...config,stores:[{...config.stores[0],...st}]};
    await query("update app_data set value=$1 where key='lpc:config:v2'",[cfg]);
    assert.equal((await run()).state,"refused");
  }
  await query("update app_data set value=$1 where key='lpc:config:v2'",[config]);
  assert.deepEqual(await state(),blank);
  // Rollback on a private ticket insertion error, including the public offer.
  const fail={connect:async()=>{
    const c=await pool.connect();
    return {release:err=>c.release(err),query:async(sql,args)=>{
      const result=await c.query(sql,args);
      if(sql===issueSQL) throw Error("simulated ticket failure");
      return result;
    }};
  }};
  assert.equal((await run(request,"manager",fail)).state,"unavailable");
  assert.deepEqual(await state(),blank);
  const input={config,date:day,apiCall:run,loadQueueRow:async(s,d,k)=>{
    assert.deepEqual([s,d,k],[store,day,"line"]);
    return (await state()).data;
  }};
  assert.deepEqual(await tick({...input,mode:"open"}),{display:undefined,calls:0,fallback:0});
  assert.deepEqual(await tick({...input,apiCall:async()=>({error:"lost"})}),{display:undefined,calls:1,fallback:0});
  const pair=await Promise.all([tick(input),tick(input)]);
  assert.equal(pair.filter(r=>r.display).length,1);
  assert.ok(pair.every(r=>r.calls===1 && r.fallback===0));
  const rolled=await state();
  const fresh=rolled.data.offers[desk];
  assert.equal(fresh.id,person);
  assert.deepEqual(rolled.data,rollOffers(empty,plan,Date.parse(fresh.at),{skip:["__lpc_test__"]}).row);
  assert.equal((await run()).state,"unchanged");
  assert.deepEqual(await state(),rolled);
  const {state:offered,...fields}=await call(review);
  assert.equal(offered,"offered");
  assert.ok(!JSON.stringify(rolled.data).includes(fields.offerId));
  assert.equal((await call(accept(fields))).state,"accepted");
  console.log("PASS actual proposed Manager effect, concurrent ticks and one atomic issue, quiet repeat, no fallback, auth/lock fences and rollback");
  const colleague={id:"another",name:"Terry Sample",label:"Terry S.",roleId:"sell"};
  const two={...empty,roster:[agent,colleague],line:[...empty.line,{id:colleague.id,label:colleague.label,status:"waiting"}]};
  await query("update app_data set value=$1 where key=$2",[{...data,roster:two.roster},key]);
  await seed(two);
  assert.equal((await tick({...input,unmount:true})).display,undefined);
  const {state:a,...mine}=await call(review);
  const {state:b,...peer}=await call(review,{token:"peer"});
  assert.equal(a,"offered");assert.equal(b,"offered");
  assert.equal((await call(accept(mine))).state,"accepted");
  await deny(accept(peer),{token:"peer"});
  const {state:c,...refreshed}=await call(review,{token:"peer"});
  assert.equal(c,"offered");assert.notEqual(refreshed.offerId,peer.offerId);
  assert.equal(refreshed.until,peer.until);
  assert.equal((await call(accept(refreshed),{token:"peer"})).state,"accepted");
  assert.equal((await state()).data.sits.length,2);
  console.log("PASS two concurrent desks, stale review refused, other offer retains original deadline and requires new confirmation");
  await seed(empty);
  const blocker=await pool.connect();
  await blocker.query("begin");
  await blocker.query("select id from queue_public where id=$1 for update",[id]);
  const blocked=run();
  try {
    await waitBlocked();
    await query("update profiles set active=false where id=$1",[manager]);
  } finally {await blocker.query("commit");blocker.release();}
  assert.equal((await blocked).state,"refused");
  assert.deepEqual((await state()).data,empty);
  assert.deepEqual(await untouched(),before);
  console.log("PASS Manager authority revoked during lock wait, no cross-room changes");
}
try {await init();await exercise();await issuanceProof();}
finally {await pool.end();await admin.query("drop database "+database);await admin.end();}
