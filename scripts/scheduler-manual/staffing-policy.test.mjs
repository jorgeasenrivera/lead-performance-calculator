import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { originalC113 as codec } from '../../api/_scheduler-c113.mjs';
import { assembleSource } from '../scheduler-source-capture/adapter.mjs';
import { reviewMonth, reviewSpan, verifyReview, REVIEW_DEFINITION } from '../scheduler-delivery-local/provider/scripts/scheduler-performance/month-review-provenance.mjs';

const month = '2027-01';
const scope = { storeId: 'alpha', month };
const span = reviewSpan(month);
const timezone = 'America/New_York';
const hash = text => createHash('sha256').update(text).digest('hex');
const basis = { breaks: 'scheduled-intervals', leave: 'dated-vacation-credit', partialWeek: 'manual-review', shortfall: 'no-exception' };
const weekly = { version: 1, maximum: 'uncapped', minimumMinutes: 2400, minimumBasis: basis, vacationMinutes: {}, recurringOffExceptions: {} };
const staffing = {
  version: 1, staffWindows: Array.from({ length: 7 }, () => [450, 1140]),
  holidayWindows: { '2027-01-01': [450, 990] },
  dailyHeadcount: [1, 1, 1, 1, 1, 1, 'exempt'], concurrentCoverage: false,
};
const workdays = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'];
function example({ working = 5, maximum = null, policy = weekly, staffed = staffing } = {}) {
  const rule = {
    effective: '2026-12-01', open: 9, close: 19, minimum: 1, capacity: 8, useCapacity: false,
    closedDays: [0, 1, 2, 3, 4, 5, 6], holidays: Object.fromEntries(workdays.map(day => [day, 'open'])),
  };
  if (staffed) {
    rule.staffingPolicy = structuredClone(staffed);
    for (const day of workdays) rule.staffingPolicy.holidayWindows[day] ??= [450, 1140];
  }
  const person = { id: 'a', name: 'Fictional Associate', start: 7, end: 19, off: [], maxHours: maximum };
  if (policy) person.weeklyPolicy = structuredClone(policy);
  const memberships = [{ storeId: scope.storeId, personId: 'a', teamIds: [], from: '2026-12-01', to: '2027-02-28' }];
  const draftStore = { timezone, people: [person], rules: [rule], teams: [], memberships };
  const baseStore = { ...draftStore, id: scope.storeId, history: [] };
  const drafts = Object.fromEntries(span.months.map(m => [m, { store: structuredClone(baseStore), overrides: {} }]));
  for (const [i, day] of workdays.entries()) {
    const shifts = i < working ? [shift(day, 450, 930)] : [];
    drafts[day.slice(0, 7)].overrides[day] = { on: shifts.length ? ['a'] : [], off: shifts.length ? [] : ['a'], shifts, breaksKnown: true };
  }
  return { definition: REVIEW_DEFINITION, scope, baseStore, teamState: { teams: [], memberships }, months: drafts,
    base: Object.fromEntries(span.days.map(day => [day, null])) };
}
const shift = (day, startMinute, endMinute) => ({ storeId: scope.storeId, personId: 'a', date: day, endDate: day, timezone, startMinute, endMinute, source: { kind: 'fictional' } });
const read = input => reviewMonth(input, { sha256: hash });
const reasons = (input, date) => read(input).completenessIssues.filter(issue => !date || issue.date === date).map(issue => issue.reason).join('\n');
const firstWeek = result => result.weeklyAudits.find(audit => audit.start === '2026-12-28');
function encode(input) {
  const { history, id, ...store } = input.months[month].store;
  const draft = { ...scope, store, month, overrides: input.months[month].overrides };
  const saved = codec.serializeDraft({ ...scope, rev: 2, draft });
  assert.equal(saved.ok, true, JSON.stringify(saved.problems));
  const loaded = codec.deserializeVersion(saved.text, { ...scope, kind: 'draft', rev: 2 });
  assert.equal(loaded.ok, true);
  assert.deepEqual(loaded.draft, draft);
}

