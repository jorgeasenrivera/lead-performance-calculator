import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {schedulerConnectionConfig} from '../api/_scheduler-pg-transport.mjs';
import {liveSelected,createLiveManualHandler,composeLiveManualHandler,LIVE_REF} from '../api/_scheduler-manual-live.mjs';
import {STAGING_REF} from '../api/_scheduler-manual-staging.mjs';
import {createSchedulerCapturePort} from '../api/_scheduler-capture-port.mjs';
import handler from '../api/scheduler-manual.mjs';

const pooled=(role,ref)=>`postgresql://${role}.${ref}:synthetic%21@synthetic.pooler.supabase.com:5432/postgres?sslmode=require`;
const live={VERCEL_ENV:'production',SCHEDULER_MANUAL_LIVE:'1',SCHEDULER_SUPABASE_URL:'https://'+LIVE_REF+'.supabase.co',SCHEDULER_SUPABASE_ANON_KEY:'synthetic-anon',
 SCHEDULER_DATABASE_URL:pooled('scheduler_runtime',LIVE_REF),SCHEDULER_CAPTURE_DATABASE_URL:pooled('scheduler_capture',LIVE_REF)};
const res=()=>{const r={headers:{},setHeader(k,v){r.headers[k]=v;},status(s){r.code=s;return r;},json(b){r.body=b;return r;}};return r;};
const read=rel=>readFileSync(new URL(rel,import.meta.url),'utf8');

test('each project takes only its own capture role',()=>{
 const cfg=(env,opts)=>schedulerConnectionConfig(env,opts).user;
 assert.equal(cfg(live,{ref:LIVE_REF,role:'scheduler_capture',variable:'SCHEDULER_CAPTURE_DATABASE_URL'}),'scheduler_capture.'+LIVE_REF);
 for(const [url,opts] of [
  [pooled('scheduler_capture',STAGING_REF),{ref:STAGING_REF,role:'scheduler_capture',variable:'SCHEDULER_CAPTURE_DATABASE_URL'}],
  [pooled('scheduler_staging_capture',LIVE_REF),{ref:LIVE_REF,role:'scheduler_staging_capture',variable:'SCHEDULER_CAPTURE_DATABASE_URL'}],
  [pooled('scheduler_capture',LIVE_REF),{ref:LIVE_REF,role:'scheduler_runtime',variable:'SCHEDULER_CAPTURE_DATABASE_URL'}],
  [pooled('postgres',LIVE_REF),{ref:LIVE_REF,role:'postgres',variable:'SCHEDULER_CAPTURE_DATABASE_URL'}],
 ])assert.throws(()=>schedulerConnectionConfig({SCHEDULER_CAPTURE_DATABASE_URL:url},opts),e=>e.code==='storage-not-configured');
});

test('live is selected only on production with the switch at 1 and the live project named',()=>{
 assert.equal(liveSelected(live),true);
 for(const change of [{VERCEL_ENV:'preview'},{VERCEL_ENV:undefined},{SCHEDULER_MANUAL_LIVE:'0'},{SCHEDULER_MANUAL_LIVE:undefined},{SCHEDULER_MANUAL_LIVE:'true'},
  {SCHEDULER_SUPABASE_URL:'https://'+STAGING_REF+'.supabase.co'},{SCHEDULER_SUPABASE_ANON_KEY:''}])
  assert.equal(liveSelected({...live,...change}),false,JSON.stringify(change));
});

test('a refused live selection creates no pool and no client',()=>{
 let made=0;const Pool=function(){made++;this.on=()=>{};};
 for(const change of [{SCHEDULER_MANUAL_LIVE:'0'},{VERCEL_ENV:'preview'},{SCHEDULER_SUPABASE_URL:'https://'+STAGING_REF+'.supabase.co'}])
  assert.throws(()=>createLiveManualHandler({env:{...live,...change},Pool,createClient:()=>{made++;}}),e=>e.code==='storage-not-configured');
 assert.equal(made,0);
});

test('the live handler signs in as the two live roles, checks each once and logs codes only',async()=>{
 const logs=[],users=[];
 const Pool=function(c){users.push(c.user);this.on=()=>{};this.query=async t=>{if(t==='SELECT 1'&&c.user.startsWith('scheduler_capture'))throw Object.assign(Error('password for scheduler_capture failed'),{code:'28P01'});return {rows:[]};};this.connect=async()=>{throw Error('unused');};this.end=async()=>{};};
 const h=createLiveManualHandler({env:live,Pool,createClient:()=>({auth:{getUser:async()=>({data:{user:null},error:{status:401}})}}),log:m=>logs.push(m)});
 assert.deepEqual(users,['scheduler_runtime.'+LIVE_REF,'scheduler_capture.'+LIVE_REF]);
 for(let i=0;i<2;i++){const r=res();await h({method:'POST',headers:{authorization:'Bearer x'},query:{},body:{action:'own',storeId:'holler-ford',month:'2026-12'}},r);assert.equal(r.code,401);}
 assert.deepEqual(logs,['scheduler-live connect runtime=ok capture=28P01']);
});

