// Production only. Composes the manual Scheduler endpoint against the live
// Supabase project. It is selected only on a Vercel production deployment that
// sets SCHEDULER_MANUAL_LIVE to 1 and points SCHEDULER_SUPABASE_URL at the live
// project; every other environment, project or role is refused before a pool or
// a client is created. With the switch off, which is how it ships, the endpoint
// answers storage-not-configured exactly as before.
//
// Two connections, each with the least it needs:
// - scheduler_runtime calls the gateway functions (draft read and save,
//   publish, own read, status) and nothing else.
// - scheduler_capture calls five scheduler_private functions (snapshot,
//   register, profile, publish grant, context) and holds no table privilege, so
//   no row level security policy has to name it. See capture-role.sql.
// Whether a manager sees Save or Publish is a separate, client-side switch
// (VITE_SCHEDULER_DRAFT_PILOT), and who may act is decided by the grant rows.
import {Pool as PgPool} from 'pg';
import {createClient as supabaseClient} from '@supabase/supabase-js';
import {schedulerConnectionConfig,createSchedulerPgTransport,createDraftPermissionFor} from './_scheduler-pg-transport.mjs';
import {createSchedulerCapturePort} from './_scheduler-capture-port.mjs';
import {createManualSchedulerServer} from './_scheduler-manual-server.mjs';

export const LIVE_REF='dydfevdnpppvxgdptiwv';
const LIVE_URL='https://'+LIVE_REF+'.supabase.co';
const notConfigured=()=>Object.assign(Error('storage-not-configured'),{code:'storage-not-configured'});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function liveSelected(env={}){
 return env.VERCEL_ENV==='production'&&env.SCHEDULER_MANUAL_LIVE==='1'&&env.SCHEDULER_SUPABASE_URL===LIVE_URL
  &&typeof env.SCHEDULER_SUPABASE_ANON_KEY==='string'&&env.SCHEDULER_SUPABASE_ANON_KEY.length>0;
}

// The composition itself, given two pools that are already connected as the
// two roles. The production factory below builds them from the environment; the
// throwaway-database proof (scripts/scheduler-manual/live-roles.mjs) passes its
// own, connected as the same two roles, so both run this exact code.
export function composeLiveManualHandler({runtime,capture,auth,now=()=>new Date().toISOString()}={}){
 if(typeof runtime?.query!=='function'||typeof capture?.query!=='function'||typeof auth?.getUser!=='function')throw notConfigured();
 const query=(text,values)=>capture.query(text,values);
 const profileRead=id=>({maybeSingle:async()=>{
  if(typeof id!=='string'||!UUID.test(id))return {data:null,error:null};
  try{const r=await query('SELECT scheduler_private.capture_profile_v1($1::uuid) AS value',[id]);return {data:r.rows[0]?.value||null,error:null};}
  catch{return {data:null,error:{status:503}};}
 }});
 const identityDb={auth:{getUser:token=>auth.getUser(token)},
  from:table=>{if(table!=='profiles')throw notConfigured();return {select:()=>({eq:(_column,id)=>profileRead(id)})};}};
 const transport=createSchedulerPgTransport({pool:runtime,publicationV2:true});
 return createManualSchedulerServer({enabled:true,identityDb,transport,capturePort:createSchedulerCapturePort({query,readers:'functions'}),
  draftPermissionFor:createDraftPermissionFor(transport),
  publishPermissionFor:async a=>{
   if(typeof a?.actorId!=='string'||!UUID.test(a.actorId))return false;
   const r=await query('SELECT scheduler_private.capture_publish_grant_v1($1::uuid,$2::text) AS value',[a.actorId,a.storeId]);
   return r.rows[0]?.value===true;
  },
  now});
}

export function createLiveManualHandler({env=process.env,Pool=PgPool,createClient=supabaseClient,now,log=console.error}={}){
 if(!liveSelected(env))throw notConfigured();
 const runtime=new Pool(schedulerConnectionConfig(env,{ref:LIVE_REF}));
 const capture=new Pool(schedulerConnectionConfig(env,{ref:LIVE_REF,role:'scheduler_capture',variable:'SCHEDULER_CAPTURE_DATABASE_URL'}));
 for(const p of [runtime,capture])p.on('error',()=>{});
 const auth=createClient(LIVE_URL,env.SCHEDULER_SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}).auth;
 const handler=composeLiveManualHandler({runtime,capture,auth,now});
 // The transport turns every connection failure into one storage code. The
 // first request records each pool's error code once (a code only, never a
 // message, which can carry the user name), so the setup can be checked from
 // the runtime logs after the switch goes on.
 let checked=false;
 return async(req,res)=>{
  if(!checked){checked=true;
   const code=async p=>{try{await p.query('SELECT 1');return 'ok';}catch(e){return typeof e?.code==='string'?e.code.slice(0,40):'error';}};
   log('scheduler-live connect runtime='+await code(runtime)+' capture='+await code(capture));
  }
  return handler(req,res);
 };
}