test('revision 2 retains staffing, weekly policy and dated vacation credit', () => {
  const input = example({ working: 4, policy: { ...weekly, vacationMinutes: { '2027-01-01': 480 } } });
  Object.assign(input.months[month].overrides['2027-01-01'], { absences: { a: { kind: 'vacation', source: { kind: 'fictional' } } } });
  encode(input);
  assert.deepEqual(firstWeek(read(input)).weeklyTarget, { minimumMinutes: 2400, scheduledMinutes: 1920, vacationMinutes: 480, complete: true });
  assert.doesNotMatch(reasons(input, '2026-12-28'), /fall below|credit is unresolved/);
  const missing = example({ working: 4 });
  missing.months[month].overrides['2027-01-01'].absences = input.months[month].overrides['2027-01-01'].absences;
  assert.match(reasons(missing), /Dated vacation credit is unresolved/);
  assert.match(read(input).rows.find(r => r.day === '2027-01-01').issues.join(' '), /distinct people/);
});

test('known weekly caps and minimums are independent across December and January', () => {
  assert.equal(firstWeek(read(example({ working: 6 }))).knownMinutes, 2880);
  assert.doesNotMatch(reasons(example({ working: 6 })), /known cap/);
  assert.match(reasons(example({ working: 6, maximum: 40, policy: { ...weekly, maximum: 'capped' } })), /known cap/);
  assert.match(reasons(example({ working: 4 })), /fall below/);
  assert.doesNotMatch(reasons(example(), '2026-12-28'), /fall below/);
  assert.match(reasons(example({ policy: { ...weekly, minimumBasis: null } })), /needs confirmed/);
  const unknown = example();
  delete unknown.months['2026-12'];
  assert.match(reasons(unknown), /captured draft for the complete week/);
  assert.match(reasons(unknown), /Assignment data missing/);
});

test('holiday window, known closure, unique split shifts and Saturday exemption', () => {
  const input = example();
  const day = '2027-01-01';
  const result = read(input);
  assert.equal(result.rows.find(r => r.day === day).rule.open, 9);
  assert.deepEqual(result.rows.find(r => r.day === day).conflicts, {});
  const saturday = result.rows.find(r => r.day === '2027-01-02');
  assert.doesNotMatch(saturday.issues.join(' '), /distinct people/);
  for (const store of [input.baseStore, ...Object.values(input.months).map(draft => draft.store)]) store.rules[0].staffingPolicy.dailyHeadcount[5] = 2;
  input.months[month].overrides[day].shifts = [shift(day, 450, 690), shift(day, 750, 990)];
  assert.match(read(input).rows.find(r => r.day === day).issues.join(' '), /1 more distinct/);
  input.months[month].overrides[day].shifts[1].endMinute = 991;
  assert.match(reasons(input), /authorized staff scheduling window/);
  for (const store of [input.baseStore, ...Object.values(input.months).map(draft => draft.store)]) store.rules[0].holidays[day] = 'closed';
  assert.match(read(input).rows.find(r => r.day === day).issues.join(' '), /closed date/);
});

test('matching digest retains server blockers, spoofed scope and altered policy are refused', () => {
  const input = example({ policy: { ...weekly, minimumBasis: null } });
  const reviewed = read(input);
  const claim = { definition: reviewed.definition, digest: reviewed.digest };
  assert.ok(verifyReview(input, claim, { sha256: hash }).openIssues > 0);
  input.months[month].store.people[0].weeklyPolicy.minimumMinutes = 60;
  assert.match(reasons(input), /differs from the captured policy/);
  assert.equal(verifyReview(input, claim, { sha256: hash }).ok, false);
  input.months[month].overrides['2027-01-01'].shifts[0].storeId = 'foreign';
  assert.throws(() => read(input));
  assert.throws(() => assembleSource({ version: 'scheduler-source-snapshot/1', scope, epoch: 1 }), /SOURCE_INPUTS_MISSING/);
});

