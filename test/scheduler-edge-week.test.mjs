import test from 'node:test';
import assert from 'node:assert/strict';
import {enteredMonth} from '../scripts/scheduler-performance/month-model.mjs';
import {assignmentSummary} from '../scripts/scheduler-performance/assignment-view.mjs';

// The week of Mon Dec 28 runs to Sun Jan 3. A screen that has read December but not January used to call everyone
// working Dec 28 to 31 a conflict, because their week's hours looked unknown. Publish, which reads both months,
// accepted the same shifts.
const people=['a','b'].map(id=>({id,name:id.toUpperCase(),start:9,end:20,off:[],maxHours:40}));
const store={id:'s',timezone:'America/New_York',people,teams:[],memberships:[],history:[],
  rules:[{effective:'2014-01-01',open:9,close:17,minimum:1,capacity:4,useCapacity:false,closedDays:[],holidays:{}}]};
const working=(day,ids)=>({on:ids,off:people.map(p=>p.id).filter(id=>!ids.includes(id)),breaksKnown:true,
  shifts:ids.map(personId=>({personId,storeId:'s',date:day,endDate:day,timezone:'America/New_York',startMinute:540,endMinute:1020,source:{kind:'test'}}))});
// Four days on in December's part of the week and one in January's: 40 hours for each, the limit.
const plan=day=>day>='2026-12-28'&&day<='2026-12-31'||day==='2027-01-01'?working(day,['a','b']):working(day,[]);
const rows=({read=true}={})=>enteredMonth('2026-12',day=>({store,overrides:{},strictHours:true,record:day.startsWith('2027-')&&!read?null:plan(day),unread:day.startsWith('2027-')&&!read}));

test('with January read, Dec 30 is two people on and nothing in conflict',()=>{
  const row=rows().find(r=>r.day==='2026-12-30');
  assert.deepEqual(row.conflicts,{});assert.deepEqual(row.eligibleIds,['a','b']);assert.deepEqual(row.pending,[]);
  const s=assignmentSummary(people,[],row.record,{...row,store});
  assert.deepEqual(s.on,['a','b']);assert.deepEqual(s.conflicting,[]);
});

test('with January unread, Dec 30 is unknown, not a conflict, and no shortfall is claimed',()=>{
  const row=rows({read:false}).find(r=>r.day==='2026-12-30');
  assert.deepEqual(row.conflicts,{},'unread hours are no conflict');
  assert.deepEqual(row.pending,['a','b']);assert.deepEqual(row.eligibleIds,[]);
  assert.ok(!row.issues.some(i=>/more eligible people needed/.test(i)),'no shortfall stated while January is unread');
  const s=assignmentSummary(people,[],row.record,{...row,store});
  assert.deepEqual(s.conflicting,[]);assert.deepEqual(s.on,[]);assert.ok(s.unknown.includes('a')&&s.unknown.includes('b'));
  assert.equal(row.minimumCoverage,2,'their shifts on Dec 30 are known, so they still cover the day');
  assert.ok(!['Schedule conflict','Low staff'].includes(s.status),'the day reads '+s.status);
});

test('an unread month never hides a conflict the read days already show',()=>{
  const over=day=>day>='2026-12-28'&&day<='2026-12-31'?{...working(day,['a']),shifts:[{personId:'a',storeId:'s',date:day,endDate:day,timezone:'America/New_York',startMinute:420,endMinute:1260,source:{kind:'test'}}]}:working(day,[]);
  const wide={...store,rules:[{...store.rules[0],open:7,close:21}],people:people.map(p=>({...p,start:7,end:21}))};
  const row=enteredMonth('2026-12',day=>({store:wide,overrides:{},strictHours:true,record:day.startsWith('2027-')?null:over(day),unread:day.startsWith('2027-')})).find(r=>r.day==='2026-12-31');
  assert.match(row.conflicts.a?.join(' ')||'',/weekly hours exceeded \(56\/40\)/,'56 read hours are over 40 whatever January holds');
});

test('a month whose own week has a missing time is still a conflict, read or not',()=>{
  const bare=day=>day==='2026-12-15'?{on:['a'],off:['b'],breaksKnown:true,shifts:[]}:day==='2026-12-16'?working(day,['a']):working(day,[]);
  const row=enteredMonth('2026-12',day=>({store,overrides:{},strictHours:true,record:bare(day),unread:false})).find(r=>r.day==='2026-12-16');
  assert.match(row.conflicts.a?.join(' ')||'',/weekly hours unknown/);
});
