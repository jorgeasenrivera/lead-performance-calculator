// The production composition and its two database roles, on a throwaway local
// PostgreSQL.
//
// Starts a private cluster in a new /tmp folder (Unix socket only, nothing
// listening on the network), installs the scheduler SQL in the order the
// production steps use, including capture-role.sql, and signs in as the two
// roles the live endpoint uses: scheduler_runtime and scheduler_capture. Neither
// connection is the owner, so every grant and every row level security policy
// applies to them as it would on the live project. The endpoint is the real
// production composition (api/_scheduler-manual-live.mjs), driven over HTTP.
//
// Fictional stores and accounts only. What this does not exercise: Supabase's
// own sign-in (a local token table stands in for it), its connection pooler and
// TLS, the Vercel environment, and the size of the live project's write load.
//
// Run as a non-root user with PostgreSQL 16 or 17 server binaries installed:
//   node scripts/scheduler-manual/live-roles.mjs
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomBytes} from 'node:crypto';
import http from 'node:http';
import pg from 'pg';
import {storeKey} from '../../api/_store-keys.mjs';
import {composeLiveManualHandler} from '../../api/_scheduler-manual-live.mjs';
import {monthPeople} from '../../src/scheduler-editor-adapter.mjs';
import * as review from '../scheduler-delivery-local/provider/scripts/scheduler-performance/month-review-provenance.mjs';

const run=promisify(execFile);
if(process.getuid?.()===0)throw new Error('run as a non-root user: PostgreSQL refuses to start as root');
const bin=process.env.SCHEDULER_PG_BIN||['17','16'].map(v=>'/usr/lib/postgresql/'+v+'/bin').find(d=>existsSync(d+'/initdb'));
if(!bin)throw new Error('postgres-server-binaries-required');

const zone='America/New_York',month='2026-12',north='demo-north',south='demo-south',east='demo-east';
// Fictional accounts. None of these exist anywhere but this throwaway cluster.
const ids={
 managerNorth:'00000000-0000-4000-8000-0000000000a1',
 managerSouth:'00000000-0000-4000-8000-0000000000b1',
 avery:'00000000-0000-4000-8000-0000000000a2', // salesperson at demo-north
 sam:'00000000-0000-4000-8000-0000000000b2',   // salesperson at demo-south
};

const root=await mkdtemp('/tmp/sage-live-roles-'),env={PATH:'/usr/bin:/bin',LANG:'C',HOME:root+'/home'};
await mkdir(root+'/home');await mkdir(root+'/socket',{mode:0o700});
const results=[],timings={};let started=false,pools=[],server;
function check(name,fn){return Promise.resolve().then(fn).then(()=>{results.push({name,ok:true});console.log('PASS',name);},error=>{results.push({name,ok:false,error:String(error?.message||error)});console.log('FAIL',name,'\n  ',String(error?.message||error).split('\n').slice(0,6).join('\n   '));});}
const pgctl=args=>run(bin+'/pg_ctl',['-D',root+'/data',...args],{env});
const denied=async(pool,text,values)=>{
 try{await pool.query(text,values);}catch(e){assert.equal(e.code,'42501',text+' gave '+e.code);return;}
 throw new Error('allowed: '+text);
};

