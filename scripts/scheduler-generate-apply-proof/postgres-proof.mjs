import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {promisify} from 'node:util';
import pg from 'pg';
import {originalC113 as c113} from '../../api/_scheduler-c113.mjs';
import {createRegistration} from './registration.proof.mjs';

const month = '2026-12', day = '2026-12-31', next = '2027-01-01';
const timezone = 'America/New_York';
const shift = (personId, date) => ({personId, date, endDate: date, storeId: 'fictional',
  timezone, role: 'sales', startMinute: 540, endMinute: 1020});
function fixture() {
  const store = {id: 'fictional', timezone, people: ['manual', 'capped', 'free', 'away'].map(id => ({
    id, name:id, off: [], start: 9, end: 17, maxHours: 8
  })), teams: [], memberships: [], rules: [{effective: '2026-01-01', open: 9, close: 17,
    minimum: 2, closedDays: [0, 1, 2, 3, 4, 5, 6], holidays: {[day]: 'open', [next]: 'open'}}]};
  return {enabled: true, month, storeId: store.id, epoch: 4,
    months: {'2026-11': {rev: 1, store: structuredClone(store), overrides: {}}, [month]: {rev: 2, store, overrides: {[day]: {on: ['manual'], off: ['away'],
      shifts: [shift('manual', day)], generationLocks: ['manual', 'away'], absences: {away: {kind: 'off'}}}}},
    '2027-01': {rev: 1, store: structuredClone(store), overrides: {[next]: {on: ['capped'], off: ['manual', 'free', 'away'],
      shifts: [shift('capped', next)]}}}},
    policy: {confirmed: true, people: Object.fromEntries(store.people.map(({id}) => [id, {eligible: true, roles: ['sales']}])),
      requiredRoles: {sales: 2}, shifts: [{fullDay: true, id: 'open'}]},
    history: ['05', '12', '19', '26'].map(d => ({day: '2026-11-' + d, state: 'known', units: 0}))};
}