test('a captured date exception authorizes timed work on a recurring day off only', () => {
  const input = example();
  const day = '2027-01-01';
  const conflict = () => read(input).rows.find(row => row.day === day).conflicts.a ?? [];
  for (const store of [input.baseStore, ...Object.values(input.months).map(draft => draft.store)]) store.people[0].off = [5];
  assert.ok(conflict().includes('day off'));
  for (const store of [input.baseStore, ...Object.values(input.months).map(draft => draft.store)])
    store.people[0].weeklyPolicy.recurringOffExceptions[day] = 'Fictional manager-approved all-hands';
  assert.deepEqual(conflict(), []);
  const assignment = input.months[month].overrides[day];
  assignment.off = ['a'];
  assignment.absences = { a: { kind: 'vacation', source: { kind: 'fictional' } } };
  assert.ok(conflict().includes('also marked off'));
});

test('nine distinct people meet the weekday policy and Saturday is explicitly exempt', () => {
  const input = example();
  const weekdays = [9, 9, 9, 9, 9, 9, 'exempt'];
  for (const store of [input.baseStore, ...Object.values(input.months).map(draft => draft.store)]) {
    store.rules[0].staffingPolicy.dailyHeadcount = weekdays;
    for (let n = 2; n <= 9; n++) {
      store.people.push({ id: 'p' + n, name: 'Fixture ' + n, start: 7, end: 19, off: [], maxHours: 40 });
    }
  }
  const day = '2027-01-01';
  for (const date of workdays) {
    const record = input.months[date.slice(0, 7)].overrides[date];
    if (date !== day) for (let n = 2; n <= 9; n++) record.off.push('p' + n);
  }
  const entry = input.months[month].overrides[day];
  for (let n = 2; n <= 9; n++) {
    entry.on.push('p' + n);
    entry.shifts.push({ ...shift(day, 450, 930), personId: 'p' + n });
  }
  // A ninth interval for eight people does not satisfy a nine-person minimum.
  entry.on.pop();
  entry.shifts.pop();
  entry.off.push('p9');
  entry.shifts[0].endMinute = 690;
  entry.shifts.push(shift(day, 750, 990));
  const row = () => read(input).rows.find(row => row.day === day);
  assert.deepEqual(row().dailyHeadcount, { required: 9, scheduled: 8, complete: true });
  assert.match(row().issues.join(' '), /1 more distinct/);
  entry.off.pop();
  entry.on.push('p9');
  entry.shifts.push({ ...shift(day, 450, 930), personId: 'p9' });
  assert.equal(row().dailyHeadcount.scheduled, 9);
  assert.doesNotMatch(row().issues.join(' '), /more distinct/);
  assert.equal(read(input).rows.find(row => row.day === '2027-01-02').dailyHeadcount.required, 'exempt');
});

test('dated vacation override replaces configured credit and stays outside scheduled work', () => {
  const day = '2027-01-01';
  const input = example({working:4,policy:{...weekly,vacationDefaultMinutes:480}});
  input.months[month].overrides[day].absences={a:{kind:'vacation',source:{kind:'fictional'}}};
  assert.equal(firstWeek(read(input)).weeklyTarget.vacationMinutes,480);
  for(const store of [input.baseStore,...Object.values(input.months).map(draft=>draft.store)]) store.people[0].weeklyPolicy.vacationMinutes[day]=420;
  assert.equal(firstWeek(read(input)).weeklyTarget.vacationMinutes,420);
  assert.equal(firstWeek(read(input)).knownMinutes,1920);
});

test('a captured January exclusion preserves December work and rejects unsupported or conflicting exclusions', () => {
  const input=example({working:4});
  for(const store of [input.baseStore,input.months[month].store])store.people[0].scheduleExclusions={[month]:'Fictional monthly roster review'};
  assert.equal(firstWeek(read(input)).knownMinutes,1920);
  assert.doesNotMatch(reasons(input),/differs from the captured policy|Excluded person has timed work/);
  input.months[month].overrides['2027-01-01']={on:['a'],off:[],shifts:[shift('2027-01-01',450,930)]};
  assert.match(reasons(input),/Excluded person has timed work/);
  delete input.baseStore.people[0].scheduleExclusions;
  assert.match(reasons(input),/Scheduler exclusion differs/);
});

