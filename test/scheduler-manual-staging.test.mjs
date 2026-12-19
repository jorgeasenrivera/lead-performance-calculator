import {test} from 'node:test';
import assert from 'node:assert/strict';
import {schedulerConnectionConfig} from '../api/_scheduler-pg-transport.mjs';
import {stagingSelected,createStagingManualHandler,STAGING_REF} from '../api/_scheduler-manual-staging.mjs';
import handler,{createManualSchedulerHandler} from '../api/scheduler-manual.mjs';
import {IncomingMessage} from 'node:http';
import {Socket} from 'node:net';

const pooled=(role,ref)=>`postgresql://${role}.${ref}:synthetic%21@synthetic.pooler.supabase.com:5432/postgres?sslmode=require`;
const staging={VERCEL_ENV:'preview',SCHEDULER_MANUAL_STAGING:'1',SCHEDULER_SUPABASE_URL:'https://'+STAGING_REF+'.supabase.co',SCHEDULER_SUPABASE_ANON_KEY:'synthetic-anon',
 SCHEDULER_DATABASE_URL:pooled('scheduler_runtime',STAGING_REF),SCHEDULER_CAPTURE_DATABASE_URL:pooled('scheduler_staging_capture',STAGING_REF)};
const res=()=>{const r={headers:{},setHeader(k,v){r.headers[k]=v;},status(s){r.code=s;return r;},json(b){r.body=b;return r;}};return r;};

test('the live default is unchanged and the staging roles stay on the staging project',()=>{
 assert.equal(schedulerConnectionConfig({SCHEDULER_DATABASE_URL:pooled('scheduler_runtime','dydfevdnpppvxgdptiwv')}).user,'scheduler_runtime.dydfevdnpppvxgdptiwv');
 assert.equal(schedulerConnectionConfig(staging,{ref:STAGING_REF}).user,'scheduler_runtime.'+STAGING_REF);
 assert.equal(schedulerConnectionConfig(staging,{ref:STAGING_REF,role:'scheduler_staging_capture',variable:'SCHEDULER_CAPTURE_DATABASE_URL'}).user,'scheduler_staging_capture.'+STAGING_REF);
 const refused=[
  [{SCHEDULER_DATABASE_URL:pooled('scheduler_staging_capture','dydfevdnpppvxgdptiwv')},{role:'scheduler_staging_capture'}],
  [{SCHEDULER_DATABASE_URL:pooled('scheduler_runtime',STAGING_REF)},{}],
  [{SCHEDULER_DATABASE_URL:pooled('scheduler_runtime','dydfevdnpppvxgdptiwv')},{ref:STAGING_REF}],
  [{SCHEDULER_DATABASE_URL:pooled('postgres',STAGING_REF)},{ref:STAGING_REF,role:'postgres'}],
  [{SCHEDULER_DATABASE_URL:pooled('scheduler_runtime','otherproject')},{ref:'otherproject'}],
  [{OTHER:pooled('scheduler_runtime',STAGING_REF)},{ref:STAGING_REF,variable:'OTHER'}],
 ];
 for(const [env,opts] of refused)assert.throws(()=>schedulerConnectionConfig(env,opts),e=>e.code==='storage-not-configured');
});

test('staging is selected only on a preview that opts in and names the staging project',()=>{
 assert.equal(stagingSelected(staging),true);
 for(const change of [{VERCEL_ENV:'production'},{VERCEL_ENV:undefined},{SCHEDULER_MANUAL_STAGING:'0'},
  {SCHEDULER_SUPABASE_URL:'https://dydfevdnpppvxgdptiwv.supabase.co'},{SCHEDULER_SUPABASE_ANON_KEY:''}])
  assert.equal(stagingSelected({...staging,...change}),false);
});

test('a refused selection creates no pool and no client',()=>{
 let made=0;const Pool=function(){made++;this.on=()=>{};};
 for(const change of [{VERCEL_ENV:'production'},{SCHEDULER_SUPABASE_URL:'https://dydfevdnpppvxgdptiwv.supabase.co'}])
  assert.throws(()=>createStagingManualHandler({env:{...staging,...change},Pool,createClient:()=>{made++;}}),e=>e.code==='storage-not-configured');
 assert.equal(made,0);
});

test('the staging handler checks each pool once and logs codes only',async()=>{
 const logs=[],queries=[];
 const Pool=function(c){this.on=()=>{};this.query=async t=>{queries.push([c.user,t]);if(c.user.startsWith('scheduler_staging_capture'))throw Object.assign(Error('password for scheduler_staging_capture failed'),{code:'28P01'});return {rows:[]};};this.connect=async()=>{throw Error('unused');};this.end=async()=>{};};
 const h=createStagingManualHandler({env:staging,Pool,createClient:()=>({auth:{getUser:async()=>({data:{user:null},error:{status:401}})}}),log:m=>logs.push(m)});
 for(let i=0;i<2;i++){const r=res();await h({method:'POST',headers:{},query:{},body:{action:'own',storeId:'sage-demo',month:'2026-12'}},r);assert.equal(r.code,401);}
 assert.deepEqual(logs,['scheduler-staging connect runtime=ok capture=28P01']);
 assert.equal(queries.filter(([,t])=>t==='SELECT 1').length,2);
});

test('the deployed endpoint stays off without the staging opt-in',async()=>{
 for(const env of [{},{VERCEL_ENV:'production',SCHEDULER_MANUAL_STAGING:'1'}]){
  const saved={VERCEL_ENV:process.env.VERCEL_ENV,SCHEDULER_MANUAL_STAGING:process.env.SCHEDULER_MANUAL_STAGING};
  Object.assign(process.env,env);
  try{const r=res();await handler({method:'POST',headers:{},body:{}},r);assert.equal(r.code,503);assert.deepEqual(r.body,{error:'storage-not-configured'});}
  finally{for(const [k,v] of Object.entries(saved))if(v===undefined)delete process.env[k];else process.env[k]=v;}
 }
});

test('load and save hand the bearer to the draft handler from a real Node request',async()=>{
 const seen=[];
 const h=createManualSchedulerHandler({enabled:true,identity:{verifyToken:async()=>null,profileOf:async()=>null},
  draftHandler:async(req,r)=>{seen.push({method:req.method,auth:req.headers?.authorization,body:req.body});return r.status(200).json({ok:true});},
  publication:{own:async()=>({}),publish:async()=>({}),status:async()=>({})},capture:{capture:async()=>({})},grantFor:async()=>false,now:()=>'2026-12-16T00:00:00Z'});
 // On Node the headers live behind a prototype getter, which a spread drops.
 const req=new IncomingMessage(new Socket());req.method='POST';req.headers={authorization:'Bearer synthetic-token'};
 assert.equal(Object.prototype.hasOwnProperty.call(req,'headers'),false);
 req.body={action:'load',storeId:'sage-demo',month:'2026-12'};
 const out=res();await h(req,out);
 assert.equal(out.code,200);
 assert.deepEqual(seen,[{method:'POST',auth:'Bearer synthetic-token',body:{op:'read',storeId:'sage-demo',month:'2026-12',input:{kind:'draft'}}}]);
});
