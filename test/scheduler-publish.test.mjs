import test from 'node:test';
import assert from 'node:assert/strict';
import {createSchedulerPublisher,missingHoursMessage,shortDaysMessage,publishView} from '../src/scheduler-publish.mjs';

const auth=(epoch=3)=>({getSnapshot:()=>({principalEpoch:epoch,disposed:false,sessionReady:true}),getAccessToken:async()=>'token-abc'});
const reply=(status,body)=>({status,json:async()=>body});
const ids=()=>{let n=0;return()=>'req'+(++n);};
const context='a'.repeat(64);
const people=[{id:'m',name:'Maya'},{id:'t',name:'Theo'},{id:'p',name:'Priya'}];

const fetchWith=steps=>{
  const calls=[];
  const impl=async(url,init)=>{calls.push({url,body:JSON.parse(init.body),auth:init.headers.Authorization});const next=steps.shift();if(next instanceof Error)throw next;return next;};
  return {calls,impl};
};

test('publish reviews the saved revision, then publishes that review, and reports success only on the server head',async()=>{
  const {calls,impl}=fetchWith([reply(200,{version:'scheduler-manual-review/1',contextId:context,draftRevision:2,days:[]}),reply(200,{result:{head:{draftRev:3,publishedRev:1}},replayed:false})]);
  const result=await createSchedulerPublisher({auth:auth(),fetchImpl:impl,requestId:ids()}).publish({storeId:'north',month:'2026-12',expectedRev:2,expectedEpoch:3});
  assert.deepEqual(result,{ok:true,reviewedRev:2,head:{draftRev:3,publishedRev:1}});
  assert.deepEqual(calls.map(c=>c.body.action),['review','publish']);
  assert.equal(calls[1].body.contextId,context);
  assert.ok(calls.every(c=>c.url==='/api/scheduler-manual'&&c.auth==='Bearer token-abc'));
});

test('missing hours come back as people and days, and nothing is published',async()=>{
  const {calls,impl}=fetchWith([reply(422,{error:'review-incomplete',missing:[{personId:'m',day:'2026-12-11'},{personId:'t',day:'2026-12-12'},{bad:true}]})]);
  const result=await createSchedulerPublisher({auth:auth(),fetchImpl:impl,requestId:ids()}).publish({storeId:'north',month:'2026-12',expectedRev:2,expectedEpoch:3});
  assert.equal(result.ok,false);assert.equal(result.reason,'missing-hours');
  assert.deepEqual(result.missing,[{personId:'m',day:'2026-12-11'},{personId:'t',day:'2026-12-12'}]);
  assert.equal(calls.length,1);
  assert.equal(missingHoursMessage(result.missing,people,'2026-12'),'Add hours for Maya on Fri 11 and Theo on Sat 12 to publish.');
});

test('a day short of the store minimum comes back by date, and the message names it',async()=>{
  const {calls,impl}=fetchWith([reply(422,{error:'review-incomplete',short:['2026-12-15','2026-12-08','2026-12-08','8 Dec']})]);
  const result=await createSchedulerPublisher({auth:auth(),fetchImpl:impl,requestId:ids()}).publish({storeId:'north',month:'2026-12',expectedRev:2,expectedEpoch:3});
  assert.equal(result.ok,false);assert.equal(result.reason,'short-days');
  assert.deepEqual(result.short,['2026-12-08','2026-12-15']);
  assert.equal(calls.length,1);
  assert.equal(shortDaysMessage(['2026-12-08'],'2026-12'),"Dec 8 doesn't have enough people on for the whole day, so December can't publish yet.");
  assert.equal(shortDaysMessage(result.short,'2026-12'),"Dec 8 and Dec 15 don't have enough people on for the whole day, so December can't publish yet.");
  assert.equal(shortDaysMessage(['2026-12-01','2026-12-02','2026-12-03','2026-12-04'],'2026-12'),"Dec 1, Dec 2 and 2 more days don't have enough people on for the whole day, so December can't publish yet.");
  const v=publishView({month:'2026-12',phase:'saved',revision:2,active:true,loaded:true},{status:'short-days',short:['2026-12-08'],published:null},people);
  assert.equal(v.message,"Dec 8 doesn't have enough people on for the whole day, so December can't publish yet.");
  // A refusal with no days still reads as the hours message it read before.
  const none=fetchWith([reply(422,{error:'review-incomplete'})]);
  const bare=await createSchedulerPublisher({auth:auth(),fetchImpl:none.impl,requestId:ids()}).publish({storeId:'north',month:'2026-12',expectedRev:2,expectedEpoch:3});
  assert.equal(bare.reason,'missing-hours');assert.deepEqual(bare.missing,[]);
});

