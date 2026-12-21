// First Scheduler milestone, end to end on a throwaway local PostgreSQL.
//
// Starts a private PostgreSQL cluster in a new /tmp folder (Unix socket only,
// nothing listening on the network), installs the scheduler SQL, seeds two
// fictional stores and four fictional accounts, and drives the real manual
// scheduler handler over HTTP the way a phone would: sign in, load, save,
// reload, review, publish, read your own schedule. Every check prints PASS or
// FAIL; the cluster and folder are removed at the end.
//
// What this does not exercise: hosted Supabase Auth (sign-in here is a local
// token table standing in for it) and the app's screens. Never point it at a
// real database: it refuses any connection that is not its own socket.
//
// Run as a non-root user with PostgreSQL 16 or 17 server binaries installed:
//   node scripts/scheduler-manual/milestone.mjs
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomBytes} from 'node:crypto';
import http from 'node:http';
import pg from 'pg';
import {originalC113 as c113} from '../../api/_scheduler-c113.mjs';
import {storeKey} from '../../api/_store-keys.mjs';
import {createSchedulerPgTransport,createDraftPermissionFor} from '../../api/_scheduler-pg-transport.mjs';
import {createSchedulerCapturePort} from '../../api/_scheduler-capture-port.mjs';
import {createManualSchedulerServer} from '../../api/_scheduler-manual-server.mjs';
import {monthPeople} from '../../src/scheduler-editor-adapter.mjs';
import {createSchedulerPublisher,missingHoursMessage,shortDaysMessage} from '../../src/scheduler-publish.mjs';
import {readOwnMonth,offTodayFor,ownDaysOff} from '../../src/scheduler-own-day.mjs';
import * as review from '../scheduler-delivery-local/provider/scripts/scheduler-performance/month-review-provenance.mjs';
import {createPlanner} from '../scheduler-performance/month-model.mjs';
import {fixtureGenerationPolicy,generationInput,generateProposal,applyProposal} from '../scheduler-performance/generation.mjs';

const run=promisify(execFile);
if(process.getuid?.()===0)throw new Error('run as a non-root user: PostgreSQL refuses to start as root');
const bin=process.env.SCHEDULER_PG_BIN||['17','16'].map(v=>'/usr/lib/postgresql/'+v+'/bin').find(d=>existsSync(d+'/initdb'));
if(!bin)throw new Error('postgres-server-binaries-required');

const zone='America/New_York',month='2026-12',north='demo-north',south='demo-south';
// Fictional accounts. None of these exist anywhere but this throwaway cluster.
const ids={
 managerNorth:'00000000-0000-4000-8000-0000000000a1',
 managerSouth:'00000000-0000-4000-8000-0000000000b1',
 avery:'00000000-0000-4000-8000-0000000000a2', // salesperson at demo-north, roster id "avery"
 sam:'00000000-0000-4000-8000-0000000000b2',   // salesperson at demo-south, roster id "sam"
};

const root=await mkdtemp('/tmp/sage-milestone-'),env={PATH:'/usr/bin:/bin',LANG:'C',HOME:root+'/home'};
await mkdir(root+'/home');await mkdir(root+'/socket',{mode:0o700});
const results=[];let started=false,pools=[],server;
function check(name,fn){return Promise.resolve().then(fn).then(()=>{results.push({name,ok:true});console.log('PASS',name);},error=>{results.push({name,ok:false,error:String(error?.message||error)});console.log('FAIL',name,'\n  ',String(error?.message||error).split('\n').slice(0,6).join('\n   '));});}
const pgctl=args=>run(bin+'/pg_ctl',['-D',root+'/data',...args],{env});

