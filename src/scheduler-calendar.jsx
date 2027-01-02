import {SchedulerDraftImport} from './SchedulerDraftImport.jsx';
import {Component,lazy,Suspense,useId,useLayoutEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {createPortal} from 'react-dom';
import {createRoot} from 'react-dom/client';
import css from './scheduler-calendar.css?inline';
import {calendarCells,deliveriesMonth,monthText,STORE_TIME_ZONE} from './scheduler-calendar-model.mjs';
import {createLegacyScheduleResolver,editorStore} from './scheduler-editor-adapter.mjs';
import {currentReportedAuth,registerLeaveGuard,trustedFor} from './scheduler-load-context.mjs';
import {useReportedMonth} from './use-reported-month.mjs';
import {useZonedToday} from './zoned-today.mjs';
import {createLocalManualDraftConnection,createPilotDraftConnection,manualDraftView} from './scheduler-manual-setup.mjs';
import {createSchedulerPublisher,monthName,publishView} from './scheduler-publish.mjs';
import {validMonth} from '../scripts/scheduler-performance/month-model.mjs';
import {timeLabel} from '../scripts/scheduler-performance/shift-intervals.mjs';
import {glyphs} from '../scripts/scheduler-performance/sage-icons.mjs';

const Editor=lazy(()=>import('./scheduler-editor.jsx'));
// A scoped presentation preference only; no draft, data or authority is cached.
let heroExpansion={key:null,expanded:false};
const EMPTY=Object.freeze({principalEpoch:null,sessionReady:false,disposed:true});
const NO_AUTH={subscribe:()=>()=>{},getSnapshot:()=>EMPTY,getAccessToken:()=>Promise.resolve(null)};
const listeners=new Set(),entries=new Map(),guard={current:null};
let state=Object.freeze({open:false,visible:false,props:null}),owner=null,container=null,authOff=null;
const snapshot=()=>state;
const subscribe=fn=>{listeners.add(fn);return()=>listeners.delete(fn);};
const publish=next=>{state=Object.freeze(next);for(const fn of [...listeners])fn();};
const valid=props=>{
  if(!props)return false;
  const auth=currentReportedAuth(),s=auth?.getSnapshot();
  return Boolean(auth && s?.sessionReady===true && s.disposed!==true
    && props.principalEpoch===s.principalEpoch && props.canOpenStore?.(props.store.id)===true
    && trustedFor(props.data,props.store.id,auth).ok);
};
function closePlan(){
  // Hide and retire synchronously before a sign-in or navigation schedules React.
  if(container){container.style.visibility='hidden';container.setAttribute('inert','');}
  guard.current?.retire?.();guard.current=null;authOff?.();authOff=null;
  if(!state.open)return;
  const entry=entries.get(state.props?.entryId)||[...entries.values()].at(-1);
  publish({open:false,visible:false,props:null});
  if(entry)queueMicrotask(()=>{if(!state.open)entry.focus();});
}
function requestClose(){
  const message=guard.current?.hasUnconfirmedSave?.()?'A save request may already have completed. Close and clear its local recovery state?':'Close the editor and discard this page’s unsaved changes?';
  if(guard.current?.hasDraft() && !window.confirm(message))return false;
  closePlan();return true;
}
function openPlan(props){
  if(!valid(props) || entries.get(props.entryId)?.storeId!==props.store.id)return;
  if(!owner){
    container=document.createElement('div');container.dataset.schedulerPlannerHost='';document.body.appendChild(container);
    owner=createRoot(container);owner.render(<PlannerHost/>);
  }
  if(state.open && valid(state.props) && state.props?.store.id===props.store.id){
    container.style.visibility='';container.removeAttribute('inert');publish({...state,visible:true});return;
  }
  if(state.open)closePlan();
  container.style.visibility='';container.removeAttribute('inert');
  const auth=currentReportedAuth();authOff?.();authOff=auth.subscribe(()=>{if(!valid(state.props))closePlan();});
  publish({open:true,visible:true,props});
}
function attach(id,entry){
  entries.set(id,entry);
  if(!state.open)return;
  if(state.props.store.id!==entry.storeId || !valid(state.props)){closePlan();return;}
  container.style.visibility='';container.removeAttribute('inert');
  publish({...state,visible:true});
}
function detach(id){
  entries.delete(id);
  if(!state.open || entries.size)return;
  // The app owner, auth boundary or confirmed navigation retires the draft.
  // A responsive entry swap only hides it, with no timer that could lose edits.
  if(container){container.style.visibility='hidden';container.setAttribute('inert','');}
  publish({...state,visible:false});
}

class EditorBoundary extends Component{
  constructor(props){super(props);this.state={failed:false};}
  static getDerivedStateFromError(){return{failed:true};}
  render(){return this.state.failed?<p role="alert">The editor could not open. Close it and try again.</p>:this.props.children;}
}

function PlannerHost(){
  const view=useSyncExternalStore(subscribe,snapshot,snapshot);
  const auth=currentReportedAuth()||NO_AUTH;
  useSyncExternalStore(auth.subscribe,auth.getSnapshot,auth.getSnapshot);
  const close=useRef(null);
  const session=useRef(null),[draft,setDraft]=useState(null),[sourceReview,setSourceReview]=useState(null);
  const props=view.props;
  const connection=useMemo(()=>view.open&&valid(props)?createLocalManualDraftConnection({
    selection:{mode:import.meta.env.MODE,calendarFlag:import.meta.env.VITE_SCHEDULER_CALENDAR,draftFlag:import.meta.env.VITE_SCHEDULER_DRAFT_LOCAL,origin:window.location.origin},
    auth,fetchImpl:window.fetch.bind(window),requestId:()=>window.crypto.randomUUID(),
  })||createPilotDraftConnection({
    selection:{mode:import.meta.env.MODE,calendarFlag:import.meta.env.VITE_SCHEDULER_CALENDAR,pilotFlag:import.meta.env.VITE_SCHEDULER_DRAFT_PILOT,pilotStoreId:import.meta.env.VITE_SCHEDULER_DRAFT_PILOT_STORE_ID,storeId:props?.store?.id,origin:window.location.origin},
    auth,fetchImpl:window.fetch.bind(window),requestId:()=>window.crypto.randomUUID(),
  }):null,[view.open,props?.key,auth]);
  const publisher=useMemo(()=>connection?createSchedulerPublisher({auth,fetchImpl:window.fetch.bind(window),requestId:()=>window.crypto.randomUUID()}):null,[connection,auth]);
  const [confirming,setConfirming]=useState(null);
  const current=s=>Boolean(s&&session.current===s&&!s.closed&&state.open&&state.props===s.props&&valid(s.props));
  const refresh=()=>{
    const s=session.current;if(!current(s))return;
    const month=s.api.currentViewMonth();if(!validMonth(month))return;
    // Review existing schedule shows only for a month with earlier facts still to bring in.
    let sourceFacts=0;try{sourceFacts=s.api.sourceReviewCount(month)||0;}catch{}
    const snap=s.binding.getSnapshot();
    const edges=edgeStatus(s,month,snap);
    setDraft({...manualDraftView(snap,month,s.errors.get(month),{savedAt:s.savedAt.get(month)}),key:s.props.key,publish:s.publish.get(month)||null,sourceFacts,edges});
    setConfirming(previous=>previous&&previous!==month?null:previous);
    if(s.review&&s.review.month!==month)s.review=null;
    setSourceReview(previous=>previous&&previous.month!==month?null:previous);
    resume(s);
  };
  const publishPending=entry=>['publishing','checking','unconfirmed'].includes(entry?.status);
  const run=(kind,chosen=null)=>{
    const s=session.current;if(!current(s))return;
    const month=chosen||s.api.currentViewMonth();if(!validMonth(month))return;
    if(kind==='save'&&publishPending(s.publish.get(month)))return;
    if(kind==='save')clearTimeout(s.autosave);
    s.errors.delete(month);s.auto.add(month);if(!s.review||s.review.month===month){s.review=null;setSourceReview(null);}
    // A new load or save clears the last publish message. What is known of the
    // month's publication stays, and an attempt still being checked is kept.
    const last=s.publish.get(month);
    if(last&&!['publishing','checking','unconfirmed'].includes(last.status))s.publish.set(month,{...last,status:'idle',missing:[]});
    // A load goes through read(), so a month already being read is not read twice and every read ends one way.
    if(kind==='load'){read(s,month);return;}
    let action;try{action=s.binding[kind](month);}catch(error){s.errors.set(month,error?.code||'unavailable');}
    refresh();
    Promise.resolve(action).catch(error=>{if(current(s))s.errors.set(month,error?.code||'unavailable');}).finally(()=>{if(!current(s))return;
      if(!s.errors.has(month)){const after=manualDraftView(s.binding.getSnapshot(),month,null);if(after.phase==='saved'&&!after.issue&&!after.blocked)s.savedAt.set(month,Date.now());}
      refresh();
      // A change made while this save was out is saved next.
      autosaveSoon();});
  };
  // Fix 1: every change saves to the draft by itself, a moment after the last edit, so a run of taps is one save.
  // Only a loaded month with nothing open and no save or retry in flight is sent. A month being read in the background
  // doesn't hold the save back. A save that fails waits for the next change or for Try again, so a refusal is never
  // repeated on its own.
  const AUTOSAVE_MS=800;
  const autosave=()=>{
    const s=session.current;if(!current(s)||s.completion)return;
    const snap=s.binding.getSnapshot();if(!snap.active)return;
    if(snap.editor?.pending||snap.months.some(e=>e.operation&&e.operation!=='load')){autosaveSoon();return;}
    const changed=s.changed;s.changed=false;
    for(const month of snap.editor?.dirtyMonths||[])if((changed||!s.errors.has(month))&&manualDraftView(snap,month,null).canSave
      &&!publishPending(s.publish.get(month))&&!manualDraftView(snap,month,null).recoveryNeedsSave){
      // A month with earlier schedule facts still to review can't save yet. Say so, and leave the review open.
      let facts=0;try{facts=s.api.sourceReviewCount(month)||0;}catch{}
      if(facts>0){if(s.errors.get(month)!=='source-not-materialized'){s.errors.set(month,'source-not-materialized');refresh();}continue;}
      run('save',month);
    }
  };
  const loaded=(s,month)=>Boolean(s.binding.getSnapshot().months.find(e=>e.month===month)?.loadAccepted);
  const earlierMonth=(month,back)=>{const [y,m]=month.split('-').map(Number),d=new Date(Date.UTC(y,m-1-back,1));return d.toISOString().slice(0,7);};
  // A week at the month's edge runs into the month beside it, and a day's weekly hours count those days too.
  const edgeMonths=month=>{
    const [y,m]=month.split('-').map(Number),first=new Date(Date.UTC(y,m-1,1)).getUTCDay(),last=new Date(Date.UTC(y,m,0)).getUTCDay();
    return [first!==1&&earlierMonth(month,1),last!==0&&earlierMonth(month,-1)].filter(o=>o&&validMonth(o));
  };
  const edgeStatus=(s,month,snap=s.binding.getSnapshot())=>{
    const review=[],failed=[];
    for(const other of edgeMonths(month)){
      const entry=snap.months.find(e=>e.month===other);
      if(entry?.loadAccepted||entry?.operation||s.reads.has(other)||s.deferred.has(other))continue;
      if(entry?.recoverable)review.push(other);
      else if(s.errors.has(other))failed.push(other);
    }
    return {review,failed};
  };
  // Every read of a month goes through here: the month on screen, the setup carry and the edge weeks. A month is read
  // once at a time, and every read ends in settle(). A read refused only because the editor was mid-change is tried
  // again once the editor is idle, at most three times. Any other failure waits for the manager's Try again.
  const LOCAL_REFUSALS=new Set(['unsaved-editor-changes','editor-changed-during-load','pending-choices','operation-in-progress']);
  const read=(s,month)=>{
    if(!current(s)||!validMonth(month))return Promise.resolve();
    const running=s.reads.get(month);if(running)return running;
    if(loaded(s,month)){settle(s,month);return Promise.resolve();}
    s.errors.delete(month);s.deferred.delete(month);
    let action;try{action=s.binding.load(month);}catch(error){action=Promise.reject(error);}
    const done=Promise.resolve(action).catch(error=>{if(current(s))s.thrown.set(month,error?.code||'unavailable');})
      .finally(()=>{if(current(s)){s.reads.delete(month);settle(s,month);}});
    s.reads.set(month,done);refresh();
    return done;
  };
  const settle=(s,month)=>{
    if(!current(s))return;
    if(loaded(s,month)){
      s.errors.delete(month);s.thrown.delete(month);
      readStatus(s,month);
      const waiting=s.carryWait.get(month);
      if(waiting){s.carryWait.delete(month);for(const [target,back] of waiting)carry(s,target,back+1);}
      if(s.api.currentViewMonth()===month)visit(s,month);
    }else{
      const code=s.thrown.get(month)||s.binding.getSnapshot().months.find(e=>e.month===month)?.error||'load-failed';
      s.thrown.delete(month);s.errors.set(month,code);
      if(LOCAL_REFUSALS.has(code)&&(s.retries.get(month)||0)<3)s.deferred.add(month);
    }
    refresh();
  };
  // Reads refused while the editor was mid-change go again once nothing is open, unsaved or in flight.
  const resume=s=>{
    if(!current(s)||!s.deferred.size)return;
    const snap=s.binding.getSnapshot();
    if(!snap.active||snap.editor?.pending||snap.editor?.dirtyMonths?.length||snap.months.some(e=>e.operation))return;
    for(const month of [...s.deferred]){s.deferred.delete(month);s.retries.set(month,(s.retries.get(month)||0)+1);read(s,month);}
  };
  // What a month on screen gets once it has loaded, whichever read loaded it: the setup carry and its edge weeks.
  const visit=(s,month)=>{
    if(!current(s)||!loaded(s,month)||s.visited.has(month))return;
    s.visited.add(month);carry(s,month,1);neighbors(s,month);
  };
  // Fix 3: a month with no store hours yet takes the setup from the nearest earlier month. When the month before has not
  // been opened in this visit it is read first, up to two months back. Only what a manager entered is carried.
  const carry=(s,month,back)=>{
    if(!current(s)||!loaded(s,month))return;
    if(manualDraftView(s.binding.getSnapshot(),month,null).recoveryNeedsSave)return;
    // Earlier schedule facts are reviewed first: any change before that would unload the month. Include carries next.
    try{if((s.api.sourceReviewCount(month)||0)>0)return;}catch{return;}
    let result;try{result=s.api.carrySetup(month);}catch{return;}
    if(result?.carried||!result?.blank||back>2)return;
    const before=earlierMonth(month,back);if(!validMonth(before))return;
    if(loaded(s,before)){carry(s,month,back+1);return;}
    // The blank month waits on the earlier one until a read of it succeeds, whichever read that is: this one, a
    // retry, or opening it. settle() picks the wait up, and carry() checks again that the month is still blank.
    const waiting=s.carryWait.get(before)||new Map();waiting.set(month,back);s.carryWait.set(before,waiting);
    // One automatic read for each month. A read that failed shows on that month, with its own Try again.
    if(s.reads.has(before)||s.auto.has(before))return;
    s.auto.add(before);read(s,before);
  };
  // The months sharing this month's first and last weeks are read too, without being opened, so an edge day isn't
  // marked a conflict over hours this screen never read. Publish already reviews them, which is why the server
  // accepted shifts the screen called a conflict.
  const neighbors=(s,month)=>{
    if(!current(s)||!loaded(s,month))return;
    for(const other of edgeMonths(month)){if(loaded(s,other)||s.reads.has(other)||s.auto.has(other))continue;s.auto.add(other);read(s,other);}
  };
  // The manager's Load button for a month beside this one whose read failed.
  const retryEdges=()=>{
    const s=session.current;if(!current(s))return;
    const month=s.api.currentViewMonth();if(!validMonth(month))return;
    for(const other of edgeStatus(s,month).failed)read(s,other);
  };
  const openEdgeReview=other=>{
    const s=session.current;if(!current(s))return;
    const month=s.api.currentViewMonth(),snap=s.binding.getSnapshot();
    if(!validMonth(month)||!edgeStatus(s,month,snap).review.includes(other))return;
    if(snap.editor.pending){setConfirming(null);return;}
    if(s.api.openMonth(other))close.current?.focus({preventScroll:true});
  };
  // The month on screen: set up if it has loaded, left to its read if one is out, read once otherwise.
  const show=s=>{
    const month=s.api.currentViewMonth();if(!validMonth(month))return;
    if(loaded(s,month)){visit(s,month);return;}
    if(s.reads.has(month)||s.auto.has(month))return;
    run('load',month);
  };
  const autosaveSoon=()=>{const s=session.current;if(!current(s))return;clearTimeout(s.autosave);s.autosave=setTimeout(autosave,AUTOSAVE_MS);};
  const edited=()=>{const s=session.current;if(!current(s))return;s.changed=true;autosaveSoon();};
  const ready=api=>{
    if(!connection||!valid(props))return;
    let binding;try{binding=api.connectDraft(connection);}catch{setDraft({key:props.key,message:'Draft connection unavailable.',canLoad:false,canSave:false,canRetry:false,canReview:false});return;}
    const s={api,binding,props,closed:false,errors:new Map(),reads:new Map(),auto:new Set(),visited:new Set(),carryWait:new Map(),deferred:new Set(),retries:new Map(),thrown:new Map(),
      review:null,publish:new Map(),statusRead:new Set(),savedAt:new Map(),autosave:null,changed:false};session.current=s;
    const off=binding.subscribe(refresh);refresh();
    show(s);
    return()=>{if(s.closed)return;s.closed=true;clearTimeout(s.autosave);s.review=null;off();s.errors.clear();s.reads.clear();s.auto.clear();s.deferred.clear();s.carryWait.clear();if(session.current===s){session.current=null;setDraft(null);setSourceReview(null);}};
  };
  const summary=()=>{
    const s=session.current;if(!current(s))return;
    refresh();
    // The editor summary also emits today's month. Read its actual view, and
    // make at most one automatic read for each month in this lifetime.
    show(s);
  };
  const reviewSources=()=>{
    const s=session.current;if(!current(s))return;
    const month=s.api.currentViewMonth();if(!validMonth(month))return;
    if(!manualDraftView(s.binding.getSnapshot(),month,s.errors.get(month)).canReview)return;
    const recovery=manualDraftView(s.binding.getSnapshot(),month,null).recoverable;
    let checked;
    try{checked=recovery?s.binding.reviewRecovery(month):s.api.reviewMaterialization(month);}
    catch(error){checked={ok:false,reason:error?.code};}
    if(checked?.ok!==true){s.errors.set(month,checked?.reason||'source-review-unavailable');refresh();return;}
    s.review={key:s.props.key,month,recovery,token:checked.review};setSourceReview(s.review);
  };
  const includeSources=async()=>{
    const s=session.current,r=s?.review;if(!current(s)||!r||r.key!==s.props.key||r.month!==s.api.currentViewMonth())return;
    if(!manualDraftView(s.binding.getSnapshot(),r.month,s.errors.get(r.month)).canReview)return;
    s.review=null;
    setSourceReview(null);
    if(r.recovery){
      try{
        await s.binding.confirmRecovery(r.month,r.token,async revision=>{
          const result=await publisher.status({storeId:s.props.store.id,month:r.month,expectedEpoch:epochOf(s)});
          if(!current(s)||s.api.currentViewMonth()!==r.month)return false;
          if(!result.ok)return result.reason==='status-forbidden'?'source-status-forbidden':'source-status-unavailable';
          return result.status.draftRev===revision&&result.status.publishedRev===0;
        });
        if(current(s))settle(s,r.month);
      }catch(error){if(current(s)){s.errors.set(r.month,error?.code||'source-review-stale');refresh();}}
      return;
    }
    const result=s.api.applyMaterialization(r.token);
    if(result?.ok!==true)s.errors.set(r.month,result?.reason||'source-review-changed');else{s.errors.delete(r.month);carry(s,r.month,1);}
    refresh();
  };
  const epochOf=s=>s.props.dataEpoch??auth.getSnapshot().principalEpoch;
  // The month's publication as the server has it, read once when the month
  // loads in this window. Until it answers the top bar shows no label.
  const readStatus=async(s,month,again=false)=>{
    if(!current(s)||!publisher||(!again&&s.statusRead.has(month)))return;
    s.statusRead.add(month);
    s.publish.set(month,{status:'idle',published:null,missing:[],...s.publish.get(month),reading:true});refresh();
    const result=await publisher.status({storeId:s.props.store.id,month,expectedEpoch:epochOf(s)});
    if(!current(s))return;
    const last=s.publish.get(month)||{status:'idle',published:null};
    const known=result.ok?result.status.published:last.published;
    // A publish confirmed in this window while the read was out wins over an older answer.
    const published=last.published&&known&&(last.published.rev??0)>known.rev?last.published:known;
    s.publish.set(month,{...last,reading:false,unknown:!result.ok&&!published,published:published||null});refresh();
  };
  const completePublish=(s,month,result)=>{
    if(!current(s)||s.completion)return;
    const receipt={reviewedRev:result.reviewedRev,head:result.head};
    const followed=s.binding.published(month,receipt,{followLocalEdits:true});
    const snap=s.binding.getSnapshot();
    const busy=snap.editor.pending||snap.editor.dirtyMonths.length||s.api.hasDraft()||
      snap.months.some(entry=>entry.awaitingAcknowledgement||(entry.operation&&entry.operation!=='load'))||
      [...s.publish.values()].some(publishPending);
    if(followed&&!busy&&s.api.currentViewMonth()===month){
      s.completion={month};
      clearTimeout(s.autosave);
      refresh();
      return;
    }
    const last=s.publish.get(month);
    s.publish.set(month,{...last,status:'idle',earlierPublished:true,needsReconcile:!followed});
    refresh();
    if(followed)autosaveSoon();
    readStatus(s,month,true);
  };
  // Settles a publish whose answer never arrived, by asking the server about
  // that exact attempt. Nothing new is offered until it answers.
  const checkAttempt=async(s,month)=>{
    const entry=s.publish.get(month);if(!current(s)||s.completion||!publisher||!entry?.attempt||entry.status!=='unconfirmed')return;
    s.publish.set(month,{...entry,status:'checking'});refresh();
    const result=await publisher.check({attempt:entry.attempt,expectedEpoch:entry.epoch});
    if(!current(s)||s.publish.get(month)?.attempt!==entry.attempt)return;
    const last=s.publish.get(month)||entry;
    if(!result.ok){s.publish.set(month,{...last,status:'unconfirmed'});refresh();return;}
    s.publish.set(month,{status:result.published?'published':'failed',missing:[],reading:false,unknown:false,
      published:result.status.published||last.published||null});
    if(result.published)completePublish(s,month,result);else{refresh();autosaveSoon();}
  };
  const publishMonth=async(staffingApproval=null)=>{
    const s=session.current;if(!current(s)||s.completion||!publisher)return;
    const month=s.api.currentViewMonth();if(!validMonth(month))return;
    const shown=manualDraftView(s.binding.getSnapshot(),month,s.errors.get(month)),last=s.publish.get(month)||null;
    const state=publishView(shown,last,s.props.data.roster);setConfirming(null);
    const reviewing=Boolean(staffingApproval && last?.status==='staffing-review' && shown.revision===staffingApproval.draftRev &&
      publishView(shown,{...last,status:'idle'},s.props.data.roster).canPublish);
    if(last?.needsReconcile||last?.reading&&last?.earlierPublished||!state.canPublish&&!state.retry&&!reviewing)return;
    const prior=last?.published||null,epoch=epochOf(s);
    s.publish.set(month,{...last,status:'publishing',published:prior,earlierPublished:false});refresh();
    const result=await publisher.publish({storeId:s.props.store.id,month,expectedRev:shown.revision,expectedEpoch:epoch,...(reviewing?{staffingApproval}:{})});
    if(!current(s))return;
    // Published only on the server's word. A refusal keeps the draft and says
    // the team still has the last schedule; a lost answer is checked first.
    if(result.ok){
      s.publish.set(month,{status:'published',missing:[],reading:false,unknown:false,published:prior});
      completePublish(s,month,result);return;
    }
    if(result.reason==='staffing-review'){
      s.publish.set(month,{status:'staffing-review', published:prior, draftRev:result.draftRev, sourceEpoch:result.sourceEpoch, shortfalls:result.shortfalls});
      refresh();return;
    }
    if(result.reason==='unconfirmed'){s.publish.set(month,{...s.publish.get(month),status:'unconfirmed',attempt:result.attempt,epoch,published:prior});refresh();checkAttempt(s,month);return;}
    s.publish.set(month,{...s.publish.get(month),status:['missing-hours','short-days'].includes(result.reason)?result.reason:'failed',missing:result.missing||[],short:result.short||[],published:prior});
    refresh();autosaveSoon();
  };
  const checkAgain=()=>{const s=session.current;if(!current(s))return;const month=s.api.currentViewMonth();if(validMonth(month))checkAttempt(s,month);};
  useLayoutEffect(()=>{
    if(!view.open)return;
    const off=registerLeaveGuard(()=>{
      const message=guard.current?.hasUnconfirmedSave?.()?'A save request may already have completed. Leave and clear its local recovery state?':'Leave this page and discard its unsaved changes?';
      if(guard.current?.hasDraft() && !window.confirm(message))return false;
      closePlan();return true;
    },closePlan);
    const before=event=>{if(guard.current?.hasDraft()){event.preventDefault();event.returnValue='';}};
    window.addEventListener('beforeunload',before);
    return()=>{off();window.removeEventListener('beforeunload',before);};
  },[view.open]);
  const lease=useMemo(()=>({isCurrent:()=>valid(props)}),[props]);
  if(!view.open || !props || !valid(props))return null;
  const completion=session.current?.props===props?session.current.completion:null;
  const shown=!completion&&connection&&draft?.key===props.key?draft:null;
  return <ScheduleDialog hidden={!view.visible} closeRef={close} onClose={requestClose} storeName={props.store.name}
    completion={completion} draft={shown} importPanel={import.meta.env.VITE_SCHEDULER_STRICT_IMPORT==='1'&&shown?.loaded&&session.current?.binding
      ? <SchedulerDraftImport key={props.key+':'+shown.month} month={shown.month} binding={session.current.binding}
          disabled={shown.blocked||shown.dirty||shown.recoveryNeedsSave||publishPending(shown.publish)}/>
      : null} onDraftAction={run} onRetryEdges={retryEdges} onOpenEdgeReview={openEdgeReview} onReviewSources={reviewSources} confirming={shown&&confirming===shown.month} onPublish={()=>{if(shown?.month)setConfirming(shown.month);}}
    onConfirmPublish={()=>publishMonth()} onApproveStaffing={publishMonth} onCheckPublish={checkAgain} onCancelPublish={()=>setConfirming(null)} sourceReview={sourceReview?.key===props.key?sourceReview:null}
    onIncludeSources={includeSources} onCancelSources={()=>{if(session.current)session.current.review=null;setSourceReview(null);}} people={props.data.roster}>
    <EditorBoundary key={props.key}>
      <Suspense fallback={<p role="status">Opening the planner.</p>}>
        <Editor {...props} preview={false} localDraft={true} lease={lease} guardRef={guard} onClose={closePlan}
          draftCodec={connection?.codec} onReady={ready} onSummary={summary} onDraftStatus={refresh} onDraftChange={edited}
          onBoundaryTab={()=>close.current?.focus()}/>
      </Suspense>
    </EditorBoundary>
  </ScheduleDialog>;
}

// "January didn't load, so the week it shares with this month can't be checked yet." Said once, with its own Load
// button, while the manager stays on this month.
const edgeNote=months=>{
  const names=months.map(monthName).join(' and ');
  return months.length>1?`${names} didn't load, so the weeks they share with this month can't be checked yet.`
    :`${names} didn't load, so the week it shares with this month can't be checked yet.`;
};

// Names on the confirm sheet: the store's people, shortened past four.
const teamNames=people=>{
  const names=(people||[]).map(p=>p?.name).filter(n=>typeof n==='string'&&n.trim());
  if(!names.length)return 'Your team';
  const shown=names.length>4?[...names.slice(0,3),`${names.length-3} others`]:names;
  return shown.length<3?shown.join(' and '):shown.slice(0,-1).join(', ')+' and '+shown.at(-1);
};

function StaffingApprovalForm({review,people,onApprove}){
  const label=item=>{
    if(item.kind==='daily')return `${item.day} · ${item.actual} of ${item.target} scheduled people`;
    const name=people?.find(person=>person.id===item.personId)?.name||item.personId;
    return `${name} · Week of ${item.day} · ${item.actual} of ${item.target} credited minutes`;
  };
  return <form aria-label="Staffing shortfall review" onSubmit={event=>event.preventDefault()}>
    <fieldset><legend>Review staffing shortfalls for draft {review.draftRev}</legend>
      <ul>{review.shortfalls.map(item=><li key={`${item.kind}:${item.day}:${item.personId}`}>{label(item)}</li>)}</ul>
      <label>Reason for all listed shortfalls
        <input name="reason" required pattern=".*\S.*" maxLength={200} autoComplete="off" aria-describedby="staffing-reason-scope"/>
      </label>
      <p id="staffing-reason-scope">Sage records this reason on each of the {review.shortfalls.length} listed shortfalls. Publishing shares this saved schedule with the team.</p>
    </fieldset>
    <button type="button" className="sc-publish" onClick={event=>{
      const form=event.currentTarget.form;
      if(!form.reportValidity())return;
      const reason=String(new FormData(form).get('reason')||'').trim();
      if(!reason||reason.length>200)return;
      const items=review.shortfalls.map(item=>({...item,reason}));
      onApprove({draftRev:review.draftRev,sourceEpoch:review.sourceEpoch,items});
    }}>Accept listed shortfalls and publish final schedule</button>
  </form>;
}

function ScheduleDialog({hidden,closeRef,onClose,storeName,children,completion,draft,importPanel,onDraftAction,onRetryEdges,onOpenEdgeReview,onReviewSources,sourceReview,onIncludeSources,onCancelSources,people,confirming,onPublish,onConfirmPublish,onApproveStaffing,onCheckPublish,onCancelPublish}){
  const box=useRef(null);
  const published=draft?publishView(draft,draft.publish,people):null;
  const publishedHead=draft?.publish?.published;
  const confirmationNotice=draft?.publish?.earlierPublished
    ? (draft.publish.needsReconcile?'The earlier draft was published. Review your current draft before publishing again.':'The earlier draft was published. Your draft is still open.')
    : null;
  const hasEdges=Boolean(draft?.edges?.review.length||draft?.edges?.failed.length);
  const unchanged=publishedHead&&draft.loaded&&draft.revision===publishedHead.draftRev&&
    !draft.dirty&&!draft.pending&&!draft.busy&&!draft.issue&&!draft.recoveryNeedsSave&&draft.publish.status==='idle'&&!draft.publish.reading;
  useLayoutEffect(()=>{
    const was=document.body.style.overflow;document.body.style.overflow='hidden';
    const old=new Map();
    const hold=node=>{if(node!==container && node.nodeType===1 && !node.hasAttribute('inert')){old.set(node,true);node.setAttribute('inert','');}};
    [...document.body.children].forEach(hold);
    const observer=new MutationObserver(records=>{for(const r of records)for(const node of r.addedNodes)hold(node);});
    observer.observe(document.body,{childList:true});
    const key=event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();onClose();}
      if(event.key==='Tab' && document.activeElement===closeRef.current && (event.shiftKey||box.current?.querySelector('[data-publish-completion]'))){
        event.preventDefault();(box.current?.querySelector('[data-publish-completion]')?closeRef.current:box.current?.querySelector('iframe'))?.focus();
      }
    };
    window.addEventListener('keydown',key,true);closeRef.current?.focus();
    return()=>{observer.disconnect();window.removeEventListener('keydown',key,true);document.body.style.overflow=was;for(const node of old.keys())if(node.isConnected)node.removeAttribute('inert');};
  },[]);
  useLayoutEffect(()=>{if(!hidden && !box.current?.contains(document.activeElement))closeRef.current?.focus();},[hidden]);
  useLayoutEffect(()=>{if(completion&&!hidden)closeRef.current?.focus();},[completion,hidden]);
  return createPortal(<div className="sc-scrim" style={hidden?{display:'none'}:undefined} onClick={event=>{if(event.target===event.currentTarget)onClose();}}>
    <style>{css}</style>
    <section className="sc-planner-dialog" ref={box} role="dialog" aria-modal="true" aria-label={completion?`${storeName}, schedule published`:`${storeName}, schedule`}>
      {!completion&&<header className={hasEdges?"sc-dialog-bar sc-edge-header":"sc-dialog-bar"}><h2>{storeName}</h2><span>{published?published.label:'Draft'}</span><button type="button" ref={closeRef} className="sc-close" onClick={onClose}>Close</button></header>}
      {draft&&<div className="sc-draft-controls" data-draft-state={draft.phase}>
        {(!unchanged||confirmationNotice)&&<p role="status" aria-live="polite">{confirmationNotice||published.message||draft.message}</p>}
        {/* The month loads by itself and changes save by themselves. Try again shows only when one of those failed. */}
        {draft.issue&&!draft.issue.startsWith('source-')&&(draft.canLoad||draft.canSave)&&<button type="button" onClick={()=>onDraftAction(draft.canLoad?'load':'save')}>Try again</button>}
        {draft.canLoad&&['source-review-stale','source-review-changed','source-status-unavailable'].includes(draft.issue)&&<button type="button" onClick={()=>onDraftAction('load')}>Reload draft</button>}
        {draft.canRetry&&<button type="button" onClick={()=>onDraftAction('retry')}>Save again</button>}
        {draft.incompleteImport&&<p role="note">This draft contains imported shifts that had unresolved checks. Review store hours, availability, weekly limits, and any shared-week dates before publishing.</p>}
        {importPanel}
        {draft.publish?.status==='staffing-review' && draft.revision===draft.publish.draftRev && !draft.dirty && !draft.pending &&
          <StaffingApprovalForm key={`${draft.publish.draftRev}:${draft.publish.sourceEpoch}`} review={draft.publish} people={people} onApprove={onApproveStaffing}/>}
        {draft.recoveryNeedsSave&&draft.canSave&&<button type="button" onClick={()=>onDraftAction('save')}>Save recovered draft</button>}
        {(draft.sourceFacts>0||draft.recoverable)&&<button type="button" disabled={!draft.canReview} onClick={onReviewSources}>Review existing schedule</button>}
        {published.retry&&<button type="button" onClick={onConfirmPublish}>Try again</button>}
        {published.check?<button type="button" className="sc-publish" onClick={onCheckPublish}>Check again</button>
          :!unchanged&&<button type="button" className="sc-publish" disabled={!published.canPublish||draft.publish?.needsReconcile||Boolean(draft.publish?.reading&&confirmationNotice)} onClick={onPublish}>{published.buttonText}</button>}
      </div>}
      {hasEdges&&<section className="sc-edge-actions" aria-label="Weeks shared with nearby months">
        {draft.edges.review.length>0&&<div className="sc-edge-review-actions"><p>Review the saved schedule for shared weeks.</p>
          {draft.edges.review.map(month=><button key={month} type="button" disabled={draft.pending}
            onClick={()=>onOpenEdgeReview(month)}>Review {monthName(month)}</button>)}
        </div>}
        {draft.edges.failed.length>0&&<div><p>{edgeNote(draft.edges.failed)}</p>
          <button type="button" onClick={onRetryEdges}>Retry {draft.edges.failed.map(monthName).join(' and ')}</button>
        </div>}
      </section>}
      {draft&&confirming&&published.canPublish&&<section className="sc-publish-confirm" role="alertdialog" aria-labelledby="sc-publish-title" aria-describedby="sc-publish-body">
        <h3 id="sc-publish-title">Publish {monthName(draft.month)} to the team?</h3>
        <p id="sc-publish-body">{teamNames(people)} see these shifts as soon as you publish.</p>
        <button type="button" onClick={onCancelPublish}>Not yet</button><button type="button" className="sc-publish" onClick={onConfirmPublish}>Publish</button>
      </section>}
      {!completion&&draft&&sourceReview&&<section className="sc-source-review" aria-label="Review existing schedule facts">
        <h3>Include these recorded facts in this draft?</h3><p>These are the source facts captured when you opened the store. No working hours are inferred. This does not save the draft.</p>
        <ul>{sourceReview.token.dates.map(date=>{const r=sourceReview.token.records[date],name=id=>people?.find(p=>p.id===id)?.name||id;
          return <li key={date}><strong>{date}</strong><div>Off: {(r.off||[]).map(name).join(', ')||'None recorded'}</div>
            <div>Unknown: {Object.keys(r.unknownNotes||{}).map(name).join(', ')||'None recorded'}</div>
            <div>Working intervals: {(r.shifts||[]).map(s=>name(s.personId)+' '+timeLabel(s.startMinute)+' to '+timeLabel(s.endMinute)).join(', ')||'None supplied'}</div></li>;
        })}</ul>
        {sourceReview.recovery&&sourceReview.token.unavailableDates.length>0&&<p>Unknown dates: {sourceReview.token.unavailableDates.join(", ")}</p>}
        <button type="button" onClick={onIncludeSources}>Include reviewed facts</button><button type="button" onClick={onCancelSources}>Cancel</button>
      </section>}
      {completion&&<section className="sc-publish-completion" data-publish-completion>
        <div className="sc-publish-confirm sc-publish-completion-card">
          <span className="sc-publish-completion-icon" aria-hidden="true">
            <svg viewBox="0 0 7 7" focusable="false" fill="currentColor">
              {glyphs.check.flatMap((row,y)=>[...row].map((value,x)=>value==='1'?<circle key={x+':'+y} cx={x+.5} cy={y+.5} r=".43"/>:null))}
            </svg>
          </span>
          <h3>{monthName(completion.month)} schedule published</h3>
          <p>Your team can see the schedule.</p>
          <button type="button" ref={closeRef} className="sc-publish" onClick={onClose}>Done</button>
        </div>
      </section>}
      <div className="sc-planner-body" style={completion?{display:'none'}:undefined}>{children}</div>
    </section>
  </div>,container);
}

