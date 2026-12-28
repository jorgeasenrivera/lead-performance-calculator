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
const { androidAssistPayload, terminalPayload } = await import('./guarded-native-payloads.mjs');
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
        PERFORM pg_advisory_xact_lock(hashtextextended(NEW.id,0));
        INSERT INTO proof_events(body) VALUES(jsonb_build_object('type',TG_OP,'schema',TG_TABLE_SCHEMA,
          'table',TG_TABLE_NAME,'record',to_jsonb(NEW),'old_record',CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD) END));
        RETURN NEW;
      END $$;
  `);
  const baseline=await readFile(new URL('../../supabase/reference/2026-09-12-baseline.sql',import.meta.url),'utf8');
  const definitions=[...baseline.matchAll(/create trigger (?:queue|floor)_changed[\s\S]*?5000'\);/g)].map(m=>m[0]);
  assert.equal(definitions.length,2);
  for(const sql of definitions)await args(sql);
  const manager='synthetic-manager';
  const floor={assistTargets:[manager],line:[{id:person,label:'Fictional A',status:'waiting'}],history:[]};
  const phone={...floor,stations:{'1':{id:person,at:new Date().toISOString()}}};
  const config={stores:[{id:store,rooms:{floor:true,line:true}}]};
  for(const [table,row] of [['floor_public',floor],['queue_public',phone]])await args(`INSERT INTO ${table} VALUES($1,$2,date_trunc('milliseconds',now()))`,[scope,row]);
  await args('TRUNCATE proof_events RESTART IDENTITY');
  const destinations=[{id:'apple',store,person_id:person,platform:'ios',activity_token:'fictional-ios',apns_token:'fictional-ios-alert'},
    {id:'droid',store,person_id:person,platform:'android',fcm_token:'fictional-android'},
    {id:'manager-ios',store,person_id:manager,platform:'ios',apns_token:'fictional-manager-alert'},
    {id:'manager-fcm',store,person_id:manager,platform:'android',fcm_token:'fictional-manager-fcm'}];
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
    if(table==='device_tokens')return json(eq('store')===store?destinations.filter(d=>url.searchParams.get('person_id')?.slice(4,-1).split(',').includes(d.person_id)):[]);
    assert.ok(['floor_public','queue_public'].includes(table),table);
    if(init.method==='PATCH'){
      const next=JSON.parse(init.body);
      const r=await args(`UPDATE ${table} SET data=$1,updated_at=$2 WHERE id=$3 AND updated_at=$4 RETURNING id`,[next.data,next.updated_at,eq('id'),eq('updated_at')]);
      return json(r.rows);
    }
    return json((await args(`SELECT data,updated_at::text AS updated_at FROM ${table} WHERE id=$1`,[eq('id')])).rows);
  };
  const {default:write}=await import('../../api/queue-action.mjs');
  const {default:legacy,createQueueChangedHandler}=await import('../../api/queue-changed.mjs');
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

  // Only this fixture is in the ordering domain. Both the actual legacy
  // writer and the proposed dual-room transaction fire the same SQL trigger.
  const atomicSource=await readFile(new URL('./atomic-pause.proof.sql',import.meta.url),'utf8');
  await args(atomicSource.slice(atomicSource.indexOf('create table proof_receipt'))
    .replaceAll('proof_floor','floor_public').replaceAll('proof_phone','queue_public'));
  await args(await readFile(new URL('./projection-ledger.proposal.sql',import.meta.url),'utf8'));
  const coordinator=new pg.Client({host:root+'/socket',port:5432,user:'pgproof',database:'postgres',ssl:false});
  await coordinator.connect();
  const cq=(...v)=>coordinator.query(...v);
  const cr=async(...v)=>(await cq(...v)).rows[0];
  const sent=[];
  const alerts=[];
  const terminals=[];
  let dispatchOutcome;
  let alertOutcome;
  const {assistPlan}=await import('../../api/_queue-notify.mjs');
  await args('CREATE TABLE proof_assist_delivery(action text, recipient text, disposition text NOT NULL, PRIMARY KEY(action,recipient))');
  async function currentAssistAlerts({kind,before,after}){
    if(kind!=='floor')return;
    await cq('SELECT pg_advisory_lock(hashtextextended($1,0))',[scope]);
    try {
      const event=await cr(`SELECT seq FROM proof_events WHERE body->>'table'='floor_public' AND body->'record'=$1 AND body->'old_record'=$2`,[after,before]);
      if(!event)return;
      const {floor:data,phone}=await cr(`SELECT
        (SELECT data FROM floor_public WHERE id=$1) AS floor,
        (SELECT data FROM queue_public WHERE id=$1) AS phone`,[scope]);
      const phase=a=>[a?.id,a?.claimedBy,a?.claimedAt,a?.doneAt,a?.escalatedAt];
      for(const ask of after.data.assists||[]){
        const current=(data.assists||[]).find(x=>x.id===ask.id);
        if(!current||JSON.stringify(phase(current))!==JSON.stringify(phase(ask)))continue;
        const previous=(before.data.assists||[]).filter(x=>x.id===ask.id);
        const targets=(after.data.assistTargets||[]).filter(id=>(data.assistTargets||[]).includes(id));
        for(const item of assistPlan({assists:previous},{assists:[ask],assistTargets:targets})){
          const prior=previous[0];
          const phaseKey=!prior?'request':ask.claimedBy?'accept':'escalate';
          const key=JSON.stringify([scope,ask.id,phaseKey]);
          const roomId=`android:android:${item.id}:floor`;
          if(await cr('SELECT 1 FROM linked_room_projection_delivery WHERE store=$1 AND business_day=$2 AND destination=$3 AND reserved IS NOT NULL',[store,day,roomId])){
            throw new Error('fixture unresolved Android Floor handoff');
          }
          if(await cr("SELECT 1 FROM proof_assist_delivery WHERE recipient=$1 AND disposition IN ('reserved','uncertain')",[item.id])){
            throw new Error('fixture unresolved Android assist handoff');
          }
          const result=await cq("INSERT INTO proof_assist_delivery VALUES($1,$2,'reserved') ON CONFLICT DO NOTHING",[key,item.id]);
          if(result.rowCount){
            const device=destinations.find(d=>d.person_id===item.id&&d.platform==='android');
            const message=androidAssistPayload({snapshot:{store,day,config,floor:data,phone,at:new Date().toISOString()},
              target:{personId:item.id,token:device.fcm_token},item});
            assert.equal((await one('SELECT disposition FROM proof_assist_delivery WHERE action=$1 AND recipient=$2',[key,item.id])).disposition,'reserved');
            const outcome=alertOutcome||'acknowledged';
            alertOutcome=null;
            alerts.push({...item,message,outcome});
            if(outcome==='not-sent'){
              await cq('DELETE FROM proof_assist_delivery WHERE action=$1 AND recipient=$2',[key,item.id]);
              throw new Error('fixture definite alert refusal');
            }
            await cq('UPDATE proof_assist_delivery SET disposition=$3 WHERE action=$1 AND recipient=$2',[key,item.id,outcome]);
            if(outcome==='uncertain')throw new Error('fixture uncertain alert handoff');
          }
        }
      }
    }finally{await cq('SELECT pg_advisory_unlock(hashtextextended($1,0))',[scope]);}
  }
  const adapter=createProtectedRoomAdapter({legacySecret,linkedSecret,coordinate:async(_,op)=>{
    await cq('SELECT pg_advisory_lock(hashtextextended($1,0))',[scope]);
    try{return await op({
      async read(){
        const current=await cr(`SELECT (SELECT max(seq)::text FROM proof_events) AS revision,
          (SELECT data FROM floor_public WHERE id=$1) AS floor,
          (SELECT data FROM queue_public WHERE id=$1) AS phone`,[scope]);
        return {...current,store,day,at:new Date().toISOString(),config,destinations:[
          {id:'ios',personId:person,store,platform:'ios'},
          ...['floor','line'].map(room=>({id:'android',personId:person,store,platform:'android',token:'fictional-android',room})),
        ]};
      },
      async pending(id){
        const outstanding=await cr('SELECT reserved FROM linked_room_projection_delivery WHERE store=$1 AND business_day=$2 AND destination=$3',[store,day,id]);
        if(outstanding?.reserved)return outstanding.reserved;
        if(id===`android:android:${person}:floor`){
          return cr("SELECT 1 FROM proof_assist_delivery WHERE recipient=$1 AND disposition IN ('reserved','uncertain')",[person]);
        }
      },
      acknowledged:async id=>await cr('SELECT acknowledged::text AS revision,acknowledged_state AS state FROM linked_room_projection_delivery WHERE store=$1 AND business_day=$2 AND destination=$3',[store,day,id]),
      async reserve(x){
        const r=await cq(`INSERT INTO linked_room_projection_delivery(store,business_day,destination,reserved,reserved_state)
          VALUES($1,$2,$3,$4,$5) ON CONFLICT(store,business_day,destination) DO UPDATE
          SET reserved=excluded.reserved,reserved_state=excluded.reserved_state
          WHERE linked_room_projection_delivery.reserved IS NULL AND linked_room_projection_delivery.acknowledged<excluded.reserved`,
          [store,day,x.id,x.revision,x.state]);
        return r.rowCount===1;
      },
      async dispatch(x){
        assert.equal((await one('SELECT reserved::text FROM linked_room_projection_delivery WHERE store=$1 AND business_day=$2 AND destination=$3',[store,day,x.id])).reserved,x.revision);
        sent.push(x);
        if(x.kind==='end')terminals.push({channel:x.channel,message:terminalPayload(x,store)});
        const outcome=dispatchOutcome;
        dispatchOutcome=null;
        return outcome||'acknowledged';
      },
      async advance(id,revision,state){
        const r=await cq(`UPDATE linked_room_projection_delivery SET acknowledged=$4,acknowledged_state=$5,reserved=NULL,reserved_state=NULL
          WHERE store=$1 AND business_day=$2 AND destination=$3 AND reserved=$4`,[store,day,id,revision,state]);
        assert.equal(r.rowCount,1);
      },
      async release(x){await cq('UPDATE linked_room_projection_delivery SET reserved=NULL,reserved_state=NULL WHERE store=$1 AND business_day=$2 AND destination=$3 AND reserved=$4',[store,day,x.id,x.revision]);},
    });}finally{await cq('SELECT pg_advisory_unlock(hashtextextended($1,0))',[scope]);}
  }});
  try{
    const handler=createQueueChangedHandler({protectedRoom:{
      includes:({store:s,day:d})=>s===store&&d===day,
      project:adapter.legacy,
      legacyAlertsOnly:currentAssistAlerts,
    }});
    async function callback(body,secret=legacySecret){
      const r=res();await handler({method:'POST',headers:{'x-lpc-secret':secret},body},r);return r;
    }
    assert.equal((await callback(events[1],linkedSecret)).code,401);
    const legacySent=provider.length;
    for(const body of [events[1],events[0],events[1]])assert.equal((await callback(body)).code,200);
    assert.equal(provider.length,legacySent,'protected callback cannot fall through to native send');
    assert.deepEqual(sent.map(x=>[x.channel,x.revision]),[['merged','2'],['floor','2'],['line','2']]);
    assert.equal(sent[0].state.floor.status,'up');
    assert.equal(sent[1].state.status,'up');
    assert.equal(sent[0].state.phone.state,sent[2].state.state);

    async function presence(op,action,prior=null){
      const f=await one("SELECT updated_at::text AS stamp FROM floor_public WHERE id=$1",[scope]);
      const p=await one("SELECT updated_at::text AS stamp FROM queue_public WHERE id=$1",[scope]);
      return one('SELECT proof_presence($1,$2,$3,$4,$5,$6,$7,$8) AS result',[scope,person,'floor',op,action,prior,f.stamp,p.stamp]);
    }
    await args("CREATE FUNCTION proof_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture second write failure'; END $$; CREATE TRIGGER proof_fail BEFORE UPDATE ON queue_public FOR EACH ROW EXECUTE FUNCTION proof_fail()");
    await assert.rejects(presence('no-write','lunch'),/fixture second write failure/);
    assert.equal(await n(),2);
    assert.equal((await one("SELECT count(*) FROM proof_receipt")).count,'0');
    assert.equal((await one("SELECT data FROM floor_public WHERE id=$1",[scope])).data.line[0].status,'waiting');
    await args('DROP TRIGGER proof_fail ON queue_public');
    assert.equal((await presence('linked-lunch','lunch')).result,'committed');
    const linkedLunch=(await one('SELECT seq::text,body FROM proof_events ORDER BY seq DESC LIMIT 1'));
    assert.equal((await presence('linked-return','return','linked-lunch')).result,'committed');
    const linkedReturn=(await one('SELECT seq::text,body FROM proof_events ORDER BY seq DESC LIMIT 1'));
    const linked=revision=>adapter.linked({serviceSecret:linkedSecret,event:{type:'linked-room-committed',store,day,revision}});
    assert.equal((await linked(linkedReturn.seq)).state,'processed');
    const returnedCount=sent.length;
    const linkedSends=sent.slice(3);
    assert.ok(linkedSends.length>0);
    assert.equal(new Set(linkedSends.map(x=>x.channel)).size,linkedSends.length);
    assert.ok(linkedSends.every(x=>x.revision===linkedReturn.seq));
    assert.equal(linkedSends.find(x=>x.channel==='merged').state.floor.status,'up');
    assert.equal((await linked(linkedLunch.seq)).state,'stale');
    assert.equal((await callback(linkedLunch.body)).code,200);
    assert.equal((await linked(linkedReturn.seq)).state,'processed');
    assert.equal(provider.length,legacySent);
    assert.equal(sent.length,returnedCount,'delayed and repeated callbacks emit no duplicate on any lane');
    console.log('PASS guarded handler, both producers, durable reservations and no duplicate/stale sends; failed second room write rolls back state and callback events');
    const lastEvent=async()=>(await one('SELECT body FROM proof_events ORDER BY seq DESC LIMIT 1')).body;
    async function action(name){
      await args('SELECT pg_sleep(.005)');
      assert.equal((await press(name)).code,200);
      return lastEvent();
    }
    const canceledFly=await action('fly');
    const cancellation=await action('cancel');
    await callback(canceledFly);
    await callback(cancellation);
    assert.equal(alerts.length,0);
    const liveFly=await action('fly');
    await action('lunch');
    const freshReturn=await action('back');
    await callback(freshReturn);
    const stateAfterReturn=sent.length;
    await callback(liveFly);
    await callback(liveFly);
    assert.equal(alerts.length,1);
    assert.equal(alerts[0].id,manager);
    assert.match(alerts[0].title,/FlyBy/);
    assert.equal(sent.length,stateAfterReturn);
    const providerBeforeFly=provider.length;
    await legacyCall(liveFly);
    const nativeFly=provider.slice(providerBeforeFly);
    assert.ok(nativeFly.some(x=>x.platform==='Apns'&&x.message.pushType==='alert'));
    assert.ok(nativeFly.some(x=>x.platform==='Fcm'&&x.message.message.message.data.state));
    const to=await action('to');
    await callback(to);
    assert.match(alerts[1].title,/T\.O\./);
    // Same row transition as Manager.claimAsk, through a fixture CAS.
    const managerRow=await one('SELECT data,updated_at FROM floor_public WHERE id=$1',[scope]);
    const accepted=managerRow.data.assists.find(x=>x.id===to.record.data.assists[0].id);
    assert.ok(accepted&&!accepted.doneAt&&!accepted.claimedBy);
    accepted.claimedBy='Synthetic manager';
    accepted.claimedAt=new Date().toISOString();
    const stamp=new Date(managerRow.updated_at.getTime()+1);
    assert.equal((await args('UPDATE floor_public SET data=$1,updated_at=$2 WHERE id=$3 AND updated_at=$4',
      [managerRow.data,stamp,scope,managerRow.updated_at])).rowCount,1);
    const claim=await lastEvent();
    await action('lunch');
    await callback(await action('back'));
    await callback(claim);
    await callback(claim);
    await callback(to);
    assert.equal(alerts.length,3);
    assert.equal(alerts[2].id,person);
    assert.match(alerts[2].title,/Synthetic manager is on the way/);
    console.log('PASS current-assist fixture port: cancelled FlyBy silent, current FlyBy and T.O. each once, manager acceptance once even after newer Return');
    const pass=(await press('lot-pass')).body.pass;
    assert.equal(typeof pass,'string');
    async function depart(){
      const r=res();
      await write({method:'POST',headers:{},body:{action:'lot-exit',pass}},r);
      assert.equal(r.code,200);
      return r.body;
    }
    await args('SELECT pg_sleep(.005)');
    assert.deepEqual(await depart(),{ok:true,changed:true,floor:true,phone:false});
    const departed=await lastEvent();
    assert.equal(departed.record.data.line[0].status,'away');
    const afterDeparture=await n();
    assert.deepEqual(await depart(),{ok:true,changed:false,floor:false,phone:false});
    assert.equal(await n(),afterDeparture);
    await callback(await action('back'));
    const beforeDelayedDeparture=sent.length;
    await callback(departed);
    await callback(departed);
    assert.equal(sent.length,beforeDelayedDeparture);
    assert.equal(alerts.length,3);
    console.log('PASS actual lot-pass/lot-exit: Floor away, seated Phone retained, duplicate no write, delayed callback after Return no state or assist send');
    const acceptedPayload=alerts[2].message.message;
    assert.equal(acceptedPayload.data.nudge,'1');
    assert.equal(acceptedPayload.data.kind,'up');
    assert.equal(acceptedPayload.android.notification.channel_id,'queue_up');
    const acceptedState=JSON.parse(acceptedPayload.data.state);
    assert.equal(acceptedState.floor.status,'up');
    assert.equal(acceptedState.phone.desk,'1');
    assert.equal(acceptedState.ask,'to');
    assert.equal(acceptedState.askBy,'Synthetic');
    const checkout=await action('leave');
    assert.equal(checkout.record.data.checkouts[0].partial,true);
    const providerBeforeCheckout=provider.length;
    await legacyCall(checkout);
    const nativeCheckout=provider.slice(providerBeforeCheckout);
    assert.ok(nativeCheckout.some(x=>x.platform==='Apns'&&x.message.payload.aps.event==='update'&&x.message.payload.aps['content-state'].phone),JSON.stringify(nativeCheckout));
    assert.ok(nativeCheckout.some(x=>x.platform==='Fcm'&&x.message.message.message.data.kind==='end'&&x.message.message.message.data.tag===store+':floor:'+person),JSON.stringify(nativeCheckout));
    const sentBeforeCheckout=sent.length;
    await callback(checkout);
    const guardedCheckout=sent.slice(sentBeforeCheckout);
    assert.ok(guardedCheckout.some(x=>x.channel==='merged'&&x.state.phone&&!x.state.floor));
    assert.equal(guardedCheckout.find(x=>x.channel==='floor').kind,'end');
    assert.deepEqual(terminals.map(x=>x.channel),['floor']);
    assert.equal(terminals[0].message.message.data.tag,store+':floor:'+person);
    assert.ok(!guardedCheckout.some(x=>x.channel==='line'),'checkout must not clear Android Phone');
    const checkoutCount=sent.length;
    await callback(freshReturn);
    await callback(checkout);
    assert.equal(sent.length,checkoutCount);
    // Phone has no equivalent checkout API. Use the same row removal a
    // browser CAS produces, while retaining the real trigger and callback.
    await args(`UPDATE queue_public SET data=jsonb_set(jsonb_set(data,'{line}','[]'),'{stations}','{}'),
      updated_at=clock_timestamp() WHERE id=$1`,[scope]);
    const lastLane=await lastEvent();
    dispatchOutcome='not-sent';
    assert.equal((await callback(lastLane)).code,503);
    assert.equal((await one('SELECT count(*) FROM linked_room_projection_delivery WHERE reserved IS NOT NULL')).count,'0');
    assert.equal((await callback(lastLane)).code,200);
    assert.deepEqual(terminals.map(x=>x.channel),['floor','merged','merged','line']);
    assert.equal(terminals.at(-2).message.aps.event,'end');
    assert.equal(terminals.at(-1).message.message.data.tag,store+':line:'+person);
    const bothGone=sent.length;
    await callback(lastLane);
    assert.equal(sent.length,bothGone);
    await args('UPDATE floor_public SET data=$1,updated_at=clock_timestamp() WHERE id=$2',[floor,scope]);
    const rejoin=await lastEvent();
    dispatchOutcome='uncertain';
    assert.equal((await callback(rejoin)).code,503);
    const afterUncertain=sent.filter(x=>x.channel==='merged').length;
    await callback(rejoin);
    assert.equal(sent.filter(x=>x.channel==='merged').length,afterUncertain);
    assert.equal((await one('SELECT count(*) FROM linked_room_projection_delivery WHERE reserved IS NOT NULL')).count,'1');
    console.log('PASS fenced Android lane ends and iOS both-absent end; known refusal retries and uncertain handoff stays reserved');
    const refusedAlert=await action('fly');
    alertOutcome='not-sent';
    assert.equal((await callback(refusedAlert)).code,503);
    await callback(refusedAlert);
    await callback(refusedAlert);
    assert.deepEqual(alerts.slice(3).map(a=>a.outcome),['not-sent','acknowledged']);
    const uncertainAlert=await action('to');
    alertOutcome='uncertain';
    assert.equal((await callback(uncertainAlert)).code,503);
    await callback(uncertainAlert);
    assert.deepEqual(alerts.slice(5).map(a=>a.outcome),['uncertain']);
    assert.equal((await one("SELECT count(*) FROM proof_assist_delivery WHERE disposition='uncertain'")).count,'1');
    console.log('PASS assist obligations retry only definite no-send and retain uncertain reservation across duplicate callback');
  }finally{await coordinator.end();}
} finally {
  hooks.deregister();
  await db.end().catch(()=>{});
  if(started)await pgctl(['-m','immediate','-w','stop']);
  await rm(root,{recursive:true,force:true});
}
