// The Manager screen, end to end on a throwaway local PostgreSQL.
//
// Same private cluster as milestone.mjs (a new /tmp folder, Unix socket only),
// the same scheduler SQL, and the real manual scheduler handler. What is new is
// the front: the app is built with the planner on, served from this script,
// signed in against the local Supabase stand-in, and driven in a browser the way
// a manager uses it. Open the dashboard's schedule, set store hours and people,
// add a shift, save, close and reopen, publish. Two faults are put on the
// publish: the database down before the write, and the reply lost after it.
// The published shift is then read the way the salesperson's phone reads it,
// with a separate fresh sign-in, and then on the phone screen itself: Sam signs
// in at phone size, the day-off card follows the published day, a store closure
// adds no new card, a first read held open lets the board's day-off card show
// until the published day lands, and a republish in the same month reaches the
// open phone when it comes back to the front.
//
// Every store, person and account is fictional. Nothing leaves this machine.
//
// Run as a non-root user with PostgreSQL 16 or 17 server binaries and Playwright:
//   FEEL_PLAYWRIGHT=/path/to/playwright/index.mjs node scripts/scheduler-manual/manager-screen.mjs

import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import fs,{existsSync} from 'node:fs';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {randomBytes} from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import pg from 'pg';
import {originalC113 as c113} from '../../api/_scheduler-c113.mjs';
import {storeKey} from '../../api/_store-keys.mjs';
import {createSchedulerPgTransport,createDraftPermissionFor} from '../../api/_scheduler-pg-transport.mjs';
import {createSchedulerCapturePort} from '../../api/_scheduler-capture-port.mjs';
import {createManualSchedulerServer} from '../../api/_scheduler-manual-server.mjs';
import {monthPeople} from '../../src/scheduler-editor-adapter.mjs';
import * as review from '../scheduler-delivery-local/provider/scripts/scheduler-performance/month-review-provenance.mjs';
import {assembleManualSource} from './contract.mjs';

const run=promisify(execFile);
if(process.getuid?.()===0)throw new Error('run as a non-root user: PostgreSQL refuses to start as root');
const bin=process.env.SCHEDULER_PG_BIN||['17','16'].map(v=>'/usr/lib/postgresql/'+v+'/bin').find(d=>existsSync(d+'/initdb'));
if(!bin)throw new Error('postgres-server-binaries-required');
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const MOCK='http://127.0.0.1:5433',STORE='sage-demo',SOUTH='demo-south',zone='America/New_York';
const EVIDENCE=path.resolve(process.env.MANAGER_SCREEN_EVIDENCE||path.join(ROOT,'manager-screen-evidence'));
fs.mkdirSync(EVIDENCE,{recursive:true});

// The demo sign-in (mock-supabase's manager account), and two more fictional
// accounts that exist only in this cluster.
const ids={
 manager:'00000000-0000-4000-8000-000000000001',
 sam:'00000000-0000-4000-8000-0000000000a2',      // salesperson, linked to roster "demo-sam"
 southManager:'00000000-0000-4000-8000-0000000000b1',
};
const SAM='demo-sam';

// The shift goes on the Wednesday of the next Monday to Sunday week that sits
// inside one month, so it is never a past day for the editor. Every other day
// is closed, and a closed day counts as nobody working, so Sam's week is known
// once that one day is filled in.
const easternDay=at=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(at);
const plusDays=(d,n)=>{const t=new Date(d+'T12:00:00Z');t.setUTCDate(t.getUTCDate()+n);return t.toISOString().slice(0,10);};
let monday=plusDays(easternDay(new Date()),1);
while(new Date(monday+'T12:00:00Z').getUTCDay()!==1||plusDays(monday,6).slice(0,7)!==monday.slice(0,7))monday=plusDays(monday,1);
const week=[...Array(7)].map((_,i)=>plusDays(monday,i)),openDay=week[2],month=openDay.slice(0,7);
const span=review.reviewSpan(month);
const monthsToSave=[month,...span.months.filter(m=>m!==month)];
const monthLabel=new Date(month+'-01T12:00:00Z').toLocaleDateString('en-US',{month:'long',timeZone:'UTC'});
// The shift month's last day, and the month after it. Run in December, as now, these are Dec 31 and January.
const lastDay=(()=>{const [y,m]=month.split('-').map(Number);return new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);})();
const nextMonth=plusDays(lastDay,1).slice(0,7);
// The early close is only checked when the month after is one the run sets up, which it is whenever the shift's
// week reaches into it, as it does in December.
const yearEnd=monthsToSave.includes(nextMonth);
if(!yearEnd)console.log('NOTE early close carry not checked this run: '+nextMonth+' is outside the review span');

const root=await mkdtemp('/tmp/sage-manager-screen-'),env={PATH:'/usr/bin:/bin',LANG:'C',HOME:root+'/home'};
await mkdir(root+'/home');await mkdir(root+'/socket',{mode:0o700});
const results=[],requests=[],errors=[],blocked=[],diagnoses=[];
let started=false,pools=[],server,mock,browser,page,step='startup';
const pgctl=args=>run(bin+'/pg_ctl',['-D',root+'/data',...args],{env});
const check=async(name,fn)=>{step=name;await fn();results.push(name);console.log('PASS',name);};
const shot=name=>page?.screenshot({path:path.join(EVIDENCE,name+'.png')}).catch(()=>{});

