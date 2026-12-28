import React from 'react';
import {createRoot} from 'react-dom/client';
import {SchedulerCalendarEntry} from '../../../src/scheduler-calendar.jsx';
import {reportedAuthFor,beginLoad,acceptLoad} from '../../../src/scheduler-load-context.mjs';
import {editorStore,createLegacyScheduleResolver} from '../../../src/scheduler-editor-adapter.mjs';
import {createPlanner} from '../../scheduler-performance/month-model.mjs';
const mode=new URLSearchParams(location.search).get('mode');
const neighboring=mode?.startsWith('neighbor-');
const race=mode?.startsWith('race-');
const RealDate=Date;
window.Date=class extends RealDate { constructor(...args){super(...(args.length?args:[neighboring?'2026-12-21T16:59:00Z':'2027-01-15T15:00:00Z']));} static now(){return +new Date();} };
const store={id:'fictional-store',name:'Fictional store',timezone:'America/New_York'};
const data={__storeId:store.id,rev:8,roster:[{id:'a',name:'Example Person',roleId:'sales'}],daysOff:{a:['2027-01-01','2027-01-02','2027-01-03']}};
const identity={principalEpoch:1,sessionReady:true,disposed:false};
const authListeners=new Set();
const auth=reportedAuthFor({},()=>({getSnapshot:()=>identity,
  subscribe:listener=>{authListeners.add(listener);return ()=>authListeners.delete(listener);},
  getAccessToken:async()=> 'synthetic-only'}));
window.switchPrincipal=()=>{identity.principalEpoch++;for(const listener of [...authListeners])listener();};
acceptLoad(beginLoad(auth,store.id),auth,data);
const model=editorStore(store,data,store.timezone);
model.rules=[{effective:'2026-12-01',open:9,close:17,minimum:1,closedDays:[],holidays:{},capacity:8,useCapacity:false}];
const {explicitAssignmentForDay}=createLegacyScheduleResolver({stores:[model],snapshots:[{storeId:store.id,revision:8,data}],startDate:'2014-01-01',endDate:'2100-12-31'});
const planner=createPlanner([model],{explicitAssignmentForDay,strictHours:true,requireMaterializedSources:true});
const jan='2027-01';
const draft=month=>{
  planner.applyMaterialization(planner.reviewMaterialization(0,month));
  return planner.exportMonth(0,month).projection;
};
const complete=draft(jan);
const december=neighboring||race?draft('2026-12'):null;
const raceSaves=new Map();
const sparse=neighboring?Object.fromEntries(['2026-11','2027-01'].map(month=>{const value=draft(month);value.overrides=Object.fromEntries(Object.entries(value.overrides).slice(0,3));return [month,value];})):null;
let committed=false, attempts=0, publishId;
window.calls=[];
window.fetch=async (url,init)=>{
  const cmd=JSON.parse(init?.body||'{}');
  window.calls.push(cmd);
  const reply=(body,status=200)=>new Response(JSON.stringify(body),{status});
  if(url!=='/api/scheduler-manual')return reply({},503);
  const head={draftRev:2,publishedRev:1};
  const status=attempt=>({version:'scheduler-publication-status/1',
    draftRev:committed?2:1,publishedRev:committed?1:0,
    publishedAt:committed?'2027-01-15T15:00:00Z':null,publishedDraftRev:committed?2:null,attempt});
  if(neighboring&&cmd.action==='load'){
    const month=cmd.month;
    if(mode==='neighbor-mixed'&&month==='2026-11')return reply({},503);
    const schedule=month==='2026-12'?december:mode==='neighbor-absent'?null:sparse[month]||null;
    return reply({result:{kind:'draft',revision:schedule?(month==='2026-12'?12:1):0,schedule}});
  }
  if(neighboring&&cmd.action==='status'){
    if(mode==='neighbor-unknown'&&cmd.month==='2026-12')return reply({},503);
    if(cmd.month!=='2026-12')return reply(status(null));
    return reply({version:'scheduler-publication-status/1',draftRev:12,publishedRev:5,
      publishedAt:'2026-12-21T16:59:00Z',publishedDraftRev:mode==='neighbor-changed'?11:12,attempt:null});
  }
  if(race&&cmd.action==='load'){
    const schedule=cmd.month===jan?complete:cmd.month==='2026-12'?december:null;
    return reply({result:{kind:'draft',revision:schedule?1:0,schedule}});
  }
  if(race&&cmd.action==='save'){
    const expected=cmd.month===jan?(committed?2:1):1;
    if(cmd.baseRev!==expected||raceSaves.has(cmd.month))return reply({error:'conflict'},409);
    raceSaves.set(cmd.month,cmd.draft);
    return reply({result:{head:{draftRev:expected+1,publishedRev:cmd.month===jan&&committed?1:0}},replayed:false});
  }
  if(cmd.action==='load')return reply({result:{kind:'draft',revision:cmd.month===jan?(committed?2:1):0,schedule:cmd.month===jan?complete:null}});
  if(cmd.action==='status')return reply(status(null));
  if(cmd.action==='review'){
    if(mode==='missing')return reply({missing:[{personId:'a',day:'2027-01-04'}]},422);
    if(mode==='short')return reply({short:['2027-01-04']},422);
    return reply({contextId:'a'.repeat(64),draftRevision:mode==='stale'?2:1});
  }
  if(cmd.action==='publish'){
    publishId=cmd.requestId;
    if(mode==='refused')return reply({error:'forbidden'},403);
    if(['late','scope','race-same','race-adjacent','race-form'].includes(mode))await new Promise(resolve=>{window.releasePublish=resolve;});
    committed=mode!=='failed';
    window.publishAnswered=true;
    return ['lost','failed','race-lost'].includes(mode)?reply({},503):reply({result:{head},replayed:false});
  }
  if(cmd.action==='outcome'&&cmd.requestId===publishId){
    if(++attempts===1)return reply({},503);
    if(mode==='race-lost')await new Promise(resolve=>{window.releasePublish=resolve;});
    return reply(status(committed?{published:true,head}:{published:false}));
  }
  return reply({},503);
};
createRoot(document.querySelector('#root')).render(<SchedulerCalendarEntry store={store} data={data} principalEpoch={1} canOpenStore={id=>id===store.id}/>);