test('shortfall approvals match only configured, independently recomputed day and person-week shortages', () => {
  const input=example({working:4,policy:{...weekly,minimumBasis:{...basis,shortfall:'manager-review'}},
    staffed:{...staffing,headcountShortfall:'manager-review'}});
  const before=read(input);
  const day=before.shortfalls.find(item=>item.kind==='daily'&&item.day==='2027-01-01');
  const week=before.shortfalls.find(item=>item.kind==='weekly'&&item.day==='2026-12-28');
  assert.deepEqual(day,{kind:'daily',day:'2027-01-01',personId:null,actual:0,target:1});
  assert.deepEqual(week,{kind:'weekly',day:'2026-12-28',personId:'a',actual:1920,target:2400});
  input.staffingApproval={actorId:'manager',draftRev:2,sourceEpoch:3,items:[day,week].map(item=>({...item,reason:'Fictional review'}))};
  assert.equal(read(input).openIssues,before.openIssues-2);
  input.staffingApproval.items[1].personId='other';
  assert.throws(()=>read(input),/does not match/);
  input.staffingApproval.items[1].personId='a';
  for(const store of [input.baseStore,...Object.values(input.months).map(draft=>draft.store)])store.rules[0].staffingPolicy.headcountShortfall='no-exception';
  assert.throws(()=>read(input),/does not match/);
});

test('a 465-row fictional January revision 1 hydrates into revision 2 with every interval and absence intact', async () => {
  const {createPlanner} = await import('../scheduler-performance/month-model.mjs');
  const {schedulerDraftCodec} = await import('../../src/scheduler-draft-codec.mjs');
  const {weeklyPersonFromSettings} = await import('../scheduler-performance/staffing-settings.mjs');
  const people = Array.from({length:20},(_,i)=>({id:'p'+i,name:'Fixture '+i,start:9,end:19,off:[],maxHours:null}));
  const rules=[{effective:'2027-01-01',open:9,close:19,minimum:1,capacity:8,useCapacity:false,closedDays:[],holidays:{}}];
  const store={timezone,people,rules,teams:[],memberships:[]},overrides={};
  for(let n=1;n<=31;n++){
    const day=`2027-01-${String(n).padStart(2,'0')}`,on=[],off=[],shifts=[],absences={},unknownNotes={};
    for(let i=0;i<15;i++){
      const personId='p'+i,source={kind:'Fictional imported CSV',line:(n-1)*15+i+2};
      if((n+i)%7===0)unknownNotes[personId]={source};
      else if((n+i)%5===0){off.push(personId);absences[personId]={kind:i%2?'vacation':'off',source};}
      else{on.push(personId);shifts.push({...shift(day,i<2?450:540,i<2?990:1140),personId,source});}
    }
    overrides[day]={on,off,shifts,absences,unknownNotes};
  }
  const wire1=codec.serializeDraft({...scope,rev:1,draft:{...scope,store,overrides}});
  assert.equal(wire1.ok,true);
  const saved=codec.deserializeVersion(wire1.text,{...scope,kind:'draft',rev:1}).draft;
  const editor=createPlanner([{...store,id:scope.storeId,history:[]}],{strictHours:true});
  assert.equal(editor.hydrateMonth(0,saved,schedulerDraftCodec.verify,scope).ok,true);
  const f=new FormData();
  for(const [key,value] of Object.entries({'weekly-enabled':'on',maximum:'uncapped',minimum:'40','vacation-default':'480',
    breaks:'scheduled-intervals',leave:'dated-vacation-credit',partialWeek:'manual-review',shortfall:'manager-review'})) f.set(key,value);
  const model=editor.get(0,month);
  model.store.people[0]=weeklyPersonFromSettings(f,model.store.people[0],'2027-01-01');
  editor.settingsChanged(0,month);
  const wire2=codec.serializeDraft({...scope,rev:2,draft:editor.exportMonth(0,month).projection});
  assert.equal(wire2.ok,true,JSON.stringify(wire2.problems));
  const reopened=codec.deserializeVersion(wire2.text,{...scope,kind:'draft',rev:2}).draft;
  assert.deepEqual(reopened.overrides,overrides);
  assert.equal(Object.values(reopened.overrides).reduce((total,record)=>total+record.on.length+record.off.length+Object.keys(record.unknownNotes).length,0),465);
  assert.equal(reopened.store.people.length,20);
  assert.equal(reopened.store.people[0].weeklyPolicy.vacationDefaultMinutes,480);
});