try{
 await run(bin+'/initdb',['-D',root+'/data','-U','live_owner','--auth-local=trust','--auth-host=reject','--no-instructions'],{env});
 await writeFile(root+'/data/postgresql.conf',`listen_addresses=''\nunix_socket_directories='${root}/socket'\nunix_socket_permissions=0700\n`);
 await pgctl(['-l',root+'/postgres.log','-w','-t','15','start']);started=true;

 const base={host:root+'/socket',port:5432,database:'postgres',ssl:false,max:4,connectionTimeoutMillis:3000};
 const owner=new pg.Pool({...base,user:'live_owner'});pools.push(owner);owner.on('error',()=>{});
 const q=(text,values)=>owner.query(text,values);
 const meta=(await q("SELECT current_setting('listen_addresses') AS listen,current_setting('data_directory') AS dir")).rows[0];
 assert.equal(meta.listen,'');assert.equal(meta.dir,root+'/data');

 // Install in the production order: what the live project has, then Pilot SQL 1,
 // Pilot SQL 2 and the capture role.
 const sql=async rel=>q(await readFile(new URL(rel,import.meta.url),'utf8'));
 await sql('../../test/matching-profile-fixture.sql');
 await q('DELETE FROM public.profiles;DELETE FROM auth.users');
 await q('CREATE TABLE public.floor_people(id text PRIMARY KEY,user_id uuid REFERENCES public.profiles(id),store text,person_id text,UNIQUE(store,user_id),UNIQUE(store,person_id));ALTER TABLE public.floor_people ENABLE ROW LEVEL SECURITY');
 await sql('../../supabase/reference/scheduler-draft-structure.sql');
 // On the live project the runtime role can sign in; the reference file creates it NOLOGIN.
 await q('ALTER ROLE scheduler_runtime LOGIN');
 await sql('../scheduler-delivery-relational/publication-v2.sql');
 await sql('../scheduler-source-capture/capture.sql');
 await sql('../scheduler-source-capture/capture-role.sql');

 // Both server connections sign in as their own role. Not the owner, not SET ROLE.
 const runtime=new pg.Pool({...base,user:'scheduler_runtime'});pools.push(runtime);runtime.on('error',()=>{});
 const capture=new pg.Pool({...base,user:'scheduler_capture'});pools.push(capture);capture.on('error',()=>{});

 // Accounts and grants: the North manager may save, read and publish North;
 // the South manager may publish South. demo-east has data and no Publish at all.
 for(const id of Object.values(ids))await q('INSERT INTO auth.users VALUES($1)',[id]);
 await q(`INSERT INTO public.profiles(id,role,stores,active,pending) VALUES
  ($1,'manager',ARRAY['${north}'],true,false),($2,'manager',ARRAY['${south}'],true,false),
  ($3,'manager','{}',true,false),($4,'manager','{}',true,false)`,[ids.managerNorth,ids.managerSouth,ids.avery,ids.sam]);
 await q(`INSERT INTO public.floor_people VALUES('${north}:avery',$1,'${north}','avery'),('${south}:sam',$2,'${south}','sam')`,[ids.avery,ids.sam]);
 await q(`INSERT INTO scheduler_policy.pilot_scope(actor_id,approved_store_ids,enabled) VALUES('${ids.managerNorth}',ARRAY['${north}'],true);
  INSERT INTO scheduler_policy.draft_grants VALUES('${ids.managerNorth}','${north}','draft-save',true),('${ids.managerNorth}','${north}','draft-read',true);
  INSERT INTO scheduler_policy.publication_scope_v2 VALUES('${north}',true),('${south}',true);
  INSERT INTO scheduler_policy.publication_grants_v2 VALUES('${ids.managerNorth}','${north}',true),('${ids.managerSouth}','${south}',true)`);

 const roster=[{id:'avery',name:'Avery Lane',roleId:'sales',hiredAt:'2019-03-04'},{id:'blake',name:'Blake Moss',roleId:'sales',hiredAt:'2021-08-16'}];
 const storeRow={__storeId:north,roster,departed:[],daysOff:{},forcedOff:{}};
 await q('INSERT INTO public.app_data(key,value) VALUES($1,$2::jsonb),($3,$4::jsonb),($5,$6::jsonb)',[storeKey(north),JSON.stringify(storeRow),
  storeKey(south),JSON.stringify({__storeId:south,roster:[{id:'sam',name:'Sam Ortiz',roleId:'sales',hiredAt:'2020-01-06'}],departed:[],daysOff:{},forcedOff:{}}),
  storeKey(east),JSON.stringify({__storeId:east,roster:[],departed:[],daysOff:{},forcedOff:{}})]);
 const span=review.reviewSpan(month),peopleFor=monthPeople(storeRow);
 const person=p=>({...p,start:9,end:17,off:[],maxHours:40,maxHoursSource:'manager-confirmed'});
 const openDays=['2026-12-07','2026-12-08'];
 const rules=[{effective:'2014-01-01',open:9,close:17,minimum:1,capacity:8,useCapacity:false,closedDays:[0,1,2,3,4,5,6],holidays:Object.fromEntries(openDays.map(d=>[d,'open']))}];
 const memberships=roster.map(p=>({storeId:north,personId:p.id,teamIds:[],unknown:false,from:'2014-01-01',to:'2100-12-31',source:{kind:'fictional no-team membership'}}));
 const history=[{day:'2026-11-30',state:'known',units:8,source:'fictional daily history'}];
 const baseStore={id:north,name:'Demo North',timezone:zone,people:peopleFor(month).map(person),teams:[],memberships,rules,history,planningPolicy:null};
 await q('INSERT INTO scheduler_private.capture_inputs_v1 VALUES($1,$2::jsonb)',[north,JSON.stringify({version:'scheduler-source-inputs/1',baseStore,teamState:{teams:[],memberships},months:Object.fromEntries(span.months.map(m=>[m,{history,planningPolicy:null}]))})]);

 // ---- What each role can and cannot touch directly.
 await check('the two roles sign in as themselves, with no superuser, row level security bypass or role membership',async()=>{
  assert.equal((await runtime.query('SELECT current_user AS u')).rows[0].u,'scheduler_runtime');
  assert.equal((await capture.query('SELECT current_user AS u')).rows[0].u,'scheduler_capture');
  const r=(await q(`SELECT rolname,rolsuper,rolbypassrls,rolinherit,(SELECT count(*) FROM pg_auth_members m WHERE m.member=r.oid)::int AS memberships FROM pg_roles r WHERE rolname IN ('scheduler_runtime','scheduler_capture') ORDER BY rolname`)).rows;
  assert.deepEqual(r.map(x=>[x.rolname,x.rolsuper,x.rolbypassrls,x.memberships]),[['scheduler_capture',false,false,0],['scheduler_runtime',false,false,0]]);
  assert.equal(r.find(x=>x.rolname==='scheduler_capture').rolinherit,false);
 });
 await check('the capture role cannot read or write any table, store data and profiles included',async()=>{
  for(const t of ['public.profiles','public.app_data','public.floor_people','scheduler_policy.publication_grants_v2','scheduler_policy.publication_scope_v2',
   'scheduler_policy.pilot_scope','scheduler_policy.draft_grants','scheduler_private.publication_contexts_v2','scheduler_private.capture_inputs_v1',
   'scheduler_private.capture_generation_v1','scheduler_private.heads','scheduler_private.versions','scheduler_private.audit'])
   await denied(capture,'SELECT 1 FROM '+t+' LIMIT 1');
  await denied(capture,"UPDATE public.app_data SET value=value WHERE key=$1",[storeKey(north)]);
  await denied(capture,"INSERT INTO scheduler_policy.publication_grants_v2 VALUES($1,$2,true)",[ids.managerSouth,north]);
  const owned=(await q("SELECT count(*)::int AS n FROM pg_class WHERE relowner=(SELECT oid FROM pg_roles WHERE rolname='scheduler_capture')")).rows[0].n;
  assert.equal(owned,0);
 });
 await check('the capture role cannot call the publish, own read or draft functions',async()=>{
  await denied(capture,"SELECT scheduler_gateway.own_published_v2($1::uuid,$2,$3)",[ids.avery,north,month]);
  await denied(capture,"SELECT scheduler_gateway.publish_v2('{}'::jsonb,'x','{}'::jsonb,'{}'::jsonb)");
  await denied(capture,"SELECT scheduler_gateway.draft_permission($1::uuid,$2,'draft-save')",[ids.managerNorth,north]);
  await denied(capture,"SELECT scheduler_private.invalidate_capture_v1($1)",[north]);
 });
 await check('the runtime role cannot call any capture function or read store data',async()=>{
  for(const [text,values] of [["SELECT scheduler_private.capture_snapshot_v1($1,$2)",[north,month]],["SELECT scheduler_private.capture_profile_v1($1::uuid)",[ids.managerNorth]],
   ["SELECT scheduler_private.capture_publish_grant_v1($1::uuid,$2)",[ids.managerNorth,north]],["SELECT scheduler_private.capture_context_v1($1)",['0'.repeat(64)]],
   ["SELECT 1 FROM public.app_data LIMIT 1",[]],["SELECT 1 FROM public.profiles LIMIT 1",[]]])
   await denied(runtime,text,values);
 });
 await check('a role with only table grants, as the Dec 22 plan had it, reads no grant, context or profile rows: the policies name scheduler_executor only',async()=>{
  await q(`CREATE ROLE plan_capture NOLOGIN NOINHERIT NOBYPASSRLS;
   GRANT USAGE ON SCHEMA scheduler_policy,scheduler_private TO plan_capture;
   GRANT SELECT(id,role,stores,active,pending) ON public.profiles TO plan_capture;
   GRANT SELECT(actor_id,store_id,enabled) ON scheduler_policy.publication_grants_v2 TO plan_capture;
   GRANT SELECT(context_id,context_text) ON scheduler_private.publication_contexts_v2 TO plan_capture;
   GRANT plan_capture TO live_owner`);
  const c=await owner.connect();
  try{
   await c.query('SET ROLE plan_capture');
   assert.equal((await c.query('SELECT count(*)::int AS n FROM scheduler_policy.publication_grants_v2')).rows[0].n,0);
   assert.equal((await c.query('SELECT count(*)::int AS n FROM public.profiles')).rows[0].n,0);
   await c.query('RESET ROLE');
  }finally{c.release(true);}
  assert.equal((await q('SELECT count(*)::int AS n FROM scheduler_policy.publication_grants_v2')).rows[0].n,2);
  await q('REVOKE plan_capture FROM live_owner;DROP OWNED BY plan_capture;DROP ROLE plan_capture');
 });
 await check('the capture role reads one profile and one grant through its functions, and nothing for an unknown account',async()=>{
  const p=(await capture.query('SELECT scheduler_private.capture_profile_v1($1::uuid) AS v',[ids.managerNorth])).rows[0].v;
  assert.deepEqual(p,{id:ids.managerNorth,role:'manager',stores:[north],active:true,pending:false});
  assert.equal((await capture.query('SELECT scheduler_private.capture_profile_v1($1::uuid) AS v',['00000000-0000-4000-8000-00000000ffff'])).rows[0].v,null);
  const g=async(a,s)=>(await capture.query('SELECT scheduler_private.capture_publish_grant_v1($1::uuid,$2) AS v',[a,s])).rows[0].v;
  assert.equal(await g(ids.managerNorth,north),true);assert.equal(await g(ids.managerNorth,south),false);
  assert.equal(await g(ids.managerSouth,north),false);assert.equal(await g(ids.avery,north),false);
 });

 // ---- The production composition over HTTP.
 const sessions=new Map();
 const signIn=who=>{const token='session-'+randomBytes(18).toString('hex');sessions.set(token,ids[who]);return token;};
 const signOut=token=>sessions.delete(token);
 const auth={getUser:async token=>sessions.has(token)?{data:{user:{id:sessions.get(token)}},error:null}:{data:{user:null},error:{status:401}}};
 const handler=composeLiveManualHandler({runtime,capture,auth});
 server=http.createServer(async(req,res)=>{
  let body='';for await(const chunk of req)body+=chunk;
  const shim={setHeader:(k,v)=>res.setHeader(k,v),status(code){res.statusCode=code;return shim;},json(value){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));return shim;}};
  let parsed;try{parsed=JSON.parse(body);}catch{parsed=body;}
  await handler({method:req.method,headers:req.headers,query:{},body:parsed},shim);
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port+'/api/scheduler-manual';
 const call=async(token,body)=>{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};};
 let n=0;const rid=()=>'req-'+(++n);

 const shift=(personId,date,startMinute,endMinute)=>({storeId:north,personId,date,endDate:date,startMinute,endMinute,timezone:zone,source:{kind:'manager entry'}});
 const allOff=people=>({on:[],off:people.map(p=>p.id),shifts:[],absences:Object.fromEntries(people.map(p=>[p.id,{kind:'off',source:{kind:'manager entry'}}]))});
 function draftFor(m,edits={}){
  const people=peopleFor(m).map(person);
  const overrides=Object.fromEntries(span.days.filter(d=>d.startsWith(m+'-')).map(d=>[d,allOff(people)]));
  for(const [d,record] of Object.entries(edits))if(d.startsWith(m+'-'))overrides[d]=record;
  return {storeId:north,month:m,store:{people,rules,teams:[],memberships:memberships.filter(x=>people.some(p=>p.id===x.personId)),timezone:zone},overrides};
 }
 const working=starts=>({on:Object.keys(starts),off:['avery','blake'].filter(id=>!starts[id]),
  shifts:Object.entries(starts).map(([id,[s,e,d]])=>shift(id,d,s,e)),breaksKnown:true,
  absences:Object.fromEntries(['avery','blake'].filter(id=>!starts[id]).map(id=>[id,{kind:'off',source:{kind:'manager entry'}}]))});
 const dec7=(a,b)=>({'2026-12-07':working({avery:[a,b,'2026-12-07'],blake:[540,1020,'2026-12-07']}),'2026-12-08':working({blake:[540,1020,'2026-12-08']})});

 const mgr=signIn('managerNorth'),other=signIn('managerSouth');let avery=signIn('avery');const sam=signIn('sam');
 const rev={};let contextId;
 await check('the North manager saves December and its neighbours through the production composition',async()=>{
  for(const m of span.months){
   const r=await call(mgr,{action:'save',storeId:north,month:m,draft:draftFor(m,m===month?dec7(570,990):{}),baseRev:0,requestId:rid()});
   assert.equal(r.status,200,m+' '+JSON.stringify(r.body));rev[m]=r.body.result.head.draftRev;
  }
 });
 await check('review runs the capture through the capture role and comes back bound to the saved revision',async()=>{
  const r=await call(mgr,{action:'review',storeId:north,month,requestId:rid()});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.draftRevision,rev[month]);contextId=r.body.contextId;assert.match(contextId,/^[0-9a-f]{64}$/);
 });
 await check('Avery sees nothing before Publish',async()=>{
  const r=await call(avery,{action:'own',storeId:north,month});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.revision,0);assert.deepEqual(r.body.days,[]);
 });
 await check('the North manager publishes North',async()=>{
  const r=await call(mgr,{action:'publish',storeId:north,month,contextId,requestId:rid()});
  assert.equal(r.status,200,JSON.stringify(r.body));
 });
 await check('Avery, freshly signed in, reads their own published 9:30 to 4:30 on Dec 7 and Dec 8 off',async()=>{
  signOut(avery);avery=signIn('avery');
  const r=await call(avery,{action:'own',storeId:north,month});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.revision,1);
  assert.deepEqual(r.body.days.find(d=>d.date==='2026-12-07'),{date:'2026-12-07',status:'working',intervals:[[570,990]],timezone:zone});
  assert.equal(r.body.days.find(d=>d.date==='2026-12-08').status,'off');
 });
 await check('the South manager cannot load, save, review or publish North',async()=>{
  for(const body of [{action:'load',storeId:north,month},{action:'save',storeId:north,month,draft:draftFor(month,{}),baseRev:rev[month]+1,requestId:rid()},
   {action:'review',storeId:north,month,requestId:rid()},{action:'publish',storeId:north,month,contextId,requestId:rid()}]){
   const r=await call(other,body);assert.equal(r.status,403,body.action+' '+JSON.stringify(r.body));
  }
 });
 await check('the North manager cannot review or publish South, though South is turned on',async()=>{
  for(const body of [{action:'review',storeId:south,month,requestId:rid()},{action:'publish',storeId:south,month,contextId,requestId:rid()},{action:'load',storeId:south,month}]){
   const r=await call(mgr,body);assert.equal(r.status,403,body.action+' '+JSON.stringify(r.body));
  }
 });
 await check('a South salesperson cannot read North, and Avery cannot read South',async()=>{
  assert.equal((await call(sam,{action:'own',storeId:north,month})).status,403);
  assert.equal((await call(avery,{action:'own',storeId:south,month})).status,403);
 });
 await check('no token, or a signed-out token, gets 401',async()=>{
  const gone=signIn('managerNorth');signOut(gone);
  assert.equal((await call(gone,{action:'review',storeId:north,month,requestId:rid()})).status,401);
  const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'own',storeId:north,month})});assert.equal(r.status,401);
 });
 await check('with the North manager\'s publish grant turned off, review is refused and nothing new is captured',async()=>{
  const before=(await q('SELECT count(*)::int AS n FROM scheduler_private.publication_contexts_v2')).rows[0].n;
  await q('UPDATE scheduler_policy.publication_grants_v2 SET enabled=false WHERE actor_id=$1',[ids.managerNorth]);
  try{const r=await call(mgr,{action:'review',storeId:north,month,requestId:rid()});assert.equal(r.status,403,JSON.stringify(r.body));}
  finally{await q('UPDATE scheduler_policy.publication_grants_v2 SET enabled=true WHERE actor_id=$1',[ids.managerNorth]);}
  assert.equal((await q('SELECT count(*)::int AS n FROM scheduler_private.publication_contexts_v2')).rows[0].n,before);
 });
 await check('with North turned off, Avery\'s read is refused and the manager cannot review; back on, their published month returns',async()=>{
  await q('UPDATE scheduler_policy.publication_scope_v2 SET enabled=false WHERE store_id=$1',[north]);
  try{
   assert.notEqual((await call(avery,{action:'own',storeId:north,month})).status,200);
   assert.equal((await call(mgr,{action:'review',storeId:north,month,requestId:rid()})).status,403);
  }finally{await q('UPDATE scheduler_policy.publication_scope_v2 SET enabled=true WHERE store_id=$1',[north]);}
  const r=await call(avery,{action:'own',storeId:north,month});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.revision,1);
 });
 await check('a review taken before the store data changed cannot be published after it',async()=>{
  const head=(await call(mgr,{action:'load',storeId:north,month})).body.result.revision;
  const saved=await call(mgr,{action:'save',storeId:north,month,draft:draftFor(month,dec7(600,960)),baseRev:head,requestId:rid()});
  assert.equal(saved.status,200,JSON.stringify(saved.body));
  const reviewed=await call(mgr,{action:'review',storeId:north,month,requestId:rid()});assert.equal(reviewed.status,200,JSON.stringify(reviewed.body));
  await q("UPDATE public.app_data SET value=jsonb_set(value,'{daysOff}','{\"note\":\"changed\"}'::jsonb) WHERE key=$1",[storeKey(north)]);
  const r=await call(mgr,{action:'publish',storeId:north,month,contextId:reviewed.body.contextId,requestId:rid()});
  assert.notEqual(r.status,200,JSON.stringify(r.body));
  assert.deepEqual((await call(avery,{action:'own',storeId:north,month})).body.days.find(d=>d.date==='2026-12-07').intervals,[[570,990]]);
 });

 // ---- The app_data triggers.
 const epoch=async s=>(await q('SELECT epoch::int AS e FROM scheduler_private.capture_generation_v1 WHERE store_id=$1',[s])).rows[0]?.e??null;
 const writeIn=async(key,fn)=>{const c=await owner.connect();try{await c.query('BEGIN');await c.query("UPDATE public.app_data SET value=jsonb_set(value,'{tick}',to_jsonb(clock_timestamp()::text)) WHERE key=$1",[key]);
  const locks=(await c.query("SELECT count(*)::int AS n FROM pg_locks WHERE locktype='advisory' AND pid=pg_backend_pid()")).rows[0].n;await fn?.(c);await c.query('COMMIT');return locks;}finally{c.release();}};
 await check('a write to a store without Publish takes no lock and writes nothing for the Scheduler',async()=>{
  assert.equal(await writeIn(storeKey(east)),0);
  assert.equal(await epoch(east),null);
  assert.equal((await q('SELECT count(*)::int AS n FROM scheduler_private.capture_generation_v1 WHERE store_id=$1',[east])).rows[0].n,0);
 });
 await check('a write to a store with Publish on takes its lock and starts its sources over',async()=>{
  const before=await epoch(north);assert.ok(before>=1);
  assert.equal(await writeIn(storeKey(north)),1);
  assert.equal(await epoch(north),before+1);
 });
 await check('turning a store\'s Publish off, or on, starts its sources over',async()=>{
  const a=await epoch(south)??0;
  await q('UPDATE scheduler_policy.publication_scope_v2 SET enabled=false WHERE store_id=$1',[south]);
  const b=await epoch(south);assert.ok(b>a,'off');
  assert.equal(await writeIn(storeKey(south)),0,'no lock while off');assert.equal(await epoch(south),b);
  await q('UPDATE scheduler_policy.publication_scope_v2 SET enabled=true WHERE store_id=$1',[south]);
  assert.ok(await epoch(south)>b,'on');
 });
 await check('a write to the shared config starts over only the stores with Publish on',async()=>{
  await q("INSERT INTO public.app_data(key,value) VALUES('lpc:config:v2','{}'::jsonb) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value");
  const [nb,sb]=[await epoch(north),await epoch(south)];
  await q("UPDATE public.app_data SET value='{\"x\":1}'::jsonb WHERE key='lpc:config:v2'");
  assert.equal(await epoch(north),nb+1);assert.equal(await epoch(south),sb+1);assert.equal(await epoch(east),null);
 });

 // ---- Local timing only: what the triggers add to a large store write here.
 // Rows sized like the largest live store row (about 4 MB of JSON). This is a
 // laptop-sized cluster with no other load, so it says nothing about the live
 // project's import timeouts; it shows the order of what the triggers add.
 await check('local timing of a 4 MB store write, triggers off and on, for a store without and with Publish',async()=>{
  const big=JSON.stringify({__storeId:east,roster:[],pad:'x'.repeat(4_000_000)});
  await q('UPDATE public.app_data SET value=$2::jsonb WHERE key=$1',[storeKey(east),big]);
  await q('UPDATE public.app_data SET value=$2::jsonb WHERE key=$1',[storeKey(south),big.replace(east,south)]);
  const time=async key=>{const ms=[];for(let i=0;i<40;i++){const t=process.hrtime.bigint();
   await q("UPDATE public.app_data SET value=jsonb_set(value,'{tick}',to_jsonb($2::int)) WHERE key=$1",[key,i]);ms.push(Number(process.hrtime.bigint()-t)/1e6);}
   ms.sort((a,b)=>a-b);return +ms[20].toFixed(1);};
  await q('ALTER TABLE public.app_data DISABLE TRIGGER USER');
  try{timings.offEast=await time(storeKey(east));timings.offSouth=await time(storeKey(south));}
  finally{await q('ALTER TABLE public.app_data ENABLE TRIGGER USER');}
  timings.onEastNoPublish=await time(storeKey(east));timings.onSouthPublish=await time(storeKey(south));
  console.log('  median ms per write:',JSON.stringify(timings));
 });
}finally{
 if(server)await new Promise(r=>server.close(r));
 for(const p of pools){try{await p.end();}catch{}}
 if(started){try{await pgctl(['-w','-t','15','-m','fast','stop']);}catch{}}
 await rm(root,{recursive:true,force:true});
}
const failed=results.filter(r=>!r.ok).length;
console.log(JSON.stringify({passed:results.length-failed,failed,timings,cleanedUp:!existsSync(root)}));
process.exitCode=failed?1:0;