test('a review of another revision is not published, and a failed or lost publish never reads as published',async()=>{
  const changed=fetchWith([reply(200,{contextId:context,draftRevision:4,days:[]})]);
  assert.deepEqual(await createSchedulerPublisher({auth:auth(),fetchImpl:changed.impl,requestId:ids()}).publish({storeId:'north',month:'2026-12',expectedRev:2,expectedEpoch:3}),{ok:false,reason:'changed'});
  assert.equal(changed.calls.length,1);
  for(const last of [reply(503,{error:'storage-unavailable'}),reply(409,{error:'conflict'}),reply(200,{result:{head:{draftRev:9,publishedRev:1}},replayed:false}),reply(200,{ok:true}),new TypeError('network')]){
    const {impl}=fetchWith([reply(200,{contextId:context,draftRevision:2,days:[]}),last]);
    const result=await createSchedulerPublisher({auth:auth(),fetchImpl:impl,requestId:ids()}).publish({storeId:'north',month:'2026-12',expectedRev:2,expectedEpoch:3});
    assert.equal(result.ok,false,JSON.stringify(result));
  }
  const unsaved=fetchWith([]);
  assert.equal((await createSchedulerPublisher({auth:auth(),fetchImpl:unsaved.impl,requestId:ids()}).publish({storeId:'north',month:'2026-12',expectedRev:0,expectedEpoch:3})).ok,false);
  assert.equal(unsaved.calls.length,0);
});

test('a sign-in change during publish stops it',async()=>{
  let epoch=3;const changing={getSnapshot:()=>({principalEpoch:epoch,disposed:false}),getAccessToken:async()=>{epoch=4;return 'token-abc';}};
  const {calls,impl}=fetchWith([reply(200,{contextId:context,draftRevision:2,days:[]})]);
  const result=await createSchedulerPublisher({auth:changing,fetchImpl:impl,requestId:ids()}).publish({storeId:'north',month:'2026-12',expectedRev:2,expectedEpoch:3});
  assert.equal(result.ok,false);assert.equal(calls.length,0);
});

const saved={month:'2026-12',phase:'saved',revision:2,active:true,loaded:true,blocked:false,dirty:false,pending:false,busy:false,issue:null};
test('the button, top bar and status follow the approved copy',()=>{
  let v=publishView(saved,null,people);
  assert.equal(v.buttonText,'Publish December');assert.equal(v.canPublish,true);assert.equal(v.label,'Draft');assert.equal(v.message,null);
  v=publishView({...saved,dirty:true,phase:'dirty'},null,people);
  assert.equal(v.canPublish,false);assert.equal(v.message,'Saving your changes.');
  v=publishView({...saved,pending:true},null,people);
  assert.equal(v.canPublish,false);assert.equal(v.message,'Finish or cancel the open form to save it.');
  assert.equal(publishView({...saved,phase:'absent',revision:0},null,people).canPublish,false);
  const at=Date.UTC(2026,11,12,20,40);
  v=publishView({...saved,revision:3},{status:'published',published:{at,draftRev:3}},people);
  assert.equal(v.label,'Published Dec 12, 3:40 PM');assert.equal(v.message,'The team has December on their phones.');assert.equal(v.canPublish,false);
  v=publishView({...saved,revision:4},{status:'idle',published:{at,draftRev:3}},people);
  assert.equal(v.label,'Changed since published');assert.equal(v.message,'The team has the 3:40 PM schedule until you publish again.');assert.equal(v.canPublish,true);
  v=publishView(saved,{status:'failed',published:null},people);
  assert.equal(v.message,"December didn't publish, so the team still has the last schedule.");assert.equal(v.retry,true);assert.equal(v.label,'Draft');
  v=publishView(saved,{status:'publishing',published:null},people);
  assert.equal(v.canPublish,false);assert.equal(v.retry,false);
});