test('the deployed endpoint stays off in production until SCHEDULER_MANUAL_LIVE is 1, and a preview never takes the live switch',async()=>{
 const keys=['VERCEL_ENV','SCHEDULER_MANUAL_STAGING','SCHEDULER_MANUAL_LIVE','SCHEDULER_SUPABASE_URL','SCHEDULER_SUPABASE_ANON_KEY'];
 for(const env of [{VERCEL_ENV:'production'},{VERCEL_ENV:'production',SCHEDULER_MANUAL_LIVE:'0'},{VERCEL_ENV:'preview',SCHEDULER_MANUAL_LIVE:'1'},
  // On, but missing its connection settings: still not configured, never a live pool.
  {VERCEL_ENV:'production',SCHEDULER_MANUAL_LIVE:'1',SCHEDULER_SUPABASE_URL:'https://'+LIVE_REF+'.supabase.co'}]){
  const saved=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
  for(const k of keys)delete process.env[k];Object.assign(process.env,env);
  try{const r=res();await handler({method:'POST',headers:{},body:{}},r);assert.equal(r.code,503,JSON.stringify(env));assert.deepEqual(r.body,{error:'storage-not-configured'});}
  finally{for(const [k,v] of Object.entries(saved))if(v===undefined)delete process.env[k];else process.env[k]=v;}
 }
});

test('the live composition reads profiles, grants and contexts only through the capture functions',async()=>{
 const seen=[];
 const capture={query:async(text,values)=>{seen.push(text);
  if(text.includes('capture_profile_v1'))return {rows:[{value:{id:values[0],role:'manager',stores:['holler-ford'],active:true,pending:false}}]};
  if(text.includes('capture_publish_grant_v1'))return {rows:[{value:false}]};
  return {rows:[]};}};
 const runtime={query:async()=>({rows:[]}),connect:async()=>{throw Error('unused');},on:()=>{},end:async()=>{}};
 const h=composeLiveManualHandler({runtime,capture,auth:{getUser:async()=>({data:{user:{id:'00000000-0000-4000-8000-0000000000a1'}},error:null})}});
 const r=res();await h({method:'POST',headers:{authorization:'Bearer synthetic'},query:{},body:{action:'review',storeId:'holler-ford',month:'2026-12',requestId:'r1'}},r);
 assert.equal(r.code,403);
 assert.ok(seen.length>0);
 for(const text of seen)assert.match(text,/^SELECT scheduler_private\.capture_(profile|publish_grant|context|snapshot)_v1\(/,text);
 const source=read('../api/_scheduler-manual-live.mjs');
 assert.doesNotMatch(source,/FROM\s+(public|scheduler_policy|scheduler_private)\./);
});

test('the function-reader capture port reads the context through its function',async()=>{
 const seen=[];const port=createSchedulerCapturePort({query:async t=>{seen.push(t);return {rows:[{value:'{"v":1}'}]};},readers:'functions'});
 assert.deepEqual(await port.context('a'.repeat(64)),{contextText:'{"v":1}'});
 assert.deepEqual(seen,['SELECT scheduler_private.capture_context_v1($1::text) AS value']);
 const missing=createSchedulerCapturePort({query:async()=>({rows:[{value:null}]}),readers:'functions'});
 await assert.rejects(missing.context('b'.repeat(64)),e=>e.code==='storage-unavailable');
 assert.throws(()=>createSchedulerCapturePort({query:async()=>({}),readers:'other'}),e=>e.code==='storage-not-configured');
});

test('the capture role is granted functions only: no table privilege and no policy',()=>{
 const sql=read('../scripts/scheduler-source-capture/capture-role.sql').replace(/--[^\n]*/g,'');
 assert.match(sql,/CREATE ROLE scheduler_capture LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;/);
 assert.doesNotMatch(sql,/PASSWORD/i);
 assert.doesNotMatch(sql,/CREATE POLICY/i);
 assert.doesNotMatch(sql,/GRANT\s+(SELECT|INSERT|UPDATE|DELETE|TRUNCATE|ALL)\b/i);
 const granted=[...sql.matchAll(/GRANT EXECUTE ON FUNCTION([\s\S]*?)TO scheduler_capture;/g)].map(m=>m[1].replace(/\s+/g,'')).join(',');
 assert.equal(granted,'scheduler_private.capture_snapshot_v1(text,text),scheduler_private.register_capture_v1(jsonb,text),scheduler_private.capture_profile_v1(uuid),scheduler_private.capture_publish_grant_v1(uuid,text),scheduler_private.capture_context_v1(text)');
 for(const fn of ['capture_profile_v1','capture_publish_grant_v1','capture_context_v1'])
  assert.match(sql,new RegExp('CREATE FUNCTION scheduler_private\\.'+fn+'\\([^)]*\\)[^$]*STABLE SECURITY DEFINER SET search_path=\'\''));
});

test('the app_data triggers do Scheduler work only for stores with Publish on',()=>{
 const sql=read('../scripts/scheduler-source-capture/capture.sql');
 const fn=sql.slice(sql.indexOf('CREATE FUNCTION scheduler_private.capture_app_changed_v1'),sql.indexOf('CREATE TRIGGER capture_app_insert'));
 assert.match(fn,/WHERE EXISTS\(SELECT 1 FROM scheduler_policy\.publication_scope_v2 p WHERE p\.store_id=q\.id AND p\.enabled\)/);
 for(const op of ['insert','update','delete','truncate'])assert.match(sql,new RegExp('CREATE TRIGGER capture_scope_'+op+' AFTER '+op.toUpperCase()+' ON scheduler_policy\\.publication_scope_v2'));
});