const run=promisify(execFile);
const bin=process.env.SCHEDULER_PG_BIN||'/usr/lib/postgresql/17/bin';
const root=await mkdtemp(process.cwd()+'/.generate-apply-pg-');
const socket=root+'/socket';
await mkdir(socket,{mode:0o700});
const pgctl=args=>run(bin+'/pg_ctl',['-D',root+'/data',...args]);
let started=false;
const clients=[];
try {
  await run(bin+'/initdb',['-D',root+'/data','-U','proof_owner','--auth-local=trust','--auth-host=reject','--no-instructions']);
  await writeFile(root+'/data/postgresql.conf',`listen_addresses=''
unix_socket_directories='${socket}'
unix_socket_permissions=0700
`);
  await pgctl(['-l',root+'/postgres.log','-w','-t','15','start']);started=true;
  async function connect(user) {
    const c=new pg.Client({host:socket,port:5432,database:'postgres',user,ssl:false});
    await c.connect();clients.push(c);return c;
  }
  const owner=await connect('proof_owner'), writer=await connect('proof_owner'), observer=await connect('proof_owner');
  const q=(...args)=>owner.query(...args);
  assert.equal((await q("SHOW listen_addresses")).rows[0].listen_addresses,'');
  const install=async p=>q(await readFile(new URL(p,import.meta.url),'utf8'));
  await install('../../test/matching-profile-fixture.sql');
  await q('CREATE TABLE public.floor_people(id text PRIMARY KEY,user_id uuid REFERENCES public.profiles(id),store text,person_id text,UNIQUE(store,user_id),UNIQUE(store,person_id));ALTER TABLE public.floor_people ENABLE ROW LEVEL SECURITY');
  await install('../../supabase/reference/scheduler-draft-structure.sql');
  await install('../scheduler-delivery-relational/publication-v2.sql');
  await install('../scheduler-source-capture/capture.sql');
  await install('../scheduler-source-capture/capture-role.sql');
  await install('./conditional-apply.sql');
  await install('./registration.proof.sql');
  await q('ALTER ROLE scheduler_runtime LOGIN');
  const runtime=await connect('scheduler_runtime'), capture=await connect('scheduler_capture');
  const source=fixture(), storeId=source.storeId, actor={id:'00000000-0000-4000-8000-000000000001'};
  const at='2026-12-18T16:00:00.000Z';
  const auth=m=>({actorId:actor.id,action:'save',storeId,month:m,readKind:null});
  await q("UPDATE public.profiles SET stores=ARRAY[$1] WHERE id=$2",[storeId,actor.id]);
  await q('INSERT INTO scheduler_policy.pilot_scope(actor_id,approved_store_ids,enabled) VALUES($1,ARRAY[$2],true)',[actor.id,storeId]);
  await q("INSERT INTO scheduler_policy.draft_grants VALUES($1,$2,'draft-save',true)",[actor.id,storeId]);
  await q('INSERT INTO scheduler_policy.publication_scope_v2 VALUES($1,true)',[storeId]);
  await q("INSERT INTO public.app_data(key,value) VALUES('lpc:store:'||$1||':proof','{}')",[storeId]);
  const readHead=async(m,c=owner)=>(await c.query('SELECT draft_rev::int AS draft_rev,published_rev::int AS published_rev,audit_revision::int AS audit_revision,last_audit_hash FROM scheduler_private.heads WHERE store_id=$1 AND month=$2',[storeId,m])).rows[0];
  const build=(m,draft,h)=>{
    const head=h?{draftRev:h.draft_rev,publishedRev:h.published_rev}:null;
    const expected={head,prevAuditHash:h?.last_audit_hash??null,auditRevision:h?.audit_revision??0};
    const result=c113.planDraftSave({storeId,month:m,draft,baseRev:h?.draft_rev??0,head,prevAuditHash:expected.prevAuditHash,actor,at});
    assert.equal(result.ok,true,JSON.stringify(result));
    return {expected,plan:result.plan,result:{head:result.plan.resultingHead}};
  };
  const asDraft=(m,entry)=>({storeId,month:m,store:{people:entry.store.people,teams:entry.store.teams,memberships:entry.store.memberships,timezone:entry.store.timezone,rules:entry.store.rules.map(rule=>({...rule,capacity:8,useCapacity:false}))},overrides:entry.overrides});
  async function save(c,m,draft,requestId){
    const v=build(m,draft,await readHead(m,c));
    const receipt={key:JSON.stringify([actor.id,storeId,m,requestId]),fingerprint:'a'.repeat(64),result:v.result};
    return c.query('SELECT scheduler_gateway.scheduler_commit($1,$2,$3,$4)',[auth(m),v.expected,v.plan,receipt]);
  }
  for(const [m,entry] of Object.entries(source.months))
    for(let n=0;n<entry.rev;n++)await save(owner,m,asDraft(m,entry),`seed-${m}-${n}`);

  const call='SELECT scheduler_gateway.generate_apply_proof($1,$2,$3) AS result';
  await q(`CREATE ROLE proof_apply_client LOGIN NOINHERIT NOBYPASSRLS;
    GRANT USAGE ON SCHEMA scheduler_gateway TO proof_apply_client;
    GRANT EXECUTE ON FUNCTION scheduler_gateway.generate_apply_proof(jsonb,uuid,text) TO proof_apply_client`);
  const caller=await connect('proof_apply_client');
  assert.equal((await caller.query('SELECT current_user AS name')).rows[0].name,'proof_apply_client');
  await assert.rejects(caller.query('SELECT * FROM scheduler_private.generate_apply_proofs'),{code:'42501'});
  const apply=(id,key)=>caller.query(call,[auth(month),id,key]).then(r=>r.rows[0].result);
  for(const c of [runtime,capture]) await assert.rejects(c.query(call,[auth(month),randomUUID(),'deny']),{code:'42501'});
  const before=structuredClone(source.months[month].overrides[day]);
  // Seed an already published C113 envelope in this disposable store.
  // This rehearsal proves preservation by Apply, not the Publish entry point.
  const published=c113.serializeVersion({kind:'published',storeId,month,rev:1,draft:asDraft(month,source.months[month]),meta:{sourceDraftRev:2,supersedes:0,reviewDigest:'a'.repeat(64),adjacent:{prev:1,next:1}}});
  assert.equal(published.ok,true,JSON.stringify(published.problems));
  const seedContext = JSON.stringify({
    version:'scheduler-publication-context/2',scope:{storeId,month},sourceEpoch:1,
    inputText:'{}',inputDigest:'44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a',
    review:{},binding:{},expected:{},plan:{},projection:{},
  });
  const context=(await q("insert into scheduler_private.publication_contexts_v2 select encode(sha256(convert_to($1,'UTF8')),'hex'),$1,$1::jsonb returning context_id",[seedContext])).rows[0].context_id;
  await q("insert into scheduler_private.versions values($1,$2,'published',1,$3)",[storeId,month,published.text]);
  const prePublish=await readHead(month);
  const publishAudit=c113.buildAuditEntry({action:'publish',storeId,month,actor,at,fromRev:2,toRev:2,
    subject:{kind:'published',rev:1,digest:JSON.parse(published.text).hash.value},prevHash:prePublish.last_audit_hash});
  assert.equal(publishAudit.ok,true,JSON.stringify(publishAudit.problems));
  await q('insert into scheduler_private.audit values($1,$2,$3,$4)',[storeId,month,prePublish.audit_revision+1,publishAudit.entry]);
  await q("update scheduler_private.heads set published_rev=1,audit_revision=audit_revision+1,last_audit_hash=$3 where store_id=$1 and month=$2",[storeId,month,publishAudit.entry.hash]);
  await q("insert into scheduler_private.publication_bindings_v2 values($1,$2,1,$3)",[storeId,month,context]);
  const publishedState=async()=> (await q(`select jsonb_build_object(
     'revision',(select published_rev from scheduler_private.heads where store_id=$1 and month=$2),
     'versions',(select jsonb_agg(to_jsonb(v) order by rev) from scheduler_private.versions v where store_id=$1 and month=$2 and kind='published'),
     'bindings',(select jsonb_agg(to_jsonb(b) order by rev) from scheduler_private.publication_bindings_v2 b where store_id=$1 and month=$2)
   ) as value`,[storeId,month])).rows[0].value;
  const originalPublication=await publishedState();
  assert.equal(originalPublication.revision,1);
  await q('insert into scheduler_private.capture_inputs_v1 values($1,$2)',
    [storeId,{version:'fictional-generation-input/1',policy:source.policy,history:source.history}]);
  await q(`CREATE ROLE proof_registrar LOGIN NOINHERIT NOBYPASSRLS;
    GRANT USAGE ON SCHEMA scheduler_gateway TO proof_registrar;
    GRANT EXECUTE ON FUNCTION scheduler_gateway.register_generate_proof(jsonb,uuid,jsonb,jsonb,jsonb) TO proof_registrar`);
  const registrar=await connect('proof_registrar');
  const registerSql='select scheduler_gateway.register_generate_proof($1,$2,$3,$4,$5)';
  for(const denied of [runtime,capture,caller]) await assert.rejects(denied.query(registerSql,[auth(month),randomUUID(),{},{},{}]),{code:'42501'});
  await assert.rejects(registrar.query('SELECT * FROM scheduler_private.generate_apply_proofs'),{code:'42501'});
  const snapshotFor=async a=>(await capture.query('select scheduler_private.capture_snapshot_v1($1,$2) as value',[a.storeId,a.month])).rows[0].value;
  let mutateRegistration;
  const registerProposal=createRegistration({
    auth:{getUser:async token=>token==='fictional-manager-session'?{data:{user:actor}}:{error:{status:401}}},
    authorize:async a=>(await runtime.query("select scheduler_gateway.draft_permission($1,$2,'draft-save') as value",
      [a.actorId,a.storeId])).rows[0].value,
    capture:snapshotFor,now:()=>at,
    register:async (...args)=>registrar.query(registerSql,mutateRegistration?await mutateRegistration(args):args),
  });
  const command={storeId,month};
  await assert.rejects(registerProposal('invalid',command),/registration:unauthenticated/);
  await assert.rejects(registerProposal('fictional-manager-session',{...command,plan:{}}),/registration:invalid/);
  await q("UPDATE scheduler_policy.draft_grants SET enabled=false WHERE permission='draft-save'");
  await assert.rejects(registerProposal('fictional-manager-session',command),/scheduler:forbidden/);
  await q("UPDATE scheduler_policy.draft_grants SET enabled=true WHERE permission='draft-save'");
  for (const [index,modify,error] of [
    [2,value=>({...value,epoch:0}),/scheduler:conflict/],
    [3,value=>({...value,auditRevision:-1}),/scheduler:invalid/],
    [4,value=>({...value,kind:'publish'}),/scheduler:invalid/],
  ]) {
    mutateRegistration=args=>args.map((value,position)=>position===index?modify(value):value);
    await assert.rejects(registerProposal('fictional-manager-session',command),error);
  }
  mutateRegistration=async args=>{
    await writer.query("update public.app_data set value=value where key='lpc:store:'||$1||':proof'",[storeId]);
    return args;
  };
  await assert.rejects(registerProposal('fictional-manager-session',command),/scheduler:conflict/);
  mutateRegistration=async args=>{
    await q("update scheduler_policy.draft_grants set enabled=false where permission='draft-save'");
    return args;
  };
  await assert.rejects(registerProposal('fictional-manager-session',command),/scheduler:forbidden/);
  await q("update scheduler_policy.draft_grants set enabled=true where permission='draft-save'");
  mutateRegistration=null;
  assert.equal((await q('select count(*) from scheduler_private.generate_apply_proofs')).rows[0].count,'0');
  console.log('PASS authenticated draft-save registration; raw capture equality, exact head and plan-kind refusals; denied roles');
  const register=()=>registerProposal('fictional-manager-session',command);
  const counts=async()=> (await q(`SELECT
    (SELECT count(*) FROM scheduler_private.versions) AS versions,
    (SELECT count(*) FROM scheduler_private.audit) AS audit,
    (SELECT count(*) FROM scheduler_private.receipts) AS receipts,
    (SELECT count(*) FROM scheduler_private.publication_bindings_v2) AS publications`)).rows[0];
  async function waitOnLock(client=caller){
    for(let i=0;i<100;i++){
      const r=await observer.query('SELECT wait_event_type FROM pg_stat_activity WHERE pid=$1',[client.processID]);
      if(r.rows[0]?.wait_event_type==='Lock')return;
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    assert.fail('Apply did not wait on the other connection');
  }
  await assert.rejects(apply(randomUUID(),'unknown'),/scheduler:forbidden/);
  for(const change of ['source','previous','next','target']){
    const proposal=await register(), beforeRace=await counts();
    await writer.query('BEGIN');
    if(change==='source') await writer.query("UPDATE public.app_data SET value=value WHERE key='lpc:store:'||$1||':proof'",[storeId]);
    else {
      const m=change==='previous'?'2026-11':change==='next'?'2027-01':month;
      await save(writer,m,asDraft(m,source.months[m]),'concurrent-'+change);
    }
    const targetRevision=change==='target'?3:2;
    const pending=assert.rejects(apply(proposal.id,'stale-'+change),/scheduler:conflict/);
    await waitOnLock();
    await writer.query('COMMIT');
    await pending;
    const afterRace=await counts();
    for(const key of ['versions','audit','receipts']) assert.equal(Number(afterRace[key]),Number(beforeRace[key])+(change==='source'?0:1));
    assert.equal(afterRace.publications,beforeRace.publications);
    assert.equal((await readHead(month)).draft_rev,targetRevision);
    assert.deepEqual(await publishedState(),originalPublication);
    assert.equal((await q("SELECT count(*) FROM scheduler_private.receipts WHERE request_key LIKE '%stale-%'")).rows[0].count,'0');
    console.log('PASS independent '+change+' writer wins; no Apply receipt or target write');
  }
  const expired=await register();
  await q("update scheduler_private.generate_apply_proofs set expires_at=clock_timestamp()-interval '1 second' where proposal_id=$1",[expired.id]);
  await assert.rejects(apply(expired.id,'expired'),/scheduler:forbidden/);
  const proposal=await register(), snapshot=await counts();
  assert.equal((await q('select count(*) from scheduler_private.generate_apply_proofs where proposal_id=$1',[expired.id])).rows[0].count,'0');
  await q(`CREATE FUNCTION public.proof_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'proof writer failure'; END $$;
    CREATE TRIGGER proof_fail BEFORE INSERT ON scheduler_private.receipts FOR EACH ROW EXECUTE FUNCTION public.proof_fail()`);
  await assert.rejects(apply(proposal.id,'commit'),/proof writer failure/);
  assert.deepEqual(await counts(),snapshot);
  assert.equal((await readHead(month)).draft_rev,3);
  await q('DROP TRIGGER proof_fail ON scheduler_private.receipts');
  console.log('PASS writer failure rolls back version, head, audit and receipt');
  await caller.query('BEGIN');
  assert.deepEqual(await apply(proposal.id,'commit'),{result:{head:{draftRev:4,publishedRev:1}},replayed:false});
  const afterApply=writer.query("UPDATE public.app_data SET value=value WHERE key='lpc:store:'||$1||':proof'",[storeId]);
  await waitOnLock(writer);
  assert.equal((await observer.query("SELECT draft_rev::int FROM scheduler_private.heads WHERE store_id=$1 AND month=$2",[storeId,month])).rows[0].draft_rev,3);
  await caller.query('COMMIT');
  await afterApply;
  console.log('PASS Apply wins store lock; later source writer waits for the draft commit');
  const saved=(await q("SELECT version_text FROM scheduler_private.versions WHERE store_id=$1 AND month=$2 AND kind='draft' AND rev=4",[storeId,month])).rows[0];
  const payload=JSON.parse(saved.version_text).payload;
  assert.deepEqual(payload,proposal.draft);
  assert.deepEqual(payload.overrides[day].shifts[0],before.shifts[0]);
  assert.deepEqual(payload.overrides[day].absences,before.absences);
  assert.equal((await counts()).publications,'1');
  assert.deepEqual(await publishedState(),originalPublication);
  await q("UPDATE public.app_data SET value=value WHERE key='lpc:store:'||$1||':proof'",[storeId]);
  await q('DELETE FROM scheduler_private.generate_apply_proofs WHERE proposal_id=$1',[proposal.id]);
  const committed=await counts();
  assert.deepEqual(await apply(proposal.id,'commit'),{result:{head:{draftRev:4,publishedRev:1}},replayed:true});
  assert.deepEqual(await counts(),committed);
  await assert.rejects(apply(randomUUID(),'commit'),/idempotency-conflict/);
  await q("UPDATE scheduler_policy.draft_grants SET enabled=false WHERE permission='draft-save'");
  await assert.rejects(apply(proposal.id,'commit'),/scheduler:forbidden/);
  await q("UPDATE scheduler_policy.draft_grants SET enabled=true WHERE permission='draft-save'");
  await q("update scheduler_private.generate_apply_replay_proof set replay_until=clock_timestamp()-interval '1 second'");
  await assert.rejects(apply(proposal.id,'commit'),/scheduler:receipt-expired/);
  await register();
  assert.equal((await q('select count(*) from scheduler_private.generate_apply_replay_proof')).rows[0].count,'0');
  await assert.rejects(apply(proposal.id,'commit'),/scheduler:receipt-expired/);
  assert.deepEqual(await counts(),committed); // Canonical receipts remain immutable.
  assert.deepEqual(await publishedState(),originalPublication);
  const proposals=async()=>Number((await q('select count(*) from scheduler_private.generate_apply_proofs')).rows[0].count);
  while(await proposals()<8) await register();
  await assert.rejects(register(),/scheduler:capacity/);
  assert.equal(await proposals(),8);
  const capAttempt=await q("select proposal_id from scheduler_private.generate_apply_proofs order by expires_at desc limit 1");
  await q(`insert into scheduler_private.generate_apply_replay_proof
    select $1,$2,$3,lpad(i::text,64,'0'),clock_timestamp()+interval '1 hour' from generate_series(1,64) i`,[storeId,month,actor.id]);
  await assert.rejects(apply(capAttempt.rows[0].proposal_id,'receipt-cap'),/scheduler:capacity/);
  assert.deepEqual(await counts(),committed);
  console.log('PASS published version and binding preserved; proposal expiry and cap, 24-hour replay and metadata cap, cleanup and revocation');

} finally {
  await Promise.allSettled(clients.map(c=>c.end()));
  if(started)await pgctl(['-m','immediate','-w','stop']);
  await rm(root,{recursive:true,force:true});
}