test('a long missing list stays short enough to read',()=>{
  const missing=['01','02','03','04'].map(d=>({personId:'m',day:'2026-12-'+d})).concat(['t','p','x'].map(id=>({personId:id,day:'2026-12-05'})),[{personId:'t',day:'2027-01-01'}]);
  assert.equal(missingHoursMessage(missing,people,'2026-12'),'Add hours for Maya on Tue 1, Wed 2 and 2 more days, Theo on Sat 5 and Fri Jan 1, Priya on Sat 5 and 1 more person to publish.');
  assert.equal(missingHoursMessage([],people,'2026-12'),'Add hours for every open day in December to publish.');
});

import {createSchedulerDraftController} from '../src/scheduler-draft-state.mjs';
test('after a confirmed publish the editor follows the draft forward only when nothing moved',async()=>{
  const a={getSnapshot:()=>({principalEpoch:1,disposed:false}),subscribe:()=>()=>{}};
  const make=()=>{const c=createSchedulerDraftController({auth:a,transport:{prepareRead:x=>({x}),prepareSave:()=>({}),send:async()=>({kind:'draft',revision:2,draft:{n:1}})}});c.setContext({storeId:'north',month:'2026-12',lifetime:'l'});return c;};
  const c=make();await c.load();
  assert.equal(c.acceptPublished({reviewedRev:1,head:{draftRev:2,publishedRev:1}}),false,'a review of an older revision is not followed');
  assert.equal(c.acceptPublished({reviewedRev:2,head:{draftRev:4,publishedRev:1}}),false,'a jump of more than one is not followed');
  assert.equal(c.acceptPublished({reviewedRev:2,head:{draftRev:3,publishedRev:1}}),true);
  assert.equal(c.getSnapshot().draftRev,3);assert.equal(c.getSnapshot().publishedRev,1);
  const edited=make();await edited.load();edited.edit({n:2});
  assert.equal(edited.acceptPublished({reviewedRev:2,head:{draftRev:3,publishedRev:1}}),false,'unsaved edits keep the old revision');
  assert.equal(edited.getSnapshot().draftRev,2);
  assert.equal(edited.acceptPublished({reviewedRev:2,head:{draftRev:3,publishedRev:1}},{followLocalEdits:true}),true);
  assert.equal(edited.getSnapshot().draftRev,3);
  assert.equal(edited.getSnapshot().dirty,true);
  assert.deepEqual(edited.getSnapshot().draft,{n:2});
});

const statusBody=(extra={})=>({version:'scheduler-publication-status/1',draftRev:3,publishedRev:1,publishedAt:'2026-12-12T20:40:00.000Z',publishedDraftRev:3,attempt:null,...extra});
test('a lost or 5xx publish answer is unconfirmed, a refusal is a no, and only a refusal skips the check',async()=>{
  for(const last of [reply(503,{error:'storage-unavailable'}),reply(502,{}),reply(200,{ok:true}),new TypeError('network')]){
    const {impl}=fetchWith([reply(200,{contextId:context,draftRevision:2,days:[]}),last]);
    const result=await createSchedulerPublisher({auth:auth(),fetchImpl:impl,requestId:ids()}).publish({storeId:'north',month:'2026-12',expectedRev:2,expectedEpoch:3});
    assert.equal(result.reason,'unconfirmed',JSON.stringify(result));
    assert.deepEqual(result.attempt,{storeId:'north',month:'2026-12',expectedRev:2,requestId:'req2'});
  }
  for(const [last,reason] of [[reply(409,{error:'conflict'}),'changed'],[reply(403,{error:'forbidden'}),'forbidden'],[reply(401,{error:'unauthenticated'}),'unauthenticated']]){
    const {impl}=fetchWith([reply(200,{contextId:context,draftRevision:2,days:[]}),last]);
    const result=await createSchedulerPublisher({auth:auth(),fetchImpl:impl,requestId:ids()}).publish({storeId:'north',month:'2026-12',expectedRev:2,expectedEpoch:3});
    assert.equal(result.reason,reason);assert.equal(result.attempt,undefined);
  }
});

