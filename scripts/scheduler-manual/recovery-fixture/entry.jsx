import React from 'react';
import {createRoot} from 'react-dom/client';
import {SchedulerCalendarEntry} from '../../../src/scheduler-calendar.jsx';
import {reportedAuthFor,beginLoad,acceptLoad} from '../../../src/scheduler-load-context.mjs';
import {editorStore,createLegacyScheduleResolver} from '../../../src/scheduler-editor-adapter.mjs';
import {createPlanner} from '../../scheduler-performance/month-model.mjs';
import {schedulerDraftCodec} from '../../../src/scheduler-draft-codec.mjs';
const RealDate=Date;
window.Date=class extends RealDate { constructor(...args){super(...(args.length?args:['2027-01-15T15:00:00Z']));} static now(){return +new Date();} };
const store={id:'fictional-store',name:'Fictional store',timezone:'America/New_York'};
const data={__storeId:store.id,rev:8,roster:[{id:'a',name:'Example Person',roleId:'sales'}],daysOff:{a:['2027-01-01','2027-01-02','2027-01-03']}};
const identity={principalEpoch:1,sessionReady:true,disposed:false};
const auth=reportedAuthFor({},()=>({getSnapshot:()=>identity,subscribe:()=>()=>{},getAccessToken:async()=> 'synthetic-only'}));
acceptLoad(beginLoad(auth,store.id),auth,data);
const model=editorStore(store,data,store.timezone);
model.rules=[{effective:'2026-12-01',open:9,close:17,minimum:1,closedDays:[],holidays:{},capacity:8,useCapacity:false}];
const {explicitAssignmentForDay}=createLegacyScheduleResolver({stores:[model],snapshots:[{storeId:store.id,revision:8,data}],startDate:'2014-01-01',endDate:'2100-12-31'});
const planner=createPlanner([model],{explicitAssignmentForDay,strictHours:true,requireMaterializedSources:true});
const jan='2027-01',dec='2026-12';
const draft=month=>{
  planner.applyMaterialization(planner.reviewMaterialization(0,month));
  return planner.exportMonth(0,month).projection;
};
const complete=draft(jan), december=draft(dec), sparse=structuredClone(complete);
for(const key of Object.keys(sparse.overrides).slice(3))delete sparse.overrides[key];
const mode=new URLSearchParams(location.search).get('mode');
let januaryReads=0, savedJanuary=null;
const january=mode==='complete'?complete:mode==='foreign'?{...sparse,storeId:'foreign'}:mode==='invalid'?{...sparse,store:{...sparse.store,rules:[{}]}}:sparse;
const pristine=createPlanner([model],{explicitAssignmentForDay,strictHours:true,requireMaterializedSources:true});
window.strict=pristine.hydrateMonth(0,january,schedulerDraftCodec.verify,{storeId:store.id,month:jan});
window.calls=[];
window.januaryReads=[];
window.fetch=async (url,init)=>{
  const cmd=JSON.parse(init?.body||'{}');
  window.calls.push([url,cmd]);
  const reply=(body,status=200)=>new Response(JSON.stringify(body),{status});
  if(url==='/api/scheduler-manual'&&cmd.action==='load'){
    const schedule=cmd.month===jan?(savedJanuary||january):cmd.month===dec?december:null;
    const result={kind:'draft',revision:cmd.month===jan?(savedJanuary?2:mode==='stale'?++januaryReads:1):cmd.month===dec?5:0,schedule};
    if(cmd.month===jan)window.januaryReads.push(structuredClone(result));
    return reply({result});
  }
  if(cmd.action==='status'&&mode==='forbidden')return reply({error:'forbidden'},403);
  if(cmd.action==='status')return reply({version:'scheduler-publication-status/1',
    draftRev:cmd.month===jan?(savedJanuary?2:1):cmd.month===dec?5:0,publishedRev:cmd.month===dec?5:0,
    publishedAt:cmd.month===dec?'2026-12-01T12:00:00Z':null,publishedDraftRev:cmd.month===dec?5:null,attempt:null});
  if(cmd.action==='save'&&cmd.storeId===store.id&&cmd.month===jan){
    if(cmd.baseRev!==1||savedJanuary)return reply({error:'revision-conflict'},409);
    savedJanuary=schedulerDraftCodec.decode(schedulerDraftCodec.encode(cmd.draft,{storeId:store.id,month:jan}),{storeId:store.id,month:jan});
    return reply({result:{head:{draftRev:2,publishedRev:0}},replayed:false});
  }
  return reply({error:'fixture-endpoint-disabled'},503);
};
createRoot(document.querySelector('#root')).render(<SchedulerCalendarEntry store={store} data={data} principalEpoch={1} canOpenStore={id=>id===store.id}/>);
