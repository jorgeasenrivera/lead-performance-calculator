import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import {createStrictGeneration} from '../scheduler-performance/strict-generation.mjs';

// The same fictional three-month fixture used to qualify strict generation.
const month = '2026-12', day = '2026-12-31', next = '2027-01-01';
const timezone = 'America/New_York';
const shift = (personId, date) => ({personId, date, endDate: date, storeId: 'fictional',
  timezone, role: 'sales', startMinute: 540, endMinute: 1020});
function fixture() {
  const store = {id: 'fictional', timezone, people: ['manual', 'capped', 'free', 'away'].map(id => ({
    id, off: [], start: 9, end: 17, maxHours: 8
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


// This model exercises transaction ordering and outcomes. PostgreSQL locking,
// role grants, and delegation to the real draft writer are separate SQL checks.
function database() {
  const source=fixture(), savedProposals=new Map(), grants=new Set(['manager']);
  const receipts=new Map(), audit=[];
  source.months[month].published={revision:1,overrides:structuredClone(source.months[month].overrides)};
  let tail=Promise.resolve();
  function transaction(work) {
    const result=tail.then(work);
    tail=result.catch(()=>{});
    return result;
  }
  function register() {
    const generator=createStrictGeneration();
    const patch=generator.prepareApply(generator.generate(source),source);
    const id=randomUUID();
    savedProposals.set(id,structuredClone({actor:'manager',patch}));
    return id;
  }
  function apply(actor,id,requestId) {
    return transaction(()=>{
      if(!grants.has(actor))throw Error('forbidden');
      const key=JSON.stringify([actor,source.storeId,month,requestId]);
      const prior=receipts.get(key);
      if(prior) {
        if(prior.id!==id)throw Error('idempotency-conflict');
        return {revision:prior.revision,replayed:true};
      }
      const saved=savedProposals.get(id);
      if(saved?.actor!==actor)throw Error('forbidden');
      const {patch}=saved;
      if(source.epoch!==patch.epoch || Object.entries(patch.revisions)
        .some(([key,revision])=>source.months[key]?.rev!==revision))throw Error('stale');
      const target=source.months[month];
      const revision=target.rev+1;
      const overrides={...target.overrides,...structuredClone(patch.changes)};
      source.months[month]={...target,rev:revision,overrides};
      audit.push({actor,month,revision});
      receipts.set(key,{id,revision});
      return {revision,replayed:false};
    });
  }
  return {source,apply,register,transaction,grants,audit,receipts};
}

test('server-held proposal preserves reviewed edits and replays before freshness',async()=>{
  const db=database(), before=structuredClone(db.source), id=db.register();
  const [first,duplicate]=await Promise.all([db.apply('manager',id,'apply-1'),db.apply('manager',id,'apply-1')]);
  assert.deepEqual(first,{revision:3,replayed:false});
  assert.deepEqual(duplicate,{revision:3,replayed:true});
  const prior=before.months[month].overrides[day], updated=db.source.months[month].overrides[day];
  assert.deepEqual(updated.shifts[0],prior.shifts[0]);
  assert.deepEqual(updated.shifts.map(s=>s.personId),['manual','free']);
  assert.deepEqual(updated.absences,prior.absences);
  assert.deepEqual(updated.off,prior.off);
  assert.deepEqual(updated.generationLocks,prior.generationLocks);
  for(const key of ['2026-11','2027-01'])assert.deepEqual(db.source.months[key],before.months[key]);
  assert.deepEqual(db.source.months[month].store,before.months[month].store);
  assert.deepEqual(db.source.months[month].published,before.months[month].published);
  assert.equal(db.audit.length,1);
  assert.equal(db.receipts.size,1);
  await db.transaction(()=>{db.source.epoch++;db.source.months['2027-01'].rev++;});
  assert.deepEqual(await db.apply('manager',id,'apply-1'),{revision:3,replayed:true});
  await assert.rejects(db.apply('manager',randomUUID(),'apply-1'),/idempotency-conflict/);
  db.grants.delete('manager');
  await assert.rejects(db.apply('manager',id,'apply-1'),/forbidden/);
});

for(const change of ['source','previous','target','next'])test('concurrent '+change+' change prevents all Apply writes',async()=>{
  const db=database(),id=db.register();
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const concurrent=db.transaction(async()=>{
    await gate;
    if(change==='source')db.source.epoch++;
    else db.source.months[{previous:'2026-11',target:month,next:'2027-01'}[change]].rev++;
    return structuredClone(db.source);
  });
  const pending=db.apply('manager',id,'apply-2');
  release();
  const afterWriter=await concurrent;
  await assert.rejects(pending,/stale/);
  assert.deepEqual(db.source,afterWriter);
  assert.equal(db.audit.length,0);
  assert.equal(db.receipts.size,0);
});

test('forged and foreign proposal IDs cannot commit',async()=>{
  const db=database(),id=db.register();
  db.grants.add('other');
  await assert.rejects(db.apply('other',id,'apply-3'),/forbidden/);
  await assert.rejects(db.apply('manager',randomUUID(),'apply-3'),/forbidden/);
  assert.equal(db.audit.length,0);
  assert.equal(db.receipts.size,0);
});