test('the check asks about that exact attempt and believes only a well formed answer',async()=>{
  const attempt={storeId:'north',month:'2026-12',expectedRev:2,requestId:'req2'};
  const went=fetchWith([reply(200,statusBody({attempt:{published:true,head:{draftRev:3,publishedRev:1}}}))]);
  const yes=await createSchedulerPublisher({auth:auth(),fetchImpl:went.impl,requestId:ids()}).check({attempt,expectedEpoch:3});
  assert.equal(yes.published,true);assert.deepEqual(yes.head,{draftRev:3,publishedRev:1});assert.equal(yes.reviewedRev,2);
  assert.deepEqual(yes.status.published,{rev:1,at:'2026-12-12T20:40:00.000Z',draftRev:3});
  assert.deepEqual(went.calls[0].body,{action:'outcome',storeId:'north',month:'2026-12',requestId:'req2'});
  const not=fetchWith([reply(200,statusBody({draftRev:2,publishedRev:0,publishedAt:null,publishedDraftRev:null,attempt:{published:false}}))]);
  const no=await createSchedulerPublisher({auth:auth(),fetchImpl:not.impl,requestId:ids()}).check({attempt,expectedEpoch:3});
  assert.equal(no.ok,true);assert.equal(no.published,false);assert.equal(no.status.published,null);
  for(const bad of [reply(503,{error:'storage-unavailable'}),reply(200,statusBody()),reply(200,statusBody({attempt:{published:true,head:{draftRev:5,publishedRev:1}}})),new TypeError('network')]){
    const {impl}=fetchWith([bad]);
    assert.equal((await createSchedulerPublisher({auth:auth(),fetchImpl:impl,requestId:ids()}).check({attempt,expectedEpoch:3})).ok,false);
  }
});

test('opening a month reads what is published, so the top bar keeps the time after a reload',async()=>{
  const {calls,impl}=fetchWith([reply(200,statusBody())]);
  const read=await createSchedulerPublisher({auth:auth(),fetchImpl:impl,requestId:ids()}).status({storeId:'north',month:'2026-12',expectedEpoch:3});
  assert.deepEqual(calls[0].body,{action:'status',storeId:'north',month:'2026-12'});
  const v=publishView({...saved,revision:3},{status:'idle',published:read.status.published},people);
  assert.equal(v.label,'Published Dec 12, 3:40 PM');assert.equal(v.canPublish,false);
  assert.equal(publishView(saved,{status:'idle',reading:true,published:null},people).label,'');
  assert.equal(publishView(saved,{status:'idle',unknown:true,published:null},people).label,'Not sure if published');
  const failing=fetchWith([reply(200,statusBody({publishedAt:null}))]);
  assert.equal((await createSchedulerPublisher({auth:auth(),fetchImpl:failing.impl,requestId:ids()}).status({storeId:'north',month:'2026-12',expectedEpoch:3})).ok,false);
});

test('while an unconfirmed publish is checked, nothing new can be published',()=>{
  let v=publishView(saved,{status:'checking',published:null},people);
  assert.equal(v.message,'Publish not confirmed while Sage checks whether the team has December.');assert.equal(v.canPublish,false);assert.equal(v.check,false);
  v=publishView(saved,{status:'unconfirmed',published:null},people);
  assert.equal(v.message,'Publish not confirmed, so check again before you publish December.');assert.equal(v.canPublish,false);assert.equal(v.check,true);assert.equal(v.retry,false);
});

