import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import { promisify } from 'node:util';
import pg from 'pg';
import { createProtectedRoomAdapter } from './protected-room-adapter.mjs';
import { localClock } from '../../api/_rooms.mjs';

const bin=process.env.SCHEDULER_PG_BIN||'/usr/lib/postgresql/17/bin';
const run=promisify(execFile), root=await mkdtemp(process.cwd()+'/.room-trigger-pg-');
await mkdir(root+'/socket',{mode:0o700});
const pgctl=args=>run(bin+'/pg_ctl',['-D',root+'/data',...args]);
const store='fictional', day=localClock().day, scope=store+':'+day;
const person='associate-a', account='account-a', right='fixture-session-a', wrong='fixture-session-unlinked';
const legacySecret='fictional-legacy-hook-secret-32-characters';
const linkedSecret='fictional-linked-hook-secret-32-characters';
const db=new pg.Client({host:root+'/socket',port:5432,user:'pgproof',database:'postgres',ssl:false});
let started=false;
const provider=[];
globalThis.roomFixtureSend=async (platform,message)=>{provider.push({platform,message});return {ok:true};};
const hooks=registerHooks({load(url,c,next){
  const result=next(url,c);
  const providerName=url.endsWith('/_push-apns.mjs')?'Apns':url.endsWith('/_push-fcm.mjs')?'Fcm':null;
  if(!providerName)return result;
  const source=String(result.source).replace('export async function send'+providerName+'(', 'async function realSend'+providerName+'(');
  return {...result,source:source+'\nexport const send'+providerName+' = message=>globalThis.roomFixtureSend("'+providerName+'",message);'};
}});
const args=(...v)=>db.query(...v);
const one=async(...v)=>(await args(...v)).rows[0];
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
function res(){
  return {code:0,body:null,status(code){this.code=code;return this;},json(body){this.body=body;return this;}};
}
try{
  await run(bin+'/initdb',['-D',root+'/data','-U','pgproof','--auth-local=trust','--auth-host=reject','--no-instructions']);
  await writeFile(root+'/data/postgresql.conf',`listen_addresses=''\nunix_socket_directories='${root}/socket'\nunix_socket_permissions=0700\n`);
  await pgctl(['-l',root+'/postgres.log','-w','start']);started=true;
  await db.connect();
  assert.equal((await one('SHOW listen_addresses')).listen_addresses,'');
  await args(`
    CREATE TABLE public.floor_public(id text PRIMARY KEY,data jsonb,updated_at timestamptz);
    CREATE TABLE public.queue_public(LIKE public.floor_public INCLUDING ALL);
    CREATE TABLE proof_events(seq bigint GENERATED ALWAYS AS IDENTITY, body jsonb);
    CREATE SCHEMA supabase_functions;
    -- Hosted HTTP transport is substituted with a durable local payload capture.
    CREATE FUNCTION supabase_functions.http_request() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        INSERT INTO proof_events(body) VALUES(jsonb_build_object('type',TG_OP,'schema',TG_TABLE_SCHEMA,
          'table',TG_TABLE_NAME,'record',to_jsonb(NEW),'old_record',CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD) END));
        RETURN NEW;
      END $$;
  `);
  const baseline=await readFile(new URL('../../supabase/reference/2026-09-12-baseline.sql',import.meta.url),'utf8');
  const definitions=[...baseline.matchAll(/create trigger (?:queue|floor)_changed[\s\S]*?5000'\);/g)].map(m=>m[0]);
  assert.equal(definitions.length,2);
  for(const sql of definitions)await args(sql);
  const floor={line:[{id:person,label:'Fictional A',status:'waiting'}],history:[]};
  const phone={...floor,stations:{'1':{id:person,at:new Date().toISOString()}}};
  const config={stores:[{id:store,rooms:{floor:true,line:true}}]};
  for(const [table,row] of [['floor_public',floor],['queue_public',phone]])await args(`INSERT INTO ${table} VALUES($1,$2,date_trunc('milliseconds',now()))`,[scope,row]);
  await args('TRUNCATE proof_events RESTART IDENTITY');
  const destinations=[{id:'apple',store,person_id:person,platform:'ios',activity_token:'fictional-ios'},
    {id:'droid',store,person_id:person,platform:'android',fcm_token:'fictional-android'}];
  process.env.SUPABASE_URL='http://127.0.0.1:1';
  process.env.SUPABASE_SERVICE_ROLE_KEY='fictional-local-service';
  process.env.QUEUE_HOOK_SECRET=legacySecret;
  globalThis.fetch=async(input,init={})=>{
    const url=new URL(typeof input==='string'||input instanceof URL?input:input.url);
    assert.equal(url.origin,'http://127.0.0.1:1','no network outside fixture');
    const headers=new Headers(init.headers), eq=k=>url.searchParams.get(k)?.replace(/^eq\./,'');
    if(url.pathname==='/auth/v1/user'){
      const token=headers.get('authorization');
      if(token===`Bearer ${right}`)return json({id:account});
      if(token===`Bearer ${wrong}`)return json({id:'unlinked'});
      return json({message:'fixture invalid session'},401);
    }
    const table=url.pathname.split('/').at(-1);
    if(table==='floor_people')return json(eq('user_id')===account&&eq('store')===store?[{person_id:person}]:[]);
    if(table==='app_data')return json([{value:config}]);
    if(table==='device_tokens')return json(eq('store')===store?destinations:[]);
    assert.ok(['floor_public','queue_public'].includes(table),table);
    if(init.method==='PATCH'){
      const next=JSON.parse(init.body);
      const r=await args(`UPDATE ${table} SET data=$1,updated_at=$2 WHERE id=$3 AND updated_at=$4 RETURNING id`,[next.data,next.updated_at,eq('id'),eq('updated_at')]);
      return json(r.rows);
    }
    return json((await args(`SELECT data,updated_at FROM ${table} WHERE id=$1`,[eq('id')])).rows);
  };
  const {default:write}=await import('../../api/queue-action.mjs');
  const {default:legacy}=await import('../../api/queue-changed.mjs');
  async function press(action,token=right,target=store){
    const r=res();await write({method:'POST',headers:{authorization:'Bearer '+token},body:{store:target,date:day,action,personId:'untrusted'}},r);return r;
  }
  const n=async()=>Number((await one('SELECT count(*) FROM proof_events')).count);
  assert.equal((await press('lunch','invalid')).code,401);
  assert.equal((await press('lunch',wrong)).code,403);
  assert.equal((await press('lunch',right,'other-store')).code,403);
  assert.equal(await n(),0);
  const lunch=await press('lunch');
  assert.equal(lunch.body.status,'lunch',JSON.stringify(lunch));
  await args('SELECT pg_sleep(.005)');
  const back=await press('back');
  assert.equal(back.body.status,'waiting',JSON.stringify(back));
  const events=(await args('SELECT body FROM proof_events ORDER BY seq')).rows.map(r=>r.body);
  assert.equal(events.length,2);
  assert.equal(events[0].record.data.line[0].id,person);
  assert.equal(events[0].record.data.line[0].status,'lunch');
  assert.equal(events[1].record.data.line[0].status,'waiting');
  async function legacyCall(body,secret=legacySecret){
    const r=res();await legacy({method:'POST',headers:{'x-lpc-secret':secret},body},r);return r;
  }
  assert.equal((await legacyCall(events[1],linkedSecret)).code,401);
  assert.equal(provider.length,0);
  await legacyCall(events[1]);
  const beforeLate=provider.length;
  await legacyCall(events[0]);
  const late=provider.slice(beforeLate);
  assert.ok(late.some(p=>p.platform==='Apns' && p.message.payload?.aps?.['content-state']?.floor?.status==='lunch'),JSON.stringify(late));
  assert.ok(late.some(p=>p.platform==='Fcm' && JSON.parse(p.message.message.message.data.state).floor.status==='lunch'),JSON.stringify(late));
  console.log('PASS real legacy writer and trigger capture; actual handler sends stale Lunch after Return (reproduced blocker)');

  // Local proposed dispatch boundary. Real callback bytes are passed to the
  // adapter, while the SQL coordinator reads both rooms in one statement.
  const sent=[],ack=new Map(),pending=new Map();
  const adapter=createProtectedRoomAdapter({legacySecret,linkedSecret,coordinate:async(_,op)=>op({
    async read(){
      const current=await one(`SELECT (SELECT max(seq)::text FROM proof_events) AS revision,
        (SELECT data FROM floor_public WHERE id=$1) AS floor,
        (SELECT data FROM queue_public WHERE id=$1) AS phone`,[scope]);
      return {...current,store,day,at:new Date().toISOString(),config,destinations:[
        {id:'ios',personId:person,store,platform:'ios'},
        ...['floor','line'].map(room=>({id:'android',personId:person,store,platform:'android',room})),
      ]};
    },
    pending:id=>pending.get(id),acknowledged:id=>ack.get(id),
    reserve:x=>{pending.set(x.id,x);return true;},
    dispatch:x=>{sent.push(x);return 'acknowledged';},
    advance:(id,revision,state)=>{ack.set(id,{revision,state});pending.delete(id);},
    release:x=>pending.delete(x.id),
  })});
  assert.equal((await adapter.legacy({serviceSecret:linkedSecret,body:events[1]})).state,'unauthorized');
  for(const body of [events[1],events[0],events[1]])
    assert.equal((await adapter.legacy({serviceSecret:legacySecret,body})).state,'processed');
  assert.deepEqual(sent.map(x=>[x.channel,x.revision]),[['merged','2'],['floor','2'],['line','2']]);
  assert.equal(sent[0].state.floor.status,'up');
  assert.equal(sent[1].state.status,'up');
  assert.equal(sent[0].state.phone.state,sent[2].state.state);
  console.log('PASS actual callback payloads via dormant adapter: coherent current state, three lanes, no stale or duplicate delivery');
} finally {
  hooks.deregister();
  await db.end().catch(()=>{});
  if(started)await pgctl(['-m','immediate','-w','stop']);
  await rm(root,{recursive:true,force:true});
}