try{
 await run(bin+'/initdb',['-D',root+'/data','-U','milestone_owner','--auth-local=trust','--auth-host=reject','--no-instructions'],{env});
 await writeFile(root+'/data/postgresql.conf',`listen_addresses=''\nunix_socket_directories='${root}/socket'\nunix_socket_permissions=0700\n`);
 await pgctl(['-l',root+'/postgres.log','-w','-t','15','start']);started=true;

 const options={host:root+'/socket',port:5432,database:'postgres',user:'milestone_owner',ssl:false,max:4,connectionTimeoutMillis:3000};
 const owner=new pg.Pool(options);pools.push(owner);owner.on('error',()=>{});
 const q=(text,values)=>owner.query(text,values);
 const meta=(await q("SELECT current_setting('listen_addresses') AS listen,current_setting('data_directory') AS dir")).rows[0];
 assert.equal(meta.listen,'');assert.equal(meta.dir,root+'/data');

 // Install: profile/app_data shape, then the scheduler SQL in its dependency order.
 const sql=async rel=>q(await readFile(new URL(rel,import.meta.url),'utf8'));
 await sql('../../test/matching-profile-fixture.sql');
 await q('DELETE FROM public.profiles;DELETE FROM auth.users');
 await q('CREATE TABLE public.floor_people(id text PRIMARY KEY,user_id uuid REFERENCES public.profiles(id),store text,person_id text,UNIQUE(store,user_id),UNIQUE(store,person_id));ALTER TABLE public.floor_people ENABLE ROW LEVEL SECURITY');
 await sql('../../supabase/reference/scheduler-draft-structure.sql');
 await sql('../scheduler-delivery-relational/publication-v2.sql');
 await sql('../scheduler-source-capture/capture.sql');

 // Accounts. Salespeople look like Sage's real ones: an approved profile with no
 // stores ticked, linked to a roster person through floor_people.
 for(const id of Object.values(ids))await q('INSERT INTO auth.users VALUES($1)',[id]);
 await q(`INSERT INTO public.profiles(id,role,stores,active,pending) VALUES
  ($1,'manager',ARRAY['${north}'],true,false),($2,'manager',ARRAY['${south}'],true,false),
  ($3,'manager','{}',true,false),($4,'manager','{}',true,false)`,[ids.managerNorth,ids.managerSouth,ids.avery,ids.sam]);
 await q(`INSERT INTO public.floor_people VALUES('${north}:avery',$1,'${north}','avery'),('${south}:sam',$2,'${south}','sam')`,[ids.avery,ids.sam]);
 // Grants: the North manager may save, read and publish North. Nothing else.
 await q(`INSERT INTO scheduler_policy.pilot_scope(actor_id,approved_store_ids,enabled) VALUES($1,ARRAY['${north}'],true);
  INSERT INTO scheduler_policy.draft_grants VALUES($1,'${north}','draft-save',true),($1,'${north}','draft-read',true);
  INSERT INTO scheduler_policy.publication_scope_v2 VALUES('${north}',true),('${south}',true);
  INSERT INTO scheduler_policy.publication_grants_v2 VALUES($1,'${north}',true),($2,'${south}',true)`.replace(/\$1/g,`'${ids.managerNorth}'`).replace(/\$2/g,`'${ids.managerSouth}'`));

 // Store data: the roster row Sage already keeps, plus the planning inputs
 // (history, planning policy) that capture reads next to it.
 const roster=[{id:'avery',name:'Avery Lane',roleId:'sales',hiredAt:'2019-03-04'},{id:'blake',name:'Blake Moss',roleId:'sales',hiredAt:'2021-08-16'}];
 const storeRow={__storeId:north,roster,departed:[],daysOff:{},forcedOff:{}};
 await q('INSERT INTO public.app_data(key,value) VALUES($1,$2::jsonb),($3,$4::jsonb)',[storeKey(north),JSON.stringify(storeRow),storeKey(south),JSON.stringify({__storeId:south,roster:[{id:'sam',name:'Sam Ortiz',roleId:'sales',hiredAt:'2020-01-06'}],departed:[],daysOff:{},forcedOff:{}})]);
 const span=review.reviewSpan(month),peopleFor=monthPeople(storeRow);
 const person=p=>({...p,start:9,end:17,off:[],maxHours:40,maxHoursSource:'manager-confirmed'});
 const openDays=['2026-12-07','2026-12-08'];
 const rules=[{effective:'2014-01-01',open:9,close:17,minimum:1,capacity:8,useCapacity:false,closedDays:[0,1,2,3,4,5,6],holidays:Object.fromEntries(openDays.map(d=>[d,'open']))}];
 const memberships=roster.map(p=>({storeId:north,personId:p.id,teamIds:[],unknown:false,from:'2014-01-01',to:'2100-12-31',source:{kind:'fictional no-team membership'}}));
 const history=[{day:'2026-11-30',state:'known',units:8,source:'fictional daily history'}];
 const baseStore={id:north,name:'Demo North',timezone:zone,people:peopleFor(month).map(person),teams:[],memberships,rules,history,planningPolicy:null};
 await q('INSERT INTO scheduler_private.capture_inputs_v1 VALUES($1,$2::jsonb)',[north,JSON.stringify({version:'scheduler-source-inputs/1',baseStore,teamState:{teams:[],memberships},months:Object.fromEntries(span.months.map(m=>[m,{history,planningPolicy:null}]))})]);

 // Compose the real server: runtime pool (scheduler_runtime role, gateway only),
 // owner-side capture port, and a local stand-in for Supabase sign-in.
 const runtime=new pg.Pool({...options,options:'-c role=scheduler_runtime'});pools.push(runtime);
 const transport=createSchedulerPgTransport({pool:runtime,publicationV2:true});
 assert.equal((await runtime.query('SELECT current_user AS r')).rows[0].r,'scheduler_runtime');
 const sessions=new Map();
 const signIn=who=>{const token='session-'+randomBytes(18).toString('hex');sessions.set(token,ids[who]);return token;};
 const signOut=token=>sessions.delete(token);
 const identityDb={auth:{getUser:async token=>sessions.has(token)?{data:{user:{id:sessions.get(token)}},error:null}:{data:{user:null},error:{status:401}}},
  from:()=>({select:()=>({eq:(_k,id)=>({maybeSingle:async()=>({data:(await q('SELECT id::text,role,stores,active,pending FROM public.profiles WHERE id=$1',[id])).rows[0]||null,error:null})})})})};
 const handler=createManualSchedulerServer({enabled:true,identityDb,transport,capturePort:createSchedulerCapturePort({query:q}),
  draftPermissionFor:createDraftPermissionFor(transport),
  publishPermissionFor:async a=>(await q('SELECT 1 FROM scheduler_policy.publication_grants_v2 WHERE actor_id=$1 AND store_id=$2 AND enabled',[a.actorId,a.storeId])).rowCount===1,
  now:()=>new Date().toISOString()});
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

 // The manager's draft for a month: every open day explicit, closed days explicit off.
 const shift=(personId,date,startMinute,endMinute)=>({storeId:north,personId,date,endDate:date,startMinute,endMinute,timezone:zone,source:{kind:'manager entry'}});
 const allOff=people=>({on:[],off:people.map(p=>p.id),shifts:[],absences:Object.fromEntries(people.map(p=>[p.id,{kind:'off',source:{kind:'manager entry'}}]))});
 function draftFor(m,edits={}){
  const people=peopleFor(m).map(person);
  const overrides=Object.fromEntries(span.days.filter(d=>d.startsWith(m+'-')).map(d=>[d,allOff(people)]));
  for(const [d,record] of Object.entries(edits))if(d.startsWith(m+'-'))overrides[d]=record;
  return {storeId:north,month:m,store:{people,rules,teams:[],memberships:memberships.filter(x=>people.some(p=>p.id===x.personId)),timezone:zone},overrides};
 }
 const working=(starts)=>({on:Object.keys(starts),off:['avery','blake'].filter(id=>!starts[id]),
  shifts:Object.entries(starts).map(([id,[s,e,d]])=>shift(id,d,s,e)),breaksKnown:true,
  absences:Object.fromEntries(['avery','blake'].filter(id=>!starts[id]).map(id=>[id,{kind:'off',source:{kind:'manager entry'}}]))});
 const dec7=(a,b)=>({'2026-12-07':working({avery:[a,b,'2026-12-07'],blake:[540,1020,'2026-12-07']}),'2026-12-08':working({blake:[540,1020,'2026-12-08']})});

 const mgr=signIn('managerNorth');let rev={};
 await check('manager loads an empty month before anything is saved',async()=>{
  const r=await call(mgr,{action:'load',storeId:north,month});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.deepEqual(r.body.result,{kind:'draft',revision:0,schedule:null});
 });
 await check('manager saves the neighbouring months and December (9:00 to 5:00 for Avery on Dec 7)',async()=>{
  for(const m of span.months){
   const r=await call(mgr,{action:'save',storeId:north,month:m,draft:draftFor(m,m===month?dec7(540,1020):{}),baseRev:0,requestId:rid()});
   assert.equal(r.status,200,m+' '+JSON.stringify(r.body));rev[m]=r.body.result.head.draftRev;assert.equal(rev[m],1);
  }
 });
 const shiftOn=(draft,id,day)=>draft.overrides[day].shifts.find(s=>s.personId===id);
 const load=async()=>{const r=await call(mgr,{action:'load',storeId:north,month});assert.equal(r.status,200,JSON.stringify(r.body));return r.body.result;};
 await check('reload returns the saved December draft, revision 1',async()=>{
  const r=await load();assert.equal(r.revision,1);
  const s=shiftOn(r.schedule,'avery','2026-12-07');assert.deepEqual([s.startMinute,s.endMinute],[540,1020]);
 });
 await check('manager edits Avery to 9:30 to 4:30 and saves on revision 1, giving revision 2',async()=>{
  const r=await call(mgr,{action:'save',storeId:north,month,draft:draftFor(month,dec7(570,990)),baseRev:1,requestId:rid()});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.result.head.draftRev,2);
 });
 await check('an old save (still on revision 1) is refused with 409 and does not overwrite revision 2',async()=>{
  const r=await call(mgr,{action:'save',storeId:north,month,draft:draftFor(month,dec7(600,900)),baseRev:1,requestId:rid()});
  assert.equal(r.status,409,JSON.stringify(r.body));
  const after=await load();
  assert.equal(after.revision,2);const s=shiftOn(after.schedule,'avery','2026-12-07');assert.deepEqual([s.startMinute,s.endMinute],[570,990]);
 });

 let avery=signIn('avery');
 await check('Avery, freshly signed in, sees nothing before publish: never the draft',async()=>{
  const r=await call(avery,{action:'own',storeId:north,month});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.revision,0);assert.deepEqual(r.body.days,[]);
 });
 await check('Avery cannot load the draft at all',async()=>{
  const r=await call(avery,{action:'load',storeId:north,month});assert.equal(r.status,403,JSON.stringify(r.body));
 });

 let contextId;
 await check('review of the complete month comes back clean and bound to revision 2',async()=>{
  const r=await call(mgr,{action:'review',storeId:north,month,requestId:rid()});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.draftRevision,2);contextId=r.body.contextId;assert.match(contextId,/^[0-9a-f]{64}$/);
 });
 await check('publish succeeds for the reviewed revision',async()=>{
  const r=await call(mgr,{action:'publish',storeId:north,month,contextId,requestId:rid()});
  assert.equal(r.status,200,JSON.stringify(r.body));
  // Publishing writes a new revision of the month, so the editor reloads before its next save.
  assert.equal((await load()).revision,3);
 });
 await check('Avery, signed out and freshly signed in, sees the published 9:30 to 4:30 on Dec 7 and Dec 8 off',async()=>{
  signOut(avery);avery=signIn('avery');
  const r=await call(avery,{action:'own',storeId:north,month});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.revision,1);
  assert.deepEqual(r.body.days.find(d=>d.date==='2026-12-07'),{date:'2026-12-07',status:'working',intervals:[[570,990]],timezone:zone});
  assert.equal(r.body.days.find(d=>d.date==='2026-12-08').status,'off');assert.equal(r.body.days.length,31);
 });
 await check('the phone\'s day off follows the published day and falls back to the old list when the read fails',async()=>{
  const read=async token=>readOwnMonth({storeId:north,accountId:'avery',month,request:async body=>{const r=await call(token,body);return {ok:r.status===200,status:r.status,body:r.body};}});
  const legacyOff=['2026-12-07'];
  const live=await read(avery);
  assert.equal(offTodayFor({snapshot:live,storeId:north,accountId:'avery',date:'2026-12-07',legacyOff}),false,'published 9:30 to 4:30 beats the old day off');
  assert.equal(offTodayFor({snapshot:live,storeId:north,accountId:'avery',date:'2026-12-08',legacyOff}),true,'published day off');
  // The month's days off: every day but Dec 7 (this draft marks everyone off on closed days).
  assert.deepEqual(ownDaysOff({snapshot:live,storeId:north,accountId:'avery',month,legacyOff}).filter(d=>d<'2026-12-10'),
   ['2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-05','2026-12-06','2026-12-08','2026-12-09']);
  const signedOut=await read('not-a-token');
  assert.equal(signedOut.own,null);
  assert.equal(offTodayFor({snapshot:signedOut,storeId:north,accountId:'avery',date:'2026-12-07',legacyOff}),true,'no read, old list decides');
 });
 await check('a later unpublished draft (Avery 9:00 to 1:00) does not reach Avery',async()=>{
  const r=await call(mgr,{action:'save',storeId:north,month,draft:draftFor(month,dec7(540,780)),baseRev:3,requestId:rid()});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.result.head.draftRev,4);
  signOut(avery);avery=signIn('avery');
  const own=await call(avery,{action:'own',storeId:north,month});
  assert.deepEqual(own.body.days.find(d=>d.date==='2026-12-07').intervals,[[570,990]]);
 });
 await check('publishing the old review after the draft moved on is refused, and nothing changes',async()=>{
  const r=await call(mgr,{action:'publish',storeId:north,month,contextId,requestId:rid()});
  assert.notEqual(r.status,200,JSON.stringify(r.body));
  const own=await call(avery,{action:'own',storeId:north,month});
  assert.equal(own.body.revision,1);assert.deepEqual(own.body.days.find(d=>d.date==='2026-12-07').intervals,[[570,990]]);
 });
 await check('a month with a missing time cannot be reviewed for publish (it stays unknown, never on)',async()=>{
  const incomplete=draftFor(month,dec7(540,780));delete incomplete.overrides['2026-12-08'];
  const saved=await call(mgr,{action:'save',storeId:north,month,draft:incomplete,baseRev:4,requestId:rid()});
  assert.equal(saved.status,200,JSON.stringify(saved.body));
  const r=await call(mgr,{action:'review',storeId:north,month,requestId:rid()});
  assert.equal(r.status,422,JSON.stringify(r.body));
  // The refusal names who still needs hours on which day, so the manager can fix them.
  assert.ok(r.body.missing?.some(m=>m.personId==='avery'&&m.day==='2026-12-08'),JSON.stringify(r.body));
  const own=await call(avery,{action:'own',storeId:north,month});assert.equal(own.body.revision,1);
 });
 // The calendar's own publish client, pointed at this server: what the button does.
 const clientFor=token=>createSchedulerPublisher({auth:{getSnapshot:()=>({principalEpoch:1,disposed:false}),getAccessToken:async()=>token},
  fetchImpl:(path,init)=>{assert.equal(path,'/api/scheduler-manual');return fetch(url,{...init,mode:undefined,credentials:undefined,cache:undefined});},requestId:rid});
 await check('the Publish button on that month says who needs hours, and publishes nothing',async()=>{
  const result=await clientFor(mgr).publish({storeId:north,month,expectedRev:5,expectedEpoch:1});
  assert.equal(result.ok,false);assert.equal(result.reason,'missing-hours');
  const message=missingHoursMessage(result.missing,[{id:'avery',name:'Avery'}],month);
  assert.match(message,/^Add hours for .*Avery on Tue 8.* to publish\.$/,message);
  const own=await call(avery,{action:'own',storeId:north,month});assert.equal(own.body.revision,1);
 });

 const other=signIn('managerSouth'),sam=signIn('sam');
 await check('the South manager cannot read, save, review or publish North',async()=>{
  for(const body of [{action:'load',storeId:north,month},{action:'save',storeId:north,month,draft:draftFor(month,{}),baseRev:5,requestId:rid()},{action:'review',storeId:north,month,requestId:rid()},{action:'publish',storeId:north,month,contextId,requestId:rid()}]){
   const r=await call(other,body);assert.equal(r.status,403,body.action+' '+JSON.stringify(r.body));
  }
  assert.equal((await load()).revision,5);
 });
 await check('a South salesperson cannot read the North published schedule',async()=>{
  const r=await call(sam,{action:'own',storeId:north,month});assert.equal(r.status,403,JSON.stringify(r.body));
 });
 await check('no token, or a signed-out token, gets 401',async()=>{
  const gone=signIn('managerNorth');signOut(gone);
  assert.equal((await call(gone,{action:'load',storeId:north,month})).status,401);
  const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'load',storeId:north,month})});assert.equal(r.status,401);
 });

 await check('with the database down, save and publish fail (503) and report nothing saved',async()=>{
  await pgctl(['-w','-t','15','-m','fast','stop']);
  try{
   const s=await call(mgr,{action:'save',storeId:north,month,draft:draftFor(month,dec7(570,990)),baseRev:5,requestId:rid()});
   assert.equal(s.status,503,JSON.stringify(s.body));assert.equal(s.body.result,undefined);
   const p=await call(mgr,{action:'publish',storeId:north,month,contextId,requestId:rid()});
   assert.equal(p.status,503,JSON.stringify(p.body));
  }finally{await pgctl(['-l',root+'/postgres.log','-w','-t','15','start']);}
  let after;for(let i=0;i<5;i++){after=await call(mgr,{action:'load',storeId:north,month});if(after.status===200)break;}
  assert.equal(after.status,200);assert.equal(after.body.result.revision,5);
  const own=await call(avery,{action:'own',storeId:north,month});assert.equal(own.body.revision,1);
 });
 await check('with the database down, the Publish button reports not published',async()=>{
  const saved=await call(mgr,{action:'save',storeId:north,month,draft:draftFor(month,dec7(600,960)),baseRev:5,requestId:rid()});
  assert.equal(saved.status,200,JSON.stringify(saved.body));assert.equal(saved.body.result.head.draftRev,6);
  await pgctl(['-w','-t','15','-m','fast','stop']);
  try{assert.equal((await clientFor(mgr).publish({storeId:north,month,expectedRev:6,expectedEpoch:1})).ok,false);}
  finally{await pgctl(['-l',root+'/postgres.log','-w','-t','15','start']);}
  for(let i=0;i<5;i++)if((await call(mgr,{action:'load',storeId:north,month})).status===200)break;
  const own=await call(avery,{action:'own',storeId:north,month});assert.equal(own.body.revision,1);
 });
 await check('the Publish button publishes the saved 10:00 to 4:00, and Avery sees it after a fresh sign-in',async()=>{
  const result=await clientFor(mgr).publish({storeId:north,month,expectedRev:6,expectedEpoch:1});
  assert.equal(result.ok,true,JSON.stringify(result));assert.deepEqual(result.head,{draftRev:7,publishedRev:2});
  assert.equal((await load()).revision,7);
  signOut(avery);avery=signIn('avery');
  const own=await call(avery,{action:'own',storeId:north,month});
  assert.equal(own.body.revision,2);assert.deepEqual(own.body.days.find(d=>d.date==='2026-12-07').intervals,[[600,960]]);
  const again=await clientFor(mgr).publish({storeId:north,month,expectedRev:6,expectedEpoch:1});
  assert.equal(again.ok,false,'an old screen cannot publish over the newer revision');
 });

 // A publish whose answer never arrives. The client cannot tell a write that
 // never happened from a write whose reply was lost, so it says "not confirmed"
 // and asks the server about that exact attempt before anything else is offered.
 const hooked=(token,hook)=>createSchedulerPublisher({auth:{getSnapshot:()=>({principalEpoch:1,disposed:false}),getAccessToken:async()=>token},
  fetchImpl:async(path,init)=>{const body=JSON.parse(init.body);const go=()=>fetch(url,{...init,mode:undefined,credentials:undefined,cache:undefined});return body.action==='publish'?hook(go,body):go();},requestId:rid});
 const up=async()=>{for(let i=0;i<5;i++)if((await call(mgr,{action:'load',storeId:north,month})).status===200)return;throw new Error('database did not come back');};
 await check('on reopening, the month reads its published revision and time from the server',async()=>{
  const read=await clientFor(mgr).status({storeId:north,month,expectedEpoch:1});
  assert.equal(read.ok,true,JSON.stringify(read));
  assert.equal(read.status.draftRev,7);assert.equal(read.status.publishedRev,2);
  assert.equal(read.status.published.rev,2);assert.equal(read.status.published.draftRev,7);
  assert.ok(Date.now()-Date.parse(read.status.published.at)<120000,read.status.published.at);
  assert.equal((await call(sam,{action:'status',storeId:north,month})).status,403);
  assert.equal((await call(other,{action:'status',storeId:north,month})).status,403);
  assert.equal((await call(avery,{action:'status',storeId:north,month})).status,403);
 });
 let lostBody;
 await check('outage before the write: Publish is not confirmed, the check says it did not publish, and the late request is refused',async()=>{
  const saved=await call(mgr,{action:'save',storeId:north,month,draft:draftFor(month,dec7(540,900)),baseRev:7,requestId:rid()});
  assert.equal(saved.status,200,JSON.stringify(saved.body));assert.equal(saved.body.result.head.draftRev,8);
  const client=hooked(mgr,async(go,body)=>{lostBody=body;await pgctl(['-w','-t','15','-m','fast','stop']);try{return await go();}finally{await pgctl(['-l',root+'/postgres.log','-w','-t','15','start']);}});
  const result=await client.publish({storeId:north,month,expectedRev:8,expectedEpoch:1});
  assert.equal(result.reason,'unconfirmed',JSON.stringify(result));
  await up();
  const outcome=await client.check({attempt:result.attempt,expectedEpoch:1});
  assert.equal(outcome.ok,true,JSON.stringify(outcome));assert.equal(outcome.published,false);
  assert.equal(outcome.status.publishedRev,2);assert.equal(outcome.status.draftRev,8);
  const late=await call(mgr,lostBody);
  assert.equal(late.status,409,'the same attempt cannot land after the check said no: '+JSON.stringify(late.body));
  signOut(avery);avery=signIn('avery');
  const own=await call(avery,{action:'own',storeId:north,month});
  assert.equal(own.body.revision,2);assert.deepEqual(own.body.days.find(d=>d.date==='2026-12-07').intervals,[[600,960]]);
 });
 await check('reply lost after the write: Publish is not confirmed, the check finds it published, and Avery sees it',async()=>{
  const client=hooked(mgr,async go=>{const r=await go();await r.text();throw new TypeError('network connection lost');});
  const result=await client.publish({storeId:north,month,expectedRev:8,expectedEpoch:1});
  assert.equal(result.reason,'unconfirmed',JSON.stringify(result));
  const outcome=await client.check({attempt:result.attempt,expectedEpoch:1});
  assert.equal(outcome.published,true,JSON.stringify(outcome));assert.deepEqual(outcome.head,{draftRev:9,publishedRev:3});
  assert.equal((await client.check({attempt:result.attempt,expectedEpoch:1})).published,true,'asking twice gives the same answer');
  assert.equal((await call(other,{action:'outcome',storeId:north,month,requestId:result.attempt.requestId})).status,403);
  assert.equal((await call(mgr,{action:'outcome',storeId:north,month,requestId:''})).status,400);
  signOut(avery);avery=signIn('avery');
  const own=await call(avery,{action:'own',storeId:north,month});
  assert.equal(own.body.revision,3);assert.deepEqual(own.body.days.find(d=>d.date==='2026-12-07').intervals,[[540,900]]);
  const read=await clientFor(mgr).status({storeId:north,month,expectedEpoch:1});
  assert.equal(read.status.publishedRev,3);assert.equal(read.status.published.draftRev,9);
 });
 // Minimum coverage. Every day here has its hours, so the missing-hours check
 // passes; the store needs one person 9 to 5 on each open day, and Dec 8 has
 // nobody. The review refuses it and the team keeps the last schedule.
 await check('a day below the store minimum is refused at review, with every hour entered, and nothing goes out',async()=>{
  const short={...dec7(540,900),'2026-12-08':allOff(peopleFor(month).map(person))};
  const saved=await call(mgr,{action:'save',storeId:north,month,draft:draftFor(month,short),baseRev:9,requestId:rid()});
  assert.equal(saved.status,200,JSON.stringify(saved.body));assert.equal(saved.body.result.head.draftRev,10);
  const r=await call(mgr,{action:'review',storeId:north,month,requestId:rid()});
  assert.equal(r.status,422,JSON.stringify(r.body));
  assert.equal(r.body.missing,undefined,'nobody is missing hours, so nobody is named: '+JSON.stringify(r.body));
  // The day short of the minimum comes back instead, and the Publish button names it.
  assert.deepEqual(r.body.short,['2026-12-08'],JSON.stringify(r.body));
  const result=await clientFor(mgr).publish({storeId:north,month,expectedRev:10,expectedEpoch:1});
  assert.equal(result.ok,false);assert.equal(result.reason,'short-days');assert.deepEqual(result.short,['2026-12-08']);
  assert.equal(shortDaysMessage(result.short,month),"Dec 8 doesn't have enough people on for the whole day, so December can't publish yet.");
  signOut(avery);avery=signIn('avery');
  const own=await call(avery,{action:'own',storeId:north,month});
  assert.equal(own.body.revision,3);assert.deepEqual(own.body.days.find(d=>d.date==='2026-12-07').intervals,[[540,900]]);
  const read=await clientFor(mgr).status({storeId:north,month,expectedEpoch:1});
  assert.equal(read.status.publishedRev,3);assert.equal(read.status.draftRev,10);
 });
 await check('covering the short day lets the same month publish, and Avery sees Dec 8',async()=>{
  const covered={...dec7(540,900),'2026-12-08':working({avery:[540,1020,'2026-12-08']})};
  const saved=await call(mgr,{action:'save',storeId:north,month,draft:draftFor(month,covered),baseRev:10,requestId:rid()});
  assert.equal(saved.status,200,JSON.stringify(saved.body));
  const result=await clientFor(mgr).publish({storeId:north,month,expectedRev:11,expectedEpoch:1});
  assert.equal(result.ok,true,JSON.stringify(result));assert.deepEqual(result.head,{draftRev:12,publishedRev:4});
  signOut(avery);avery=signIn('avery');
  const own=await call(avery,{action:'own',storeId:north,month});
  assert.equal(own.body.revision,4);assert.deepEqual(own.body.days.find(d=>d.date==='2026-12-08').intervals,[[540,1020]]);
 });
 // Generate month through publish. The live planner keeps Generate month off for
 // strict store data, so this drives the same generator the preview uses on the
 // saved December store, then sends its result through the same server path a
 // manager's save takes. The server's strict review decides whether it publishes.
 let generated;
 await check('Generate month fills December from the saved store, with explicit times and everyone else off',async()=>{
  const saved=await load();assert.equal(saved.revision,12);
  const store={id:north,name:'Demo North',history:[],...structuredClone(saved.schedule.store)};
  const planner=createPlanner([store]);
  const policy=fixtureGenerationPolicy(planner.get(0,month).store);policy.confirmed=true;policy.mode='individual';policy.useMarket=false;
  const proposal=generateProposal(generationInput(planner,0,month,policy));
  assert.equal(proposal.status,'covered',JSON.stringify(proposal.days.filter(d=>d.gaps.length||d.unknown.length)));
  applyProposal(planner,proposal);
  const overrides=Object.fromEntries(span.days.filter(d=>d.startsWith(month+'-')).map(d=>[d,structuredClone(planner.record(0,d))]));
  for(const d of openDays){
   const r=overrides[d];assert.equal(r.on.length+r.off.length,2,d+' every person is on or off');
   for(const id of r.on)assert.ok(r.shifts.some(s=>s.personId===id&&Number.isFinite(s.startMinute)&&Number.isFinite(s.endMinute)),d+' '+id+' has times');
  }
  generated={...saved.schedule,overrides};
 });
 await check('the generated month saves, and reopening returns it unchanged',async()=>{
  const r=await call(mgr,{action:'save',storeId:north,month,draft:generated,baseRev:12,requestId:rid()});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.result.head.draftRev,13);
  const again=await load();assert.equal(again.revision,13);
  for(const d of openDays)assert.deepEqual(again.schedule.overrides[d],generated.overrides[d],d);
 });
 // Dec 8 stays as generated; Dec 7 gets a manager's day off for Avery and new hours for Blake that still cover the store minimum.
 await check('a manual edit on top (Avery off on Dec 7, Blake 9:00 to 5:00 there) saves on the reopened draft',async()=>{
  const draft=structuredClone((await load()).schedule);
  draft.overrides['2026-12-07']=working({blake:[540,1020,'2026-12-07']});
  const r=await call(mgr,{action:'save',storeId:north,month,draft,baseRev:13,requestId:rid()});
  assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.result.head.draftRev,14);
  const after=await load(),b=shiftOn(after.schedule,'blake','2026-12-07');
  assert.ok(after.schedule.overrides['2026-12-07'].off.includes('avery'));
  assert.deepEqual([b.startMinute,b.endMinute],[540,1020]);
  assert.deepEqual(after.schedule.overrides['2026-12-08'],generated.overrides['2026-12-08'],'the generated day is untouched');
 });
 await check('the generated and edited month publishes, and Avery, freshly signed in, sees exactly that',async()=>{
  const result=await clientFor(mgr).publish({storeId:north,month,expectedRev:14,expectedEpoch:1});
  assert.equal(result.ok,true,JSON.stringify(result));assert.deepEqual(result.head,{draftRev:15,publishedRev:5});
  signOut(avery);avery=signIn('avery');
  const own=await call(avery,{action:'own',storeId:north,month});
  assert.equal(own.body.revision,5);
  assert.equal(own.body.days.find(d=>d.date==='2026-12-07').status,'off');
  const mine=generated.overrides['2026-12-08'].shifts.filter(s=>s.personId==='avery').map(s=>[s.startMinute,s.endMinute]);
  const d8=own.body.days.find(d=>d.date==='2026-12-08');
  if(mine.length)assert.deepEqual(d8.intervals,mine);else assert.equal(d8.status,'off');
 });
}finally{
 if(server)await new Promise(r=>server.close(r));
 for(const p of pools){try{await p.end();}catch{}}
 if(started){try{await pgctl(['-w','-t','15','-m','fast','stop']);}catch{}}
 await rm(root,{recursive:true,force:true});
}
const failed=results.filter(r=>!r.ok).length;
console.log(JSON.stringify({passed:results.length-failed,failed,cleanedUp:!existsSync(root)}));
process.exitCode=failed?1:0;
