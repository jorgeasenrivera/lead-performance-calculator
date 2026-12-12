// Staging only. Composes the manual Scheduler endpoint against the
// sage-scheduler-staging Supabase project, which holds fictional stores and
// accounts, so a manager can publish and a salesperson can read the result on a
// phone without touching the live project. It runs only on a Vercel preview that
// sets SCHEDULER_MANUAL_STAGING and points SCHEDULER_SUPABASE_URL at that
// project. Production, the live project and every other project are refused
// before a pool or a client is created.
import {Pool as PgPool} from 'pg';
import {createClient as supabaseClient} from '@supabase/supabase-js';
import {schedulerConnectionConfig,createSchedulerPgTransport,createDraftPermissionFor} from './_scheduler-pg-transport.mjs';
import {createSchedulerCapturePort} from './_scheduler-capture-port.mjs';
import {createManualSchedulerServer} from './_scheduler-manual-server.mjs';

export const STAGING_REF='bffcpjdasswveqnekixv';
const STAGING_URL='https://'+STAGING_REF+'.supabase.co';
const notConfigured=()=>Object.assign(Error('storage-not-configured'),{code:'storage-not-configured'});

export function stagingSelected(env={}){
 return env.VERCEL_ENV==='preview'&&env.SCHEDULER_MANUAL_STAGING==='1'&&env.SCHEDULER_SUPABASE_URL===STAGING_URL
  &&typeof env.SCHEDULER_SUPABASE_ANON_KEY==='string'&&env.SCHEDULER_SUPABASE_ANON_KEY.length>0;
}

// Two pools: the runtime role for the gateway functions, and a staging capture
// role for what the injected harness gives its owner connection (the roster
// capture, the profile read and the publish grant). Neither exists on live.
export function createStagingManualHandler({env=process.env,Pool=PgPool,createClient=supabaseClient,now=()=>new Date().toISOString(),log=console.error}={}){
 if(!stagingSelected(env))throw notConfigured();
 const runtime=new Pool(schedulerConnectionConfig(env,{ref:STAGING_REF}));
 const owner=new Pool(schedulerConnectionConfig(env,{ref:STAGING_REF,role:'scheduler_staging_capture',variable:'SCHEDULER_CAPTURE_DATABASE_URL'}));
 for(const p of [runtime,owner])p.on('error',()=>{});
 const query=(text,values)=>owner.query(text,values);
 const auth=createClient(STAGING_URL,env.SCHEDULER_SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}).auth;
 const profileRead=id=>({maybeSingle:async()=>{
  try{const r=await query('SELECT id::text,role,stores,active,pending FROM public.profiles WHERE id=$1::uuid',[id]);return {data:r.rows[0]||null,error:null};}
  catch{return {data:null,error:{status:503}};}
 }});
 const identityDb={auth:{getUser:token=>auth.getUser(token)},
  from:table=>{if(table!=='profiles')throw notConfigured();return {select:()=>({eq:(_column,id)=>profileRead(id)})};}};
 const transport=createSchedulerPgTransport({pool:runtime,publicationV2:true});
 const handler=createManualSchedulerServer({enabled:true,identityDb,transport,capturePort:createSchedulerCapturePort({query}),
  draftPermissionFor:createDraftPermissionFor(transport),
  publishPermissionFor:async a=>(await query('SELECT 1 FROM scheduler_policy.publication_grants_v2 WHERE actor_id=$1::uuid AND store_id=$2 AND enabled',[a.actorId,a.storeId])).rowCount===1,
  now});
 // The transport turns every connection failure into one storage code, which
 // hides a wrong pooler host or a TLS refusal. The first request records each
 // pool's error code once (a code only, never a message, which can carry the
 // user name), so the staging setup can be checked from the runtime logs.
 let checked=false;
 return async(req,res)=>{
  if(!checked){checked=true;
   const code=async p=>{try{await p.query('SELECT 1');return 'ok';}catch(e){return typeof e?.code==='string'?e.code.slice(0,40):'error';}};
   log('scheduler-staging connect runtime='+await code(runtime)+' capture='+await code(owner));
  }
  return handler(req,res);
 };
}