try{
 // Database: the same install order as milestone.mjs.
 await run(bin+'/initdb',['-D',root+'/data','-U','screen_owner','--auth-local=trust','--auth-host=reject','--no-instructions'],{env});
 await writeFile(root+'/data/postgresql.conf',`listen_addresses=''\nunix_socket_directories='${root}/socket'\nunix_socket_permissions=0700\n`);
 await pgctl(['-l',root+'/postgres.log','-w','-t','15','start']);started=true;
 const options={host:root+'/socket',port:5432,database:'postgres',user:'screen_owner',ssl:false,max:4,connectionTimeoutMillis:3000};
 const owner=new pg.Pool(options);pools.push(owner);owner.on('error',()=>{});
 const q=(text,values)=>owner.query(text,values);
 assert.equal((await q("SELECT current_setting('listen_addresses') AS l")).rows[0].l,'');
 const sql=async rel=>q(await readFile(new URL(rel,import.meta.url),'utf8'));
 await sql('../../test/matching-profile-fixture.sql');
 await q('DELETE FROM public.profiles;DELETE FROM auth.users');
 await q('CREATE TABLE public.floor_people(id text PRIMARY KEY,user_id uuid REFERENCES public.profiles(id),store text,person_id text,UNIQUE(store,user_id),UNIQUE(store,person_id));ALTER TABLE public.floor_people ENABLE ROW LEVEL SECURITY');
 await sql('../../supabase/reference/scheduler-draft-structure.sql');
 await sql('../scheduler-delivery-relational/publication-v2.sql');
 await sql('../scheduler-source-capture/capture.sql');

 // The local Supabase stand-in the app signs in to and reads the store from.
 const reachable=async()=>{try{await fetch(MOCK+'/auth/v1/user');return true;}catch{return false;}};
 assert.equal(await reachable(),false,'port 5433 must be free for the local stand-in');
 mock=spawn(process.execPath,['scripts/mock-supabase.mjs'],{cwd:ROOT,stdio:'ignore'});
 for(let i=0;i<60&&!await reachable();i++)await new Promise(r=>setTimeout(r,100));
 assert.equal(await reachable(),true,'local stand-in started');
 const storeRow=(await (await fetch(MOCK+'/rest/v1/app_data?key=eq.'+encodeURIComponent(storeKey(STORE)))).json())[0]?.value;
 assert.ok(Array.isArray(storeRow?.roster),'demo store row');
 assert.ok(storeRow.roster.some(p=>p.id===SAM),'Sam Demo is on the demo roster');

 // Accounts and grants. The demo manager may save, read and publish the demo
 // store only (the draft pilot scope holds one manager). Sam is a salesperson
 // there. The South manager may publish another store and nothing here.
 for(const id of Object.values(ids))await q('INSERT INTO auth.users VALUES($1)',[id]);
 await q(`INSERT INTO public.profiles(id,role,stores,active,pending) VALUES($1,'manager',ARRAY['${STORE}'],true,false),($2,'manager','{}',true,false),($3,'manager',ARRAY['${SOUTH}'],true,false)`,[ids.manager,ids.sam,ids.southManager]);
 await q(`INSERT INTO public.floor_people VALUES('${STORE}:${SAM}',$1,'${STORE}','${SAM}')`,[ids.sam]);
 await q(`INSERT INTO scheduler_policy.pilot_scope(actor_id,approved_store_ids,enabled) VALUES('${ids.manager}',ARRAY['${STORE}'],true);
  INSERT INTO scheduler_policy.draft_grants VALUES('${ids.manager}','${STORE}','draft-save',true),('${ids.manager}','${STORE}','draft-read',true);
  INSERT INTO scheduler_policy.publication_scope_v2 VALUES('${STORE}',true),('${SOUTH}',true);
  INSERT INTO scheduler_policy.publication_grants_v2 VALUES('${ids.manager}','${STORE}',true),('${ids.southManager}','${SOUTH}',true)`);

 // The store row as the app reads it, and the planning inputs capture reads
 // beside it. Store hours and availability come from the screen, not from here.
 await q('INSERT INTO public.app_data(key,value) VALUES($1,$2::jsonb)',[storeKey(STORE),JSON.stringify(storeRow)]);
 const peopleFor=monthPeople(storeRow);
 const history=[{day:easternDay(new Date(Date.now()-86400000)),state:'known',units:6,source:'fictional daily history'}];
 const memberships=storeRow.roster.map(p=>({storeId:STORE,personId:p.id,teamIds:[],unknown:false,from:'2014-01-01',to:'2100-12-31',source:{kind:'fictional no-team membership'}}));
 const baseStore={id:STORE,name:'Sage Demo Motors',timezone:zone,people:peopleFor(month).map(p=>({...p,start:9,end:17,off:[],maxHours:40,maxHoursSource:'manager-confirmed'})),
  teams:[],memberships,rules:[{effective:'2014-01-01',open:9,close:17,minimum:1,capacity:4,useCapacity:false,closedDays:[0,1,2,3,4,5,6],holidays:{}}],history,planningPolicy:null};
 await q('INSERT INTO scheduler_private.capture_inputs_v1 VALUES($1,$2::jsonb)',[STORE,JSON.stringify({version:'scheduler-source-inputs/1',baseStore,teamState:{teams:[],memberships},months:Object.fromEntries(span.months.map(m=>[m,{history,planningPolicy:null}]))})]);

 // The real handler, behind a stand-in for Supabase sign-in.
 const runtime=new pg.Pool({...options,options:'-c role=scheduler_runtime'});pools.push(runtime);runtime.on('error',()=>{});
 const transport=createSchedulerPgTransport({pool:runtime,publicationV2:true});
 const sessions=new Map();
 const signIn=who=>{const token='session-'+randomBytes(18).toString('hex');sessions.set(token,ids[who]);return token;};
 const identityDb={auth:{getUser:async token=>sessions.has(token)?{data:{user:{id:sessions.get(token)}},error:null}:{data:{user:null},error:{status:401}}},
  from:()=>({select:()=>({eq:(_k,id)=>({maybeSingle:async()=>({data:(await q('SELECT id::text,role,stores,active,pending FROM public.profiles WHERE id=$1',[id])).rows[0]||null,error:null})})})})};
 const handler=createManualSchedulerServer({enabled:true,identityDb,transport,capturePort:createSchedulerCapturePort({query:q}),
  draftPermissionFor:createDraftPermissionFor(transport),
  publishPermissionFor:async a=>(await q('SELECT 1 FROM scheduler_policy.publication_grants_v2 WHERE actor_id=$1 AND store_id=$2 AND enabled',[a.actorId,a.storeId])).rowCount===1,
  now:()=>new Date().toISOString()});

 // Faults, queued by action. "outage" stops the database before the handler
 // runs and starts it again before answering. "drop" lets the handler finish,
 // then closes the connection with no reply.
 const faults=[];let lastDrop=null;
 const diagnose=async scope=>{
  const raw=await createSchedulerCapturePort({query:q}).snapshot(scope);
  try{assembleManualSource(raw);return {scope,code:'none'};}
  catch(error){
   const out={scope,code:error?.code||String(error?.message||error).slice(0,200)};
   if(out.code==='MANUAL_REVIEW_ISSUES'||out.code==='SOURCE_REVIEW_ISSUES'){
    // The same review input that assembleSource builds for a manual draft.
    const span=review.reviewSpan(scope.month),sup=raw.supplement,months={};
    for(const m of span.months){const rev=raw.heads[m]?.draft_rev;const v=raw.versions.find(v=>v.store_id===scope.storeId&&v.month===m&&v.kind==='draft'&&v.rev===rev);
     const d=c113.deserializeVersion(v.version_text,{storeId:scope.storeId,month:m,kind:'draft',rev}).draft;
     months[m]={store:{...d.store,id:scope.storeId,history:sup.months[m].history,planningPolicy:sup.months[m].planningPolicy},overrides:d.overrides};}
    const checked=review.reviewMonth({definition:'month-review/1',scope,baseStore:sup.baseStore,teamState:sup.teamState,months,base:Object.fromEntries(span.days.map(d=>[d,null]))});
    // Grouped by wording, with a count and the first few dates, so one run says it all.
    const group=list=>{const g={};for(const {date,text} of list){const k=text.slice(0,160);(g[k]??={count:0,dates:[]}).count++;if(g[k].dates.length<6)g[k].dates.push(date);}return g;};
    out.rowIssues=group(checked.rows.flatMap(r=>r.issues.map(i=>({date:r.day??r.date,text:typeof i==='string'?i:JSON.stringify(i)}))));
    out.completeness=group(checked.completenessIssues.map(c=>({date:c.date+' '+c.personId,text:c.reason})));
   }
   return out;
  }
 };
 const restart=async()=>{await pgctl(['-l',root+'/postgres.log','-w','-t','15','start']);for(let i=0;i<20;i++){try{await runtime.query('SELECT 1');return;}catch{await new Promise(r=>setTimeout(r,100));}}};
 const callHandler=async(req,body)=>{const out={code:0,headers:{},value:null};
  const shim={setHeader:(k,v)=>{out.headers[k]=v;},status(c){out.code=c;return shim;},json(v){out.value=v;return shim;}};
  await handler({method:req.method,headers:req.headers,query:{},body},shim);return out;};
 const api=async(req,res)=>{
  let text='';for await(const part of req)text+=part;
  let body;try{body=JSON.parse(text);}catch{body=text;}
  // A browser resends a request at once when the connection closes with no
  // bytes back, so a dropped reply also drops that same request's resend for a
  // moment. Without this the resend is answered and the reply is never lost.
  const resent=lastDrop&&lastDrop.action===body?.action&&lastDrop.requestId===body?.requestId&&Date.now()-lastDrop.at<250;
  // A fault can name a month, so a read of one month is held or refused while every other request goes through.
  const entry=!resent&&faults[0]?.action===body?.action&&(!faults[0].month||faults[0].month===body?.month)?faults.shift():null;
  const fault=resent?'drop':entry?.mode||null;
  if(fault==='drop'&&!resent)lastDrop={action:body?.action,requestId:body?.requestId,at:Date.now()};
  let out;
  if(entry){entry.arrived=true;entry.at=Date.now();}
  if(fault==='hold')await entry.held;
  if(fault==='fail')out={code:503,headers:{},value:{error:'storage-unavailable'}};
  else if(fault==='outage'){await pgctl(['-w','-t','15','-m','fast','stop']);try{out=await callHandler(req,body);}finally{await restart();}}
  else out=await callHandler(req,body);
  requests.push({action:body?.action,month:body?.month,status:out.code,fault,error:out.value?.error||null,from:sessions.get((req.headers.authorization||'').slice(7))||'browser'});
  // The handler says only "review-incomplete" when no day is missing. The probe
  // reruns the same review on the same stored rows to say which check stopped it.
  if(body?.action==='review'&&out.code===422&&!out.value?.missing)diagnoses.push(await diagnose({storeId:body.storeId,month:body.month}).catch(e=>({diagnoseFailed:String(e?.message||e).slice(0,300)})));
  if(fault==='drop'){res.destroy();return;}
  res.writeHead(out.code,{...out.headers,'content-type':'application/json','cache-control':'no-store'}).end(JSON.stringify(out.value));
 };

 // The app, built with the planner and the local draft connection on.
 const {build}=await import(pathToFileURL(path.join(ROOT,'node_modules/vite/dist/node/index.js')));
 Object.assign(process.env,{VITE_SUPABASE_URL:MOCK,VITE_SUPABASE_ANON_KEY:'synthetic-anon',VITE_SCHEDULER_CALENDAR:'1',VITE_SCHEDULER_DRAFT_LOCAL:'1',VITE_SCHEDULER_DRAFT_PILOT:'0'});
 const dist=path.join(root,'dist');
 await build({root:ROOT,mode:'scheduler-local-test',logLevel:'error',build:{outDir:dist,emptyOutDir:true}});
 const bundle=fs.readdirSync(path.join(dist,'assets')).filter(f=>f.endsWith('.js')).map(f=>fs.readFileSync(path.join(dist,'assets',f),'utf8')).join('\n');
 assert.ok(bundle.includes(MOCK));assert.ok(!bundle.includes('dydfevdnpppvxgdptiwv'),'the build points at nothing live');
 const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.json':'application/json'};
 server=http.createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,'http://local');
   if(u.pathname==='/api/scheduler-manual')return await api(req,res);
   if(u.pathname.startsWith('/api/')){res.writeHead(404,{'content-type':'application/json'}).end('{"error":"unavailable"}');return;}
   let file=path.resolve(dist,'.'+decodeURIComponent(u.pathname));
   if(!file.startsWith(dist+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){
    if(path.extname(u.pathname)){res.writeHead(404).end();return;}
    file=path.join(dist,'index.html');
   }
   res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream'}).end(fs.readFileSync(file));
  }catch(error){errors.push('server: '+String(error?.stack||error));if(!res.destroyed&&!res.headersSent)res.writeHead(500).end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base=`http://127.0.0.1:${server.address().port}`;
 const call=async(token,body)=>{const r=await fetch(base+'/api/scheduler-manual',{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});return {status:r.status,body:await r.json()};};

 // What is stored for a month, read as the owner, for checks only.
 const stored=async m=>{
  const head=(await q('SELECT draft_rev,published_rev FROM scheduler_private.heads WHERE store_id=$1 AND month=$2',[STORE,m])).rows[0]||{draft_rev:0,published_rev:0};
  const rev=Number(head.draft_rev);if(!rev)return {revision:0,published:Number(head.published_rev),draft:null};
  const text=(await q("SELECT version_text FROM scheduler_private.versions WHERE store_id=$1 AND month=$2 AND kind='draft' AND rev=$3",[STORE,m,rev])).rows[0].version_text;
  const decoded=c113.deserializeVersion(text,{storeId:STORE,month:m,kind:'draft',rev});assert.equal(decoded.ok,true);
  return {revision:rev,published:Number(head.published_rev),draft:decoded.draft};
 };

 // Browser. Every request stays on this machine.
 const pw=await import(pathToFileURL(process.env.FEEL_PLAYWRIGHT||path.join(ROOT,'node_modules/playwright/index.mjs')));
 // FEEL_BROWSER=webkit runs the same screens in the engine the app's WebView is.
 browser=process.env.FEEL_BROWSER==='webkit'?await pw.webkit.launch():await pw.chromium.launch(process.env.FEEL_CHROME?{executablePath:process.env.FEEL_CHROME}:{});
 const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block'});
 const b64=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  // The last edge-week check moves the manager's browser clock ahead; the session's expiry follows it.
 let managerTime=null;
 const session=()=>{const sid=randomBytes(16).toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5'),exp=Math.floor((managerTime??Date.now())/1000)+3600;
  const token=`${b64({alg:'none',typ:'JWT'})}.${b64({sub:ids.manager,session_id:sid,exp})}.x`;sessions.set(token,ids.manager);
  return {access_token:token,token_type:'bearer',expires_in:3600,expires_at:exp,refresh_token:'synthetic-refresh',user:{id:ids.manager,email:'demo@sageonline.app',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}};};
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin!==base&&url.origin!==MOCK){blocked.push(url.origin+url.pathname);return route.abort('blockedbyclient');}
  if(url.origin===MOCK&&url.pathname==='/auth/v1/token')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(session())});
  return route.continue();
 });
 await context.routeWebSocket(/.*/,socket=>{if(new URL(socket.url()).origin.replace(/^ws/,'http')!==MOCK)blocked.push(socket.url());socket.close();});
 page=await context.newPage();
 page.on('pageerror',error=>errors.push(String(error)));
 // Dialogs are turned down, except the one a step says it expects to accept.
 let acceptNext=false;
 page.on('dialog',dialog=>{if(acceptNext){acceptNext=false;return dialog.accept();}return dialog.dismiss();});

 const planner=()=>page.frameLocator('iframe[title="Schedule editor"]');
 const status=()=>page.locator('.sc-draft-controls [role=status]');
 const barLabel=()=>page.locator('.sc-dialog-bar > span');
 const shownMonth=()=>planner().locator('#app').getAttribute('data-haptic-month');
 const draftState=()=>page.locator('[data-draft-state]').getAttribute('data-draft-state');
 const waitState=async(states,label)=>{const want=[].concat(states);const until=Date.now()+30000;
  while(!want.includes(await draftState().catch(()=>null))){if(Date.now()>until)throw new Error('Timed out waiting for draft '+want.join('/')+' ('+label+'), last message: '+await status().innerText().catch(()=>''));await page.waitForTimeout(100);}};
 const waitText=async(locator,pattern,label)=>{const until=Date.now()+30000;let last='';
  while(!pattern.test(last=await locator.innerText().catch(()=>''))){if(Date.now()>until)throw new Error(`Timed out waiting for ${label}: saw "${last}"`);await page.waitForTimeout(100);}return last;};
 const openPlanner=async()=>{
  await page.locator('.sc-toggle:visible:enabled').first().click();await page.locator('.sc-planner-dialog').waitFor();
  await planner().locator('#app [data-view-switch]:visible').waitFor({timeout:30000});
 };
 // At phone width the dashboard shows the schedule as a button that opens it, or as a month that opens on a date.
 const openPlannerOnPhone=async()=>{
  const direct=page.locator('.sc-today-open:visible:enabled, .sc-calendar-open:visible:enabled').first();
  if(await direct.count())await direct.click();
  else{
   // WebKit can report it open while the dates are still folded, so look for the day and toggle until it shows.
   // The dashboard month is the store's current month. Late in a month the test week can fall in
   // the next one, so open on today there; the caller then moves the planner to the test month.
   const heroDay=openDay.slice(0,7)===easternDay(new Date()).slice(0,7)?openDay:easternDay(new Date());
   const toggle=page.locator('.sc-toggle[aria-expanded]:visible:enabled').first(),day=page.locator(`.sc-hero-day[data-calendar-day="${heroDay}"]:visible`);
   for(let i=0;i<4&&!await day.count();i++){await toggle.click();await page.waitForTimeout(500);}
   await day.click();
  }
  await page.locator('.sc-planner-dialog').waitFor();
  await planner().locator('#app [data-view-switch]:visible').waitFor({timeout:30000});
 };
 // The shift day's Edit day. On a phone the day can still be open from before, as a page over the month.
 const openDaySheet=async()=>{
  const sheet=planner().locator('#sheet [data-set-status]').first();
  if(await sheet.isVisible()&&await planner().locator('#day-'+openDay).getAttribute('aria-pressed')==='true')return;
  if(await sheet.isVisible())await planner().locator('#cancel-day').click();
  await planner().locator('#day-'+openDay).click();await sheet.waitFor();
 };
 const closePlanner=async()=>{await page.locator('.sc-close').click();await page.locator('.sc-planner-dialog').waitFor({state:'detached'});};
 const editing=async()=>{const w=planner().locator('#workspace');if((await w.getAttribute('aria-label'))!=='Return to manager view')await w.click();
  await planner().locator('#setup').waitFor();};
 const view=async v=>{const s=planner().locator('[data-view-switch]:visible');if(await s.inputValue()!==v)await s.selectOption(v);};
 const goTo=async m=>{await view('month');for(let i=0;i<4&&await shownMonth()!==m;i++)await planner().locator(await shownMonth()<m?'#next':'#previous').click();
  assert.equal(await shownMonth(),m,'editor shows '+m);};
 const sheet=()=>planner().locator('#settings-sheet');
 const setup=async button=>{await planner().locator('#setup').click();await planner().locator('#editor-setup '+button).click();await sheet().locator('form').waitFor();};

 // One month, set the way a manager would: store hours with every weekday
 // closed, each person's availability, and for the shift's month one open day
 // with Sam on 9 to 5 and everyone else off.
 let partner;
 const setUpMonth=async m=>{
  await goTo(m);await waitState(['absent','ready'],'load '+m);
  // The old schedule's facts are reviewed and taken in first, as the screen
  // asks before anything is saved.
  await page.getByRole('button',{name:'Review existing schedule',exact:true}).click();
  await page.getByRole('button',{name:'Include reviewed facts',exact:true}).click();
  assert.doesNotMatch(await status().innerText(),/need another review|Review the existing/,'facts included');
  await editing();
  // Set up the store once (fix 3). A month with no store hours opens on a setup prompt: store hours first, with
  // times picked like 9:00 AM, then every person on one page. A later month takes the same setup by itself.
  const prompt=planner().locator('#start-setup'),ask=planner().locator('#carry-ask');
  if(yearEnd&&m===nextMonth){
   // Year-end check, part one, continued: the early close does not become the next month's default by itself. The
   // month asks, shows both hours, and the manager keeps the usual 9 to 5.
   await ask.waitFor({timeout:10000});
   assert.equal(await prompt.isVisible(),false,'the question shows in place of the setup prompt');
   const choices=await ask.locator('[data-carry-hours]').evaluateAll(b=>b.map(x=>x.dataset.carryHours+'='+x.innerText.trim()));
   assert.deepEqual(choices,['earlier=9:00 AM to 5:00 PM','changed=9:00 AM to 3:00 PM'],'both hours offered');
   await shot('carry-ask-'+m);
   await ask.locator('[data-carry-hours=earlier]').click();
   await ask.waitFor({state:'detached'});
  }
  if(await prompt.isVisible()){
   await shot('setup-prompt-'+m);
   await prompt.click();await sheet().locator('form').waitFor();
   for(const [name,value] of [['open','9'],['close','17']])await sheet().locator(`select[name=${name}]`).selectOption(value);
   assert.equal(await sheet().locator('select[name=open] option:checked').innerText(),'9:00 AM','times read like 9:00 AM');
   for(const [name,value] of [['minimum','1'],['capacity','4']])await sheet().locator(`[name=${name}]`).fill(value);
   for(const box of await sheet().locator('[name=closedDays]').all())await box.check();
   await shot('setup-store-hours-'+m);
   await sheet().locator('button.primary').click();
   await sheet().locator('.people-rows').waitFor();
   const rows=await sheet().locator('[data-person-row]').evaluateAll(r=>r.map(x=>x.dataset.personRow));
   assert.ok(rows.length>1,'everyone is on one page');
   for(const id of rows){
    await sheet().locator(`select[name="start-${id}"]`).selectOption('9');await sheet().locator(`select[name="end-${id}"]`).selectOption('17');
    await sheet().locator(`[name="max-${id}"]`).fill('40');
   }
   await shot('setup-people-'+m);
   await sheet().locator('form button.primary').click();await sheet().locator('.people-rows').waitFor({state:'detached'}).catch(()=>{});
   const refused=await sheet().locator('#error').innerText().catch(()=>'');assert.equal(refused,'','people save: '+refused);
  }else{
   // Carried from the month set up before it: the store sheet and the people page already hold 9:00 AM to 5:00 PM.
   await setup('#rules');
   assert.equal(await sheet().locator('select[name=open] option:checked').innerText(),'9:00 AM',m+' store hours carried');
   assert.equal(await sheet().locator('select[name=close] option:checked').innerText(),'5:00 PM',m+' closes at 5:00 PM, not the early close');
   await sheet().locator('[data-close]').click();
   await setup('#people');
   const starts=await sheet().locator('select[name^="start-"]').evaluateAll(s=>s.map(x=>x.value));
   assert.ok(starts.length&&starts.every(v=>v==='9'),m+' people carried: '+starts.join(','));
   await shot('setup-carried-'+m);
   await sheet().locator('[data-close]').click();
  }
  // In the shift's month the shift's day opens as a special day, on the full store sheet.
  if(m===month){
   await setup('#rules');
   await sheet().locator('[name=editHoliday]').check();
   await sheet().locator('[name=holiday]').fill(openDay);
   await sheet().locator('[name=holidayState]').selectOption('open');
   await sheet().locator('button.primary').click();await sheet().locator('form').waitFor({state:'hidden'}).catch(()=>{});
   const refused=await sheet().locator('#error').innerText().catch(()=>'');assert.equal(refused,'','store hours save: '+refused);
   if(yearEnd){
   // Year-end check, part one: the last day of the month closes early at 3 PM, entered as a dated store rule. A dated
   // rule can't say yet whether it is for that day or for good, so the next month asks before it carries anything.
   await setup('#rules');
   await sheet().locator('[name=effective]').fill(lastDay);
   await sheet().locator('[name=effective]').evaluate(e=>e.value).then(v=>assert.equal(v,lastDay,'early close dated '+lastDay));
   await sheet().locator('select[name=close]').selectOption('15');
   await sheet().locator('button.primary').click();await sheet().locator('form').waitFor({state:'hidden'}).catch(()=>{});
   const early=await sheet().locator('#error').innerText().catch(()=>'');assert.equal(early,'','early close save: '+early);
   }
  }
  if(m===month){
   const day=planner().locator('#sheet');
   // One day's choices from its own sheet. Sam keeps whatever the sheet shows
   // when samOn is set; everyone else, and Sam otherwise, is Off.
   const dayChoices=async(date,samOn)=>{
    await planner().locator('#day-'+date).click();
    await day.locator('[data-set-status]').first().waitFor();
    // On, Off and Unknown are three buttons for each person (fix 6).
    for(const control of await day.locator('[data-status-person]').all()){
     const id=await control.getAttribute('data-status-person');
     if(samOn&&(id===SAM||id===partner))assert.equal(await control.inputValue(),'On',date+' '+id+' is On');else await day.locator(`[data-set-status="Off"][data-person="${id}"]`).click();
    }
    await shot('edit-day-'+date);
    await day.locator('.day-commit button.primary').click();
    const problem=await day.locator('#day-error').innerText().catch(()=>'');assert.equal(problem,'',date+' applies: '+problem);
    await view('month');
   };
   // Sam's 9 to 5 goes in through Add shift, over the old schedule's Unknown, and so does
   // one coworker's, so the day still has someone on when Sam is later taken off it.
   const addShift=async(id,from,to)=>{
    await planner().locator('#day-'+openDay).click();
    await planner().locator('#direct-add').click();
    await planner().locator('#direct-person').selectOption(id);
    await planner().locator('#direct-start').fill(from);await planner().locator('#direct-end').fill(to);
    // One Save change button (fix 1). A problem stays in the form.
    await planner().locator('#direct-save').click();
    await Promise.race([planner().locator('#direct-start').waitFor({state:'detached'}),planner().locator('#direct-error:not(:empty)').waitFor()]);
    const refused=await planner().locator('#direct-error').count()?await planner().locator('#direct-error').innerText():'';assert.equal(refused,'','shift save: '+refused);
    await view('month');
   };
   await addShift(SAM,'09:00','17:00');
   // The first coworker the old schedule left open also takes 9 to 5. Anyone it already gave a
   // choice is skipped, the way a manager would pick someone else.
   const tryShift=async(id,from,to)=>{
    await planner().locator('#day-'+openDay).click();
    await planner().locator('#direct-add').click();
    await planner().locator('#direct-person').selectOption(id);
    await planner().locator('#direct-start').fill(from);await planner().locator('#direct-end').fill(to);
    await planner().locator('#direct-save').click();
    await Promise.race([planner().locator('#direct-start').waitFor({state:'detached'}),planner().locator('#direct-error:not(:empty)').waitFor()]);
    if(await planner().locator('#direct-error').count()&&await planner().locator('#direct-error').innerText()){
     acceptNext=true;await planner().locator('#direct-close').click();await view('month');return false;
    }
    await view('month');return true;
   };
   await planner().locator('#day-'+openDay).click();await planner().locator('#direct-add').click();
   const coworkers=(await planner().locator('#direct-person option').evaluateAll(o=>o.map(x=>x.value))).filter(v=>v&&v!==SAM);
   await planner().locator('#direct-close').click();await view('month');
   for(const id of coworkers)if(await tryShift(id,'09:00','17:00')){partner=id;break;}
   assert.ok(partner,'a coworker the old schedule left open on '+openDay);
   // Everyone else is off that day. Sam and the coworker stay On with their hours.
   await dayChoices(openDay,true);
  }
  await shot('set-up-'+m);
  // Changes save by themselves (fix 1): no Save draft button, and the line shows the time of the last save.
  assert.equal(await page.getByRole('button',{name:'Save draft',exact:true}).count(),0,'no Save draft button');
  await waitText(status(),/^Saved \d{1,2}:\d{2} [AP]M$/,'save of '+m);
  assert.ok((await stored(m)).revision>=1,m+' saved');
 };

 const roundup=page.getByRole('button',{name:'Close the round-up',exact:true});
 await check('the demo manager signs in and the dashboard offers the schedule',async()=>{
  await page.goto(base,{waitUntil:'domcontentloaded'});
  await page.locator('input[type=email],input[autocomplete=username]').fill('demo@sageonline.app');
  await page.locator('input[type=password]').fill('fictional');
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.locator('.sc-toggle:visible:enabled').first().waitFor({timeout:30000});
  await roundup.waitFor({state:'visible',timeout:6000}).catch(()=>{});
  if(await roundup.isVisible())await roundup.click();
  await shot('dashboard');
 });
 await check(`the manager sets store hours and people, adds Sam 9 to 5 and a coworker 9 to 5 on ${openDay}, and saves ${monthsToSave.join(', ')}`,async()=>{
  await openPlanner();
  // A week at the month's edge runs into the month beside it, so that month is read too, without being opened.
  // Without it an edge day's shifts read as a conflict on this screen while Publish, which reads both, accepts them.
  const [ey,em]=month.split('-').map(Number),edges=[new Date(Date.UTC(ey,em-1,1)).getUTCDay()!==1&&new Date(Date.UTC(ey,em-2,1)).toISOString().slice(0,7),
   new Date(Date.UTC(ey,em,0)).getUTCDay()!==0&&new Date(Date.UTC(ey,em,1)).toISOString().slice(0,7)].filter(Boolean);
  for(const edge of edges){const until=Date.now()+15000;
   while(!requests.some(r=>r.action==='load'&&r.month===edge&&r.status===200)){if(Date.now()>until)throw new Error('the edge month '+edge+' was never read');await new Promise(r=>setTimeout(r,100));}}
  for(const m of monthsToSave)await setUpMonth(m);
  const saved=await stored(month),record=saved.draft.overrides[openDay];
  assert.deepEqual(record.shifts.map(s=>[s.personId,s.startMinute,s.endMinute]),[[SAM,540,1020],[partner,540,1020]]);
  assert.equal(saved.published,0);
 });
 // The manager's own screens at phone size, as Jorge uses them: the setup, Edit day and the top bar.
 await check('at 390 by 844 the store hours, the people page, Edit day and the top bar fit the phone',async()=>{
  const across=async label=>{const extra=await planner().locator('html').evaluate(h=>h.scrollWidth-h.clientWidth);assert.ok(extra<=1,label+' scrolls sideways by '+extra+'px');};
  await page.setViewportSize({width:390,height:844});
  try{
   await goTo(month);await editing();await shot('phone-manager-month');
   const bar=await page.locator('.sc-draft-controls button:visible').evaluateAll(b=>b.map(x=>x.innerText.trim()));
   assert.ok(!bar.some(t=>/^(Save draft|Load draft)$/.test(t)),'the top bar holds no Save draft or Load draft: '+bar.join(', '));
   await setup('#rules');await shot('phone-manager-store-hours');await across('store hours');await sheet().locator('[data-close]').click();
   await setup('#people');await shot('phone-manager-people');await across('people page');
   const small=await sheet().locator('.person-row select').evaluateAll(s=>s.filter(x=>x.getBoundingClientRect().height<44).length);
   assert.equal(small,0,'every time picker is at least 44px tall');
   await sheet().locator('[data-close]').click();
   await planner().locator('#day-'+openDay).click();await planner().locator('#sheet [data-set-status]').first().waitFor();
   await shot('phone-manager-edit-day');await across('Edit day');
   await planner().locator('#cancel-day').click();await view('month');
  }finally{await page.setViewportSize({width:1280,height:900});}
 });
 const sam0=signIn('sam');
 await check('Sam, freshly signed in, sees nothing before publish and cannot open the draft',async()=>{
  const own=await call(sam0,{action:'own',storeId:STORE,month});
  assert.equal(own.status,200,JSON.stringify(own.body));assert.equal(own.body.revision,0);assert.deepEqual(own.body.days,[]);
  assert.equal((await call(sam0,{action:'load',storeId:STORE,month})).status,403);
 });
 // Edit day at phone width: one person's hours change, the change saves by itself, and closing and reopening the
 // schedule brings back that exact edit. Nothing is published along the way.
 await check(`at 390 by 844, Edit day moves the coworker on ${openDay} to 10 to 4, it saves, and closing and reopening brings back 10 to 4 without publishing`,async()=>{
  await page.setViewportSize({width:390,height:844});
  try{
   await goTo(month);await editing();
   const day=planner().locator('#sheet'),revision=(await stored(month)).revision;
   await openDaySheet();
   await day.locator(`[data-start-person="${partner}"]`).fill('10:00');
   await day.locator(`[data-end-person="${partner}"]`).fill('16:00');
   await shot('phone-edit-day-hours');
   await day.locator('.day-commit button.primary').click();
   const problem=await day.locator('#day-error').innerText().catch(()=>'');assert.equal(problem,'','Edit day applies: '+problem);
   const until=Date.now()+30000;
   while((await stored(month)).revision<=revision){if(Date.now()>until)throw new Error('Edit day did not save by itself');await page.waitForTimeout(100);}
   await waitText(status(),/^Saved \d{1,2}:\d{2} [AP]M$/,'save after Edit day');
   const saved=await stored(month),record=saved.draft.overrides[openDay];
   assert.deepEqual(record.shifts.map(s=>[s.personId,s.startMinute,s.endMinute]),[[SAM,540,1020],[partner,600,960]],'the saved draft holds the exact edit');
   assert.equal(saved.published,0,'Edit day does not publish');
   if(await planner().locator('#cancel-day').isVisible())await planner().locator('#cancel-day').click();
   await view('month');await closePlanner();await openPlannerOnPhone();await goTo(month);
   await waitState('ready','reopen after Edit day');
   await waitText(barLabel(),/^Draft$/,'top bar after Edit day reopen');
   await editing();
   await openDaySheet();
   assert.equal(await day.locator(`[data-start-person="${partner}"]`).inputValue(),'10:00','start kept');
   assert.equal(await day.locator(`[data-end-person="${partner}"]`).inputValue(),'16:00','end kept');
   assert.equal(await day.locator(`[data-start-person="${SAM}"]`).inputValue(),'09:00','Sam unchanged');
   await shot('phone-edit-day-reopened');
   // Back to 9 to 5, so the open day still covers its hours when Sam is taken off it later.
   const again=(await stored(month)).revision;
   await day.locator(`[data-start-person="${partner}"]`).fill('09:00');
   await day.locator(`[data-end-person="${partner}"]`).fill('17:00');
   await day.locator('.day-commit button.primary').click();
   const back=await day.locator('#day-error').innerText().catch(()=>'');assert.equal(back,'','Edit day back to 9 to 5: '+back);
   const later=Date.now()+30000;
   while((await stored(month)).revision<=again){if(Date.now()>later)throw new Error('the change back did not save by itself');await page.waitForTimeout(100);}
   if(await planner().locator('#cancel-day').isVisible())await planner().locator('#cancel-day').click();
   await view('month');
   assert.deepEqual((await stored(month)).draft.overrides[openDay].shifts.map(s=>[s.personId,s.startMinute,s.endMinute]),[[SAM,540,1020],[partner,540,1020]]);
   assert.equal((await stored(month)).published,0,'still not published');
   assert.equal((await call(sam0,{action:'own',storeId:STORE,month})).body.revision,0,'Sam still has nothing');
  }finally{
   // The checks after this one start from the schedule as the desktop opens it.
   await page.setViewportSize({width:1280,height:900});
   if(await page.locator('.sc-planner-dialog').count())await closePlanner();
   await openPlanner();await goTo(month);await waitState('ready','desktop reopen after the phone Edit day');
  }
 });
 await check('closing and reopening the schedule brings the saved shift back, and the top bar says Draft',async()=>{
  await goTo(month);await closePlanner();await openPlanner();await goTo(month);
  await waitState('ready','reload');
  await waitText(barLabel(),/^Draft$/,'top bar after reload');
  await shot('reloaded');
  const publish=page.locator('.sc-draft-controls .sc-publish');
  assert.equal(await publish.innerText(),'Publish '+monthLabel);assert.equal(await publish.isEnabled(),true);
 });
 const confirmPublish=async()=>{
  await page.locator('.sc-draft-controls .sc-publish').click();
  await page.locator('.sc-publish-confirm').waitFor();await shot('confirm');
  await page.locator('.sc-publish-confirm .sc-publish').click();
 };
 await check('database down before the write: the screen checks, then says it did not publish, and Sam still has nothing',async()=>{
  faults.push({action:'publish',mode:'outage'});const before=requests.length;
  await confirmPublish();
  await waitText(status(),new RegExp(`^${monthLabel} didn't publish, so the team still has the last schedule\\.$`),'outage result');
  await shot('outage-did-not-publish');
  const seen=requests.slice(before).map(r=>r.action+':'+r.status+(r.fault?':'+r.fault:''));
  assert.ok(seen.includes('publish:503:outage'),seen.join(' '));
  assert.ok(seen.indexOf('outcome:200')>seen.indexOf('publish:503:outage'),'the attempt was checked before saying no: '+seen.join(' '));
  assert.equal((await stored(month)).published,0);
  assert.equal((await call(sam0,{action:'own',storeId:STORE,month})).body.revision,0);
  assert.equal(await page.getByRole('button',{name:'Try again',exact:true}).isVisible(),true);
 });
 await check('reply lost after the write: the screen says Publish not confirmed and offers Check again, while Sam already has it',async()=>{
  faults.push({action:'publish',mode:'drop'},{action:'outcome',mode:'drop'});
  await page.getByRole('button',{name:'Try again',exact:true}).click();
  await waitText(status(),new RegExp(`^Publish not confirmed, so check again before you publish ${monthLabel}\\.$`),'lost reply');
  await shot('lost-reply-not-confirmed');
  const button=page.locator('.sc-draft-controls .sc-publish');
  assert.equal(await button.innerText(),'Check again');assert.equal(await button.count(),1,'no Publish button beside Check again');
  assert.equal((await stored(month)).published,1,'the write did happen');
  const own=await call(sam0,{action:'own',storeId:STORE,month});assert.equal(own.body.revision,1);
 });
 await check('Check again finds it published, and the top bar shows the time',async()=>{
  // Check again is the manager's own tap, not the browser resending the dropped check, so the
  // resend window from that dropped reply must not catch it. On a quick runner the tap came
  // within 250 ms of the drop and was dropped too, which left the bar on Draft.
  lastDrop=null;
  await page.getByRole('button',{name:'Check again',exact:true}).click();
  await waitText(barLabel(),/^Published [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d{2} [AP]M$/,'published label');
  await waitText(status(),new RegExp(`^The team has ${monthLabel} on their phones\\.$`),'published message');
  await shot('checked-published');
  const publish=page.locator('.sc-draft-controls .sc-publish');
  assert.equal(await publish.innerText(),'Publish '+monthLabel);assert.equal(await publish.isEnabled(),false,'nothing new to publish');
 });
 await check('closing the window and reopening reads the publish from the server, not Draft',async()=>{
  await closePlanner();await openPlanner();await goTo(month);await waitState('ready','reload after publish');
  await waitText(barLabel(),/^Published [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d{2} [AP]M$/,'label after reopening');
  await shot('reopened-published');
 });
 await check(`Sam, signed out and freshly signed in, sees 9:00 to 5:00 on ${openDay}`,async()=>{
  sessions.delete(sam0);const sam=signIn('sam');
  const own=await call(sam,{action:'own',storeId:STORE,month});
  assert.equal(own.status,200,JSON.stringify(own.body));assert.equal(own.body.revision,1);
  assert.deepEqual(own.body.days.find(d=>d.date===openDay),{date:openDay,status:'working',intervals:[[540,1020]],timezone:zone});
  assert.equal((await call(sam0,{action:'own',storeId:STORE,month})).status,401,'the signed-out token reads nothing');
 });
 // The salesperson's phone, in a browser at phone size, signed in fresh as Sam. The page's
 // clock is set to a day in the published week, so "today" is a day the schedule speaks to.
 // The board's old days off give Sam the open day and the Thursday after it; the published
 // month has Sam on 9 to 5 on the open day, and the store closed every other day.
 const normName=v=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ');
 const samName=storeRow.roster.find(p=>p.id===SAM).name,thursday=week[3],friday=week[4];
 const boardOff=[openDay,thursday];
 const mockRows=async(table,rows)=>{const r=await fetch(MOCK+'/rest/v1/'+table,{method:'POST',headers:{'content-type':'application/json',prefer:'resolution=merge-duplicates'},body:JSON.stringify(rows)});assert.ok(r.ok,table+' '+r.status);};
 const boardKey='lpc:board:'+STORE+':v1';
 const board=(await (await fetch(MOCK+'/rest/v1/app_data?key=eq.'+encodeURIComponent(boardKey))).json())[0];
 assert.ok(board?.value,'the demo board row');
 await mockRows('app_data',[{...board,value:{...board.value,off:{...(board.value.off||{}),[normName(samName)]:boardOff}}}]);
 await mockRows('profiles',[{id:ids.sam,email:'sam@sageonline.app',name:samName,role:'associate',active:true,pending:false,stores:[STORE],wants:'associate'}]);
 await mockRows('floor_people',[{id:'link-sam',user_id:ids.sam,store:STORE,person_id:SAM}]);
 const at=d=>new Date(d+'T15:00:00Z');
 const phone=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block'});
 await phone.clock.install({time:at(openDay)});
 const samUser={id:ids.sam,email:'sam@sageonline.app',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
 const samSession=()=>{const sid=randomBytes(16).toString('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5'),exp=Math.floor(at(week[6]).getTime()/1000)+86400;
  const token=`${b64({alg:'none',typ:'JWT'})}.${b64({sub:ids.sam,session_id:sid,exp})}.x`;sessions.set(token,ids.sam);
  return {access_token:token,token_type:'bearer',expires_in:3600,expires_at:exp,refresh_token:'synthetic-refresh-sam',user:samUser};};
 // While holdOwn is a promise, Sam's own-schedule reads wait at the browser until it settles,
 // so the server has not seen them: that is how a stalled first read is made.
 let holdOwn=null;
 await phone.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(holdOwn&&url.origin===base&&url.pathname==='/api/scheduler-manual'&&route.request().method()==='POST'){
   let body=null;try{body=route.request().postDataJSON();}catch{}
   if(body?.action==='own')await holdOwn;
  }
  if(url.origin!==base&&url.origin!==MOCK){blocked.push(url.origin+url.pathname);return route.abort('blockedbyclient');}
  if(url.origin===MOCK&&url.pathname==='/auth/v1/token')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(samSession())});
  if(url.origin===MOCK&&url.pathname==='/auth/v1/user')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(samUser)});
  return route.continue();
 });
 await phone.routeWebSocket(/.*/,socket=>{if(new URL(socket.url()).origin.replace(/^ws/,'http')!==MOCK)blocked.push(socket.url());socket.close();});
 // Opens on the floor room, as the feel harness does, and notes whether the day-off card was
 // ever on the page, so a card that shows and then vanishes is caught too.
 await phone.addInitScript(s=>{
  try{localStorage.setItem(`lpcf:room:${s}`,'floor');localStorage.setItem(`lpcf:pref:open:${s}`,'floor');}catch{}
  window.__offSeen=false;
  new MutationObserver(()=>{if(document.querySelector('.mc-offc'))window.__offSeen=true;}).observe(document,{childList:true,subtree:true});
 },STORE);
 const pp=await phone.newPage();
 pp.on('pageerror',error=>errors.push('phone: '+String(error)));
 pp.on('dialog',dialog=>dialog.dismiss());
 const phoneShot=name=>pp.screenshot({path:path.join(EVIDENCE,'phone-'+name+'.png')}).catch(()=>{});
 const samReads=()=>requests.filter(r=>r.action==='own'&&r.from===ids.sam&&r.status===200).length;
 // Sales Home's week (main's #580) is the first thing Home draws; the old .mc-head can be
 // empty now, and an empty box never counts as visible.
 const corner=()=>pp.locator('.sh-week:visible').first().waitFor({timeout:40000});
 // The Sales Week marks a day off in its label, from the published schedule where it has one.
 const weekToday=async(off,label)=>{const name=await pp.locator('.sh-week-day[aria-current="date"]:visible').first().getAttribute('aria-label');
  assert.equal(/, day off$/.test(name||''),off,label+': Sales Week reads '+JSON.stringify(name));};
 // After a load or a return to the front: the corner is up, a new read of Sam's month has
 // been answered, and the page has had a moment to draw what it answered.
 const settled=async(before,label)=>{const until=Date.now()+30000;
  while(samReads()<=before){if(Date.now()>until)throw new Error('no own read answered for Sam ('+label+'): '+JSON.stringify(requests.slice(-6)));await pp.waitForTimeout(100);}
  await pp.waitForTimeout(800);};
 const card=()=>pp.locator('.mc-offc:visible');
 const noCard=async label=>{assert.equal(await card().count(),0,label+': no day-off card');assert.equal(await pp.evaluate(()=>window.__offSeen),false,label+': the card never showed, not even for a moment');};
 const dayOffCard=async label=>{await card().first().waitFor({timeout:10000});const text=await card().first().innerText();
  assert.match(text,/Day off today/,label);assert.match(text,/I’m in today/,label);return text;};
 const openOn=async(day,label)=>{const before=samReads();await phone.clock.setSystemTime(at(day));await pp.reload({waitUntil:'domcontentloaded'});await corner();await settled(before,label);};
 await check(`Sam signs in fresh on the phone on ${openDay}: published 9 to 5 beats the board's day off, so no day-off card`,async()=>{
  const before=samReads();
  await pp.goto(base,{waitUntil:'domcontentloaded'});
  await pp.locator('input[type=email],input[autocomplete=username]').fill('sam@sageonline.app');
  await pp.locator('input[type=password]').fill('fictional');
  await pp.getByRole('button',{name:'Sign in',exact:true}).click();
  await corner();await settled(before,'sign-in');
  await phoneShot('open-day-working');
  await noCard(openDay);await weekToday(false,openDay);
 });
 await check(`on ${friday}, a store closure the board never had off: no day-off card, so no new "I'm in today"`,async()=>{
  await openOn(friday,friday);await phoneShot('closed-day');
  await noCard(friday);
 });
 await check(`on ${thursday}, a store closure the board already had off: the same day-off card as before`,async()=>{
  await openOn(thursday,thursday);await dayOffCard(thursday);await phoneShot('closed-day-board-off');
 });
 await check(`back on ${openDay}, with the phone left open on the published 9 to 5`,async()=>{
  await openOn(openDay,'back on '+openDay);await noCard('back on '+openDay);
 });
 await check(`on ${openDay}, a first read held open: the board's day-off card shows while it waits, and the published 9 to 5 clears it when it lands`,async()=>{
  let release;holdOwn=new Promise(r=>{release=r;});
  const before=samReads();
  await phone.clock.setSystemTime(at(openDay));await pp.reload({waitUntil:'domcontentloaded'});await corner();
  await dayOffCard('while the first read is held');await phoneShot('held-read-board-off');
  assert.equal(samReads(),before,'the read is still held at the browser');
  holdOwn=null;release();
  await settled(before,'held read released');
  const until=Date.now()+10000;while(await card().count()>0){if(Date.now()>until)throw new Error('the published working day did not clear the card');await pp.waitForTimeout(100);}
  await phoneShot('held-read-released');
 });
 await check(`the manager sets Sam off on ${openDay}, saves and publishes again`,async()=>{
  const savedBefore=(await stored(month)).revision;
  await goTo(month);await editing();
  const day=planner().locator('#sheet');
  // One pass through the day's sheet: Sam goes Off, with his 9 to 5 removed on purpose.
  // The coworker's 9 to 5 stays, so the open day still meets its minimum and the month can publish.
  await planner().locator('#day-'+openDay).click();
  await day.locator('[data-set-status]').first().waitFor();
  // Off in one tap, and the sheet says the shift goes with it (fix 6).
  await day.locator(`[data-set-status="Off"][data-person="${SAM}"]`).click();
  await waitText(day.locator(`.assignment-person:has([data-person="${SAM}"]) .shift-removal`),/^Saving removes .+’s shift, 9:00 AM to 5:00 PM\.$/,'removal note');
  await shot('edit-day-sam-off');
  await day.locator('.day-commit button.primary').click();
  const problem=await day.locator('#day-error').innerText().catch(()=>'');assert.equal(problem,'',openDay+' applies: '+problem);
  const invalid=await day.locator('[data-status-person]').evaluateAll(c=>c.map(x=>x.validationMessage).filter(Boolean));assert.deepEqual(invalid,[],openDay+' refused');
  await view('month');
  await shot('republish-set');
  // Once a month is published, a save says the team keeps the published copy until the next publish.
  await waitText(status(),/^The team has the .+ schedule until you publish again\.$/,'second save');
  assert.ok((await stored(month)).revision>savedBefore,'saved again by itself');
  await confirmPublish();
  await waitText(status(),new RegExp(`^The team has ${monthLabel} on their phones\\.$`),'second publish');
  await shot('republished');
  const own=await call(signIn('sam'),{action:'own',storeId:STORE,month});
  assert.equal(own.body.days.find(d=>d.date===openDay).status,'off','Sam is off on '+openDay+' in the new publish');
 });
 await check(`the phone, brought back to the front on ${openDay}, picks up the republish and shows the usual day-off card`,async()=>{
  const before=samReads();
  // The browser's own signal that the app came back to the front. Headless pages are always
  // in front, so the signal is sent by hand; the app's handler and the read are the real ones.
  await pp.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
  await settled(before,'foreground');
  await dayOffCard('after the republish');await weekToday(true,'after the republish');await phoneShot('republished-foreground');
 });
 await check(`a refresh on ${openDay} still shows the republished day off`,async()=>{
  await openOn(openDay,'refresh');await dayOffCard('after a refresh');await weekToday(true,'after a refresh');await phoneShot('republished-refresh');
 });
 await phone.close();
 await check('a manager from another store cannot read, check or publish this store',async()=>{
  const other=signIn('southManager');
  for(const body of [{action:'load',storeId:STORE,month},{action:'status',storeId:STORE,month},{action:'own',storeId:STORE,month},
   {action:'outcome',storeId:STORE,month,requestId:'probe-other'},{action:'review',storeId:STORE,month,requestId:'probe-other-review'}])
   assert.equal((await call(other,body)).status,403,JSON.stringify(body));
 });

 // The months beside an edge week (Jorge, 21 Dec). The planner opens on this month; its last week runs into the next
 // month, which the screen reads in the background. Sam gets a short shift on this month's last day, so that day's
 // week reaches the next month. Until the next month is read, Sam on that day is unknown, never a conflict.
 if(await page.locator('.sc-planner-dialog').count())await closePlanner();
 await openPlanner();
 const here=await shownMonth();await closePlanner();
 const monthAfter=m=>{const [y,n]=m.split('-').map(Number);return new Date(Date.UTC(y,n,1)).toISOString().slice(0,7);};
 const longName=m=>new Date(m+'-01T12:00:00Z').toLocaleDateString('en-US',{month:'long',timeZone:'UTC'});
 const hereLast=(()=>{const [y,n]=here.split('-').map(Number);return new Date(Date.UTC(y,n,0)).toISOString().slice(0,10);})();
 const beside=monthAfter(here),farther=monthAfter(beside);
 const edgeReady=new Date(hereLast+'T12:00:00Z').getUTCDay()!==0&&hereLast>easternDay(new Date())
  &&monthsToSave.includes(here)&&monthsToSave.includes(beside)&&!monthsToSave.includes(farther);
 if(!edgeReady)console.log(`NOTE edge-week checks not run: ${here} and ${beside} don't share a future edge week this run, or the months set up don't fit`);
 else{
  const edgeDay=hereLast;
  const loads=m=>requests.filter(r=>r.action==='load'&&r.month===m);
  const hold=m=>{const f={action:'load',month:m,mode:'hold'};f.held=new Promise(r=>{f.release=r;});faults.push(f);return f;};
  const arrived=async(f,label)=>{const until=Date.now()+20000;while(!f.arrived){if(Date.now()>until)throw new Error(label+': the read never came');await page.waitForTimeout(100);}};
  const loadedOk=async(m,after,label)=>{const until=Date.now()+20000;while(!loads(m).slice(after).some(r=>r.status===200)){if(Date.now()>until)throw new Error(label+': '+m+' never loaded');await page.waitForTimeout(100);}};
  // Sam's state on the edge day, read from the day's own page in the manager view.
  // Sam's state on the edge day as the day editor's roster gives it (On, Unknown or Conflict). Outside editing a day
  // opens a popup instead, so this reads it in editing and leaves the day as it was with Cancel.
  const closeDay=async()=>{
   const pop=planner().locator('#month-day-popup[open] .month-pop-close');if(await pop.count())await pop.click();
   const cancel=planner().locator('#cancel-day');if(await cancel.isVisible().catch(()=>false))await cancel.click();
  };
  // Reads the state from the day editor, already in editing and Month view.
  const readState=async(day,id,name)=>{
   await planner().locator('#day-'+day).click({timeout:5000});
   const groups=planner().locator('#sheet .day-details .staffing-groups').first();await groups.waitFor({state:'attached',timeout:5000});
   return groups.evaluate((el,[id,name])=>{
    const own=el.querySelector(`.additional-person[data-person="${id}"] strong`);if(own)return own.textContent.trim();
    const member=[...el.querySelectorAll('.team-member')].find(x=>x.firstElementChild?.textContent.trim()===name);
    return member?member.querySelector('strong').textContent.trim():'not listed';
   },[id,name]);
  };
  const stateOf=async(day,id,name)=>{
   await closeDay();await editing();await view('month');
   const text=await readState(day,id,name);await closeDay();return text;
  };
  const samOn=()=>stateOf(edgeDay,SAM,samName);
  // A month the old schedule has facts for asks for them to be reviewed first; including them is what lets the setup
  // carry run, as it does for a manager.
  const includeFacts=async m=>{
   await waitState(['absent','ready'],'load '+m);
   const review=page.getByRole('button',{name:'Review existing schedule',exact:true});
   if(await review.isVisible().catch(()=>false)){await review.click();await page.getByRole('button',{name:'Include reviewed facts',exact:true}).click();}
  };
  // After a reload on a new month the dashboard can open the round-up over itself; it is closed the way a manager
  // would, by tapping outside it.
  const afterReload=async()=>{
   await page.locator('.sc-toggle:visible:enabled').first().waitFor({timeout:30000});
   const ru=page.locator('.ru-scrim');
   if(await ru.waitFor({state:'visible',timeout:4000}).then(()=>true,()=>false)){await ru.click({position:{x:4,y:4}});await ru.waitFor({state:'detached',timeout:10000});}
  };
  const waitSam=async(want,label)=>{const until=Date.now()+20000;let last='';while((last=await samOn().catch(e=>'error: '+e.message))!==want){if(Date.now()>until)throw new Error(`${label}: Sam on ${edgeDay} reads "${last}", not ${want}`);await page.waitForTimeout(300);}};
  const notConflict=async label=>{const state=await samOn();assert.notEqual(state,'Conflict',label+': unread hours are not a conflict');assert.equal(state,'Unknown',label);};
  // One shift on the edge day through Add shift, on the open planner.
  const addEdgeShift=async id=>{
   await planner().locator('#day-'+edgeDay).click();await planner().locator('#direct-add').click();
   await planner().locator('#direct-person').selectOption(id);
   await planner().locator('#direct-start').fill('10:00');await planner().locator('#direct-end').fill('14:00');
   await planner().locator('#direct-save').click();
   await Promise.race([planner().locator('#direct-start').waitFor({state:'detached'}),planner().locator('#direct-error:not(:empty)').waitFor()]);
   const refused=await planner().locator('#direct-error').count()?await planner().locator('#direct-error').innerText():'';assert.equal(refused,'','edge shift for '+id+': '+refused);
   await view('month');
  };
  await check(`${edgeDay} opens with Sam on 10 to 2, and with ${longName(beside)} read Sam is On`,async()=>{
   await openPlanner();await waitState(['ready','absent'],'load '+here);
   await editing();await setup('#rules');
   await sheet().locator('[name=editHoliday]').check();await sheet().locator('[name=holiday]').fill(edgeDay);
   await sheet().locator('[name=holidayState]').selectOption('open');
   await sheet().locator('button.primary').click();await sheet().locator('form').waitFor({state:'hidden'}).catch(()=>{});
   assert.equal(await sheet().locator('#error').innerText().catch(()=>''),'','edge day opens');
   await addEdgeShift(SAM);
   // The open day and Sam's shift can go out in two saves; the check waits for the one that carries the shift.
   const samSaved=async()=>((await stored(here)).draft?.overrides?.[edgeDay]?.shifts||[]).some(x=>x.personId===SAM&&x.startMinute===600&&x.endMinute===840);
   const until=Date.now()+20000;while(!await samSaved()){if(Date.now()>until)throw new Error('Sam on the edge day did not save');await page.waitForTimeout(200);}
   await loadedOk(beside,0,'edge week');await waitSam('On','with both months read');
   await waitText(status(),/^Saved \d{1,2}:\d{2} [AP]M$/,'edge day saved');
   await closePlanner();
  });
  // The client gives a read five seconds before it calls it failed. So that the edit fits inside a held read on any
  // runner, the first read fails, the day page is opened, and the read held is the one the Load button starts; the
  // change is typed and saved while it is out, and the read is let go once the edit has saved.
  await check(`${longName(beside)} held: Sam moves to 10 to 3 on ${edgeDay}, it saves while the read is out, survives it, and Sam is On once it lands`,async()=>{
   faults.push({action:'load',month:beside,mode:'fail'});
   const savedBefore=(await stored(here)).revision;
   await openPlanner();await waitState(['ready','absent'],'load '+here);
   await waitText(page.locator('.sc-edge-note'),/didn't load/,'edge note before the held read');
   await editing();await planner().locator('#day-'+edgeDay).click();
   const day=planner().locator('#sheet');await day.locator(`[data-end-person="${SAM}"]`).waitFor();
   const f=hold(beside),before=loads(beside).length;
   await page.getByRole('button',{name:'Load '+longName(beside),exact:true}).click();await arrived(f,'held read');
   await day.locator(`[data-end-person="${SAM}"]`).fill('15:00');
   await day.locator('.day-commit button.primary').click();
   const problem=await day.locator('#day-error').innerText().catch(()=>'');assert.equal(problem,'','Edit day applies: '+problem);
   while((await stored(here)).revision<=savedBefore){
    if(Date.now()>f.at+4500)throw new Error(`the edit had not saved ${Date.now()-f.at} ms into the held read; the save waits on ${beside}, or this runner is too slow for a five second hold`);
    await page.waitForTimeout(100);
   }
   assert.equal(loads(beside).slice(before).filter(r=>r.status).length,0,beside+' was still held when the edit saved');
   f.release();await loadedOk(beside,before,'released');
   if(await planner().locator('#cancel-day').isVisible())await planner().locator('#cancel-day').click();
   await view('month');
   await waitSam('On','after '+beside+' loads');await shot('edge-released');
   const saved=(await stored(here)).draft.overrides[edgeDay];
   assert.deepEqual(saved.shifts.map(x=>[x.personId,x.startMinute,x.endMinute]),[[SAM,600,900]],'the edit survived the read');
   assert.equal(await page.locator('.sc-edge-note').count(),0,'no edge note once '+beside+' loaded');
  });
  // As above, the held read is the Load button's, with the planner already in editing, so the one look at Sam fits
  // inside the five seconds on WebKit too.
  await check(`while ${longName(beside)} is held, Sam on ${edgeDay} is unknown, not a conflict`,async()=>{
   await closePlanner();
   faults.push({action:'load',month:beside,mode:'fail'});
   await openPlanner();await waitState(['ready','absent'],'load '+here);
   await waitText(page.locator('.sc-edge-note'),/didn't load/,'edge note before the held read');
   await editing();await view('month');
   const f=hold(beside),before=loads(beside).length;
   await page.getByRole('button',{name:'Load '+longName(beside),exact:true}).click();await arrived(f,'held read');
   const state=await readState(edgeDay,SAM,samName);
   assert.notEqual(state,'Conflict','while '+beside+' is held: unread hours are not a conflict');assert.equal(state,'Unknown','while '+beside+' is held');
   await shot('edge-held');
   const late=Date.now()-f.at;assert.ok(late<4800,`${late} ms into the held read before release; the client calls a read failed at five seconds`);
   f.release();await loadedOk(beside,before,'released');await waitSam('On','after '+beside+' loads');
  });
  await check(`${longName(beside)} fails to load: the screen says so, Sam stays unknown, and Load ${longName(beside)} brings Sam back On`,async()=>{
   await closePlanner();
   const before=loads(beside).length;faults.push({action:'load',month:beside,mode:'fail'});
   await openPlanner();await waitState(['ready','absent'],'load '+here);
   const note=page.locator('.sc-edge-note');
   await waitText(note,new RegExp(`^${longName(beside)} didn't load, so the week it shares with this month can't be checked yet\\.$`),'edge note');
   await notConflict('after '+beside+' failed');await shot('edge-failed');
   assert.equal(await shownMonth(),here,'still on '+here);
   await page.getByRole('button',{name:'Load '+longName(beside),exact:true}).click();
   await loadedOk(beside,before,'retried');
   await note.waitFor({state:'detached',timeout:10000});
   await waitSam('On','after the retry');await shot('edge-retried');
   assert.equal(await shownMonth(),here,'the retry stayed on '+here);
  });
  // Sage dot's case (21 Dec): the planner opens on a blank month, whose setup carry starts the read of the month
  // before. That read is held, the earlier month is opened while it is out, then it is let go. The month that comes
  // into view has to be set up from that one read, which means reading its own edge week from the month before it,
  // a month this session has not read. The browser's clock moves to the blank month so the planner opens there.
  const [fy,fm]=farther.split('-').map(Number),[by,bm]=beside.split('-').map(Number);
  const carryReady=new Date(Date.UTC(fy,fm-1,1)).getUTCDay()===1&&new Date(Date.UTC(by,bm-1,1)).getUTCDay()!==1;
  if(!carryReady)console.log(`NOTE setup-carry navigation check not run: ${farther} or ${beside} don't start on the days it needs this run`);
  else await check(`opened on blank ${longName(farther)}, its setup carry reads ${longName(beside)}; opening ${longName(beside)} while that read is out uses it once, reads ${longName(here)} for its edge week, and shows its shifts`,async()=>{
   await closePlanner();
   managerTime=at(farther+'-10').getTime();
   await page.context().clock.install({time:managerTime});
   await page.reload({waitUntil:'domcontentloaded'});await afterReload();
   const f=hold(beside),before=loads(beside).length,hereBefore=loads(here).length,statusBefore=requests.filter(r=>r.action==='status'&&r.month===beside).length;
   await openPlanner();
   assert.equal(await shownMonth(),farther,'the planner opens on '+farther);
   await includeFacts(farther);
   await arrived(f,'the setup carry read of '+beside);
   assert.equal(await shownMonth(),farther,beside+' was read by the carry, with '+farther+' still on screen');
   await view('month');await planner().locator('#previous').click();
   for(let i=0;i<50&&await shownMonth()!==beside;i++)await page.waitForTimeout(100);
   assert.equal(await shownMonth(),beside,beside+' on screen while its read is out');
   const late=Date.now()-f.at;assert.ok(late<4800,`${late} ms into the held read before release; the client calls a read failed at five seconds`);
   f.release();await loadedOk(beside,before,'released');
   await loadedOk(here,hereBefore,beside+"'s edge week from "+here);
   const until=Date.now()+20000;while(requests.filter(r=>r.action==='status'&&r.month===beside).length<=statusBefore){if(Date.now()>until)throw new Error(beside+' was not set up after its read');await page.waitForTimeout(100);}
   await page.waitForTimeout(1500);
   assert.equal(loads(beside).slice(before).length,1,'exactly one read of '+beside);
   assert.equal(loads(here).slice(hereBefore).length,1,'one new read of '+here);
   await waitState(['ready','absent','saved'],'shown '+beside);await shot('edge-carry');
   const partnerName=storeRow.roster.find(p=>p.id===partner)?.name||partner;
   assert.equal(await stateOf(openDay,partner,partnerName),'On',partnerName+' on '+openDay+', read from '+beside+' as it landed');
   assert.match(await stateOf(openDay,SAM,samName),/^(Off|Scheduled off)$/,'Sam on '+openDay);
  });
  // The other half of Sage dot's case: the carry's first read of the month before fails. Try again on that month
  // loads it, and the blank month then takes its setup, which it used to miss.
  const fourth=monthAfter(farther),probeDay=fourth+'-02';
  if(carryReady)await check(`opened on blank ${longName(fourth)}, the setup carry's read of ${longName(farther)} fails; Try again on ${longName(farther)} loads it and ${longName(fourth)} takes its setup`,async()=>{
   await closePlanner();
   managerTime=at(fourth+'-10').getTime();
   await page.context().clock.setSystemTime(managerTime);
   await page.reload({waitUntil:'domcontentloaded'});await afterReload();
   const before=loads(farther).length;faults.push({action:'load',month:farther,mode:'fail'});
   await openPlanner();
   assert.equal(await shownMonth(),fourth,'the planner opens on '+fourth);
   await includeFacts(fourth);
   const until=Date.now()+20000;while(!loads(farther).slice(before).some(r=>r.status===503)){if(Date.now()>until)throw new Error('the carry never read '+farther);await page.waitForTimeout(100);}
   await view('month');
   const blank=async()=>/(^|\s)unknown(\s|$)/.test(await planner().locator('#day-'+probeDay).getAttribute('class')||'');
   assert.ok(await blank(),probeDay+' has no store hours while '+farther+' failed');
   await planner().locator('#previous').click();
   for(let i=0;i<50&&await shownMonth()!==farther;i++)await page.waitForTimeout(100);
   assert.equal(await shownMonth(),farther,farther+' on screen');
   await page.getByRole('button',{name:'Try again',exact:true}).click();
   await loadedOk(farther,before,'Try again');
   await goTo(fourth);
   const done=Date.now()+20000;while(await blank()){if(Date.now()>done)throw new Error(fourth+' did not take its setup after '+farther+' loaded');await page.waitForTimeout(200);}
   await shot('carry-retried');
   assert.equal(loads(farther).slice(before).filter(r=>r.status===200).length,1,'one successful read of '+farther);
  });
 }
 assert.deepEqual(blocked,[],'every request stayed on this machine');
 assert.deepEqual(errors,[],'no page errors');
}catch(error){
 if(page){fs.writeFileSync(path.join(EVIDENCE,'failure-body.txt'),await page.locator('body').innerText().catch(()=>''));await shot('failure');}
 console.error('FAIL '+step+'\n'+String(error?.stack||error));
 console.error('requests '+JSON.stringify(requests.slice(-30)));
 console.error('review diagnosis '+JSON.stringify(diagnoses));
 if(errors.length)console.error('errors '+JSON.stringify(errors.slice(0,10)));
 process.exitCode=1;
}finally{
 for(const close of [()=>browser?.close(),()=>new Promise(r=>server?server.close(r):r()),()=>mock?.kill()]){try{await close();}catch{}}
 for(const p of pools){try{await p.end();}catch{}}
 if(started){try{await pgctl(['-w','-t','15','-m','fast','stop']);}catch{}}
 await rm(root,{recursive:true,force:true});
 fs.writeFileSync(path.join(EVIDENCE,'result.json'),JSON.stringify({passed:results,step,requests,diagnoses,errors,blocked,cleanedUp:!existsSync(root)},null,2));
 console.log(JSON.stringify({passed:results.length,failed:process.exitCode?1:0,cleanedUp:!existsSync(root)}));
}