export function SchedulerCalendarEntry({store,data,principalEpoch=null,canOpenStore,layout='panel',label='Today’s schedule'}){
  const auth=currentReportedAuth()||NO_AUTH;
  const identity=useSyncExternalStore(auth.subscribe,auth.getSnapshot,auth.getSnapshot);
  const button=useRef(null),opener=useRef(null),id=useId();
  const [entryError,setEntryError]=useState(false);
  const scopeKey=JSON.stringify([store?.id,identity.principalEpoch]);
  const [expansion,setExpansion]=useState(()=>({...heroExpansion}));
  const timezone=store?.timezone||STORE_TIME_ZONE;
  // Moves on at midnight in the store's zone, and again when a sleeping tab wakes.
  const today=useZonedToday(timezone),month=today?.slice(0,7);
  const trusted=Boolean(store && identity.sessionReady===true && principalEpoch===identity.principalEpoch
    && canOpenStore?.(store.id)===true && trustedFor(data,store.id,auth).ok);
  const expanded=trusted&&expansion.key===scopeKey&&expansion.expanded;
  useLayoutEffect(()=>{
    if(!trusted){heroExpansion={key:null,expanded:false};setExpansion({key:scopeKey,expanded:false});return;}
    const next={key:scopeKey,expanded:heroExpansion.key===scopeKey&&heroExpansion.expanded};heroExpansion=next;setExpansion(next);
  },[scopeKey,trusted]);
  const reported=useReportedMonth({auth,storeId:store?.id||null,loadedStoreId:trusted?store.id:null,month:month||null,active:trusted});
  useLayoutEffect(()=>{
    attach(id,{storeId:store?.id,focus:()=>{const target=opener.current?.isConnected?opener.current:button.current;target?.focus();}});
    return()=>detach(id);
  },[id,store?.id]);
  useLayoutEffect(()=>{if(!trusted && state.open && state.props?.store.id===store?.id)closePlan();},[trusted,store?.id]);
  const open=(day=null,target=button.current)=>{
    if(!trusted || !today || day!==null&&!calendarCells(month).includes(day))return;
    opener.current=target;
    try{
      const copied=structuredClone(data),scoped=editorStore(store,copied,timezone);
      const resolver=createLegacyScheduleResolver({stores:[scoped],snapshots:[{storeId:store.id,revision:Number.isSafeInteger(data.rev)?data.rev:'unversioned',data:copied}],startDate:'2014-01-01',endDate:'2100-12-31'});
      setEntryError(false);
      openPlan({store,data,timezone,now:()=>new Date(),principalEpoch,canOpenStore,dataEpoch:identity.principalEpoch,entryId:id,
        ...(day?{day}:{}),explicitAssignmentForDay:resolver.explicitAssignmentForDay,key:JSON.stringify([store.id,identity.principalEpoch,Date.now()])});
    }catch{setEntryError(true);}
  };
  const cells=month?calendarCells(month):[],weeks=Array.from({length:cells.length/7},(_,i)=>cells.slice(i*7,i*7+7));
  const dateLabel=day=>new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
  // The hook has already rejected rows from another store, month or sign-in.
  const delivery=deliveriesMonth({...reported,storeId:store?.id,month,principalEpoch:identity.principalEpoch},
    {storeId:store?.id,month,today,principalEpoch:identity.principalEpoch});
  const byDay=new Map(delivery.days.map(day=>[day.date,day]));
  const dayClass=day=>{
    const row=byDay.get(day);
    return (day===today?'sc-hero-today ':'')+(day>today?'sc-sales-future':row?.state==='reported'?'sc-sales-reported sc-heat-'+row.level+(row.best?' sc-sales-best':''):'sc-sales-unknown');
  };
  const deliveryLabel=day=>{
    const row=byDay.get(day);
    return day>today?'Delivery report pending':row?.state==='reported'?row.units+' delivered'+(row.best?', '+row.bestLabel:''):'Deliveries unknown';
  };
  const dates=interactive=>weeks.map((week,index)=><span className="sc-hero-week" key={index}>{week.map((day,cell)=>!day?<i key={'blank'+cell} className="sc-hero-blank" aria-hidden="true"/>:interactive?<button key={day} type="button" className="sc-hero-day" data-calendar-day={day} aria-label={dateLabel(day)+', open schedule'} aria-current={day===today?'date':undefined} aria-haspopup="dialog" disabled={!trusted} onClick={event=>open(day,event.currentTarget)}>{Number(day.slice(-2))}</button>:<i key={day} className={dayClass(day)} title={dateLabel(day)+': '+deliveryLabel(day)}>{Number(day.slice(-2))}</i>)}</span>);

  const toggle=()=>{if(!trusted)return;const next={key:scopeKey,expanded:!expanded};heroExpansion=next;setExpansion(next);};
  return <div className="sc-entry" data-layout={layout} data-delivery-status={reported.status} data-calendar-weeks={weeks.length}>
    <style>{css}</style>
    {/* Today's schedule opens the month with today picked (approved Dec 12),
        not the day page. The planner reads today from its own clock as it opens,
        so a tab that slept past midnight still lands on the new day. */}
    {layout==='today'?<button type="button" ref={button} className="sc-toggle sc-today-open" aria-haspopup="dialog" disabled={!trusted||!today} onClick={event=>open(null,event.currentTarget)} title={trusted?'Open today’s schedule':'This sign-in’s store data is not ready.'}>
      <svg className="sc-calendar-icon" viewBox="0 0 7 7" aria-hidden="true" focusable="false" fill="currentColor">{glyphs.calendar.flatMap((row,y)=>[...row].flatMap((value,x)=>value==='1'?[<circle key={x+':'+y} cx={x+.5} cy={y+.5} r=".48"/>]:[]))}</svg>
      <strong>{label}</strong>
    </button>:layout==='compact'?<>
      <button type="button" ref={button} className="sc-toggle" aria-label={(month?monthText(month):'Month')+', calendar'} aria-expanded={expanded} aria-controls={id+'-dates'} disabled={!trusted||!today} onClick={toggle}>
        <svg className="sc-calendar-icon" viewBox="0 0 7 7" aria-hidden="true" focusable="false" fill="currentColor">{glyphs.calendar.flatMap((row,y)=>[...row].flatMap((value,x)=>value==='1'?[<circle key={x+':'+y} cx={x+.5} cy={y+.5} r=".48"/>]:[]))}</svg>
        <strong>{month?monthText(month):'Month'}</strong>
      </button>
      <div id={id+'-dates'} className="sc-hero-dates" hidden={!expanded} role="group" aria-label={month?monthText(month):'Calendar dates'}>{dates(true)}</div>
    </>:<button type="button" ref={button} className="sc-toggle sc-calendar-open" aria-haspopup="dialog" disabled={!trusted||!today} onClick={()=>open()} title={trusted?'Open schedule':'This sign-in’s store data is not ready.'}>
      <strong className="sc-panel-month">{month?monthText(month):'Month'}</strong><span className="sc-hero-dates" aria-hidden="true">{dates(false)}</span>
      <span className="sc-delivery-footer">{delivery.total===null?'Delivered this month · unknown':delivery.total+' delivered on '+delivery.reportedDays+' recorded '+(delivery.reportedDays===1?'day':'days')}</span>
    </button>}
    {entryError&&trusted?<p role="status">The schedule inputs need review.</p>:null}
  </div>;
}

export default SchedulerCalendarEntry;