test('the review endpoint sends back the short days, checked, and never with a missing list',async()=>{
  const {createManualSchedulerHandler}=await import('../api/scheduler-manual.mjs');
  const answer=async thrown=>{
    const h=createManualSchedulerHandler({enabled:true,identity:{verifyToken:async()=>({id:'mgr'}),profileOf:async()=>({id:'mgr',role:'manager',stores:['north'],active:true,pending:false})},
      draftHandler:async()=>{},publication:{own:async()=>({}),publish:async()=>({}),status:async()=>({})},capture:{capture:async()=>{throw thrown;}},grantFor:async()=>true,now:()=>'2026-12-21T00:00:00Z'});
    const out={};const res={setHeader(){},status(c){out.code=c;return res;},json(v){out.body=v;return res;}};
    await h({method:'POST',query:{},headers:{authorization:'Bearer t'},body:{action:'review',storeId:'north',month:'2026-12',requestId:'r1'}},res);
    return out;
  };
  const err=(extra)=>Object.assign(new Error('MANUAL_REVIEW_ISSUES'),{code:'MANUAL_REVIEW_ISSUES',...extra});
  assert.deepEqual(await answer(err({short:['2026-12-08','2026-12-08','x']})),{code:422,body:{error:'review-incomplete',short:['2026-12-08']}});
  assert.deepEqual(await answer(err({})),{code:422,body:{error:'review-incomplete'}});
  assert.deepEqual(await answer(Object.assign(new Error('m'),{code:'MANUAL_EXPLICIT_DAY_REQUIRED',missing:[{personId:'a',day:'2026-12-08'}],short:['2026-12-09']})),
    {code:422,body:{error:'review-incomplete',missing:[{personId:'a',day:'2026-12-08'}]}});
});

test('staffing review requires a second explicit request for the same saved revision and never skips server review',async()=>{
  const item={kind:'daily',day:'2027-01-04',personId:null,actual:8,target:9};
  const {calls,impl}=fetchWith([
    reply(422,{error:'staffing-review',draftRev:2,sourceEpoch:7,shortfalls:[item]}),
    reply(409,{error:'conflict'}),
  ]);
  const publisher=createSchedulerPublisher({auth:auth(),fetchImpl:impl,requestId:ids()});
  const request={storeId:'north',month:'2027-01',expectedRev:2,expectedEpoch:3};
  const reviewed=await publisher.publish(request);
  assert.deepEqual(reviewed,{ok:false,reason:'staffing-review',draftRev:2,sourceEpoch:7,shortfalls:[item]});
  const staffingApproval={draftRev:2,sourceEpoch:7,items:[{...item,reason:'Fictional acknowledged shortfall'}]};
  assert.equal((await publisher.publish({...request,staffingApproval})).ok,false);
  assert.deepEqual(calls.map(c=>c.body.action),['review','review']);
  assert.deepEqual(calls[1].body.staffingApproval,staffingApproval);
});

test('shortfalls are not disclosed when the authorized manager loses access during capture',async()=>{
  const {createManualSchedulerHandler}=await import('../api/scheduler-manual.mjs');
  let allowed=true;
  const handler=createManualSchedulerHandler({
    enabled:true,identity:{
      verifyToken:async()=>({id:'manager'}),
      profileOf:async()=>({id:'manager',role:'manager',stores:['north'],active:true,pending:false}),
    },
    draftHandler:async()=>assert.fail('unexpected draft operation'),
    publication:{own:async()=>{},publish:async()=>assert.fail('unexpected publication'),status:async()=>{}},
    capture:{capture:async()=>{allowed=false;throw Object.assign(Error('fixture'),{code:'SOURCE_STAFFING_REVIEW',draftRev:2,sourceEpoch:7,shortfalls:[{personId:'private'}]});}},
    grantFor:async()=>allowed,
    now:()=>new Date().toISOString(),
  });
  const response={code:0,value:null,setHeader(){},status(code){this.code=code;return this;},json(value){this.value=value;}};
  await handler({method:'POST',headers:{authorization:'Bearer fixture'},body:{action:'review',storeId:'north',month:'2027-01',requestId:'review-1'}},response);
  assert.equal(response.code,403);
  assert.deepEqual(response.value,{error:'forbidden'});
  assert.equal(allowed,false);
});
