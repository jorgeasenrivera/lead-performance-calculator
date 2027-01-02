// Adapt the existing authenticated draft transport without changing its retry/codec semantics.
import {createSchedulerDraftTransport} from './scheduler-draft-transport.mjs';
import {schedulerDraftCodec} from './scheduler-draft-codec.mjs';
import {monthName} from './scheduler-publish.mjs';

// This is a local integration selector, never server authorization. Normal
// production builds and non-loopback origins cannot create this connection.
export function localManualDraftSelected({mode,calendarFlag,draftFlag,origin}={}){
 if(mode!=='scheduler-local-test'||calendarFlag!=='1'||draftFlag!=='1')return false;
 try{const u=new URL(origin);return u.origin===origin&&u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname);}catch{return false;}
}
export function createLocalManualDraftConnection({selection,auth,fetchImpl,requestId,timeoutMs}={}){
 if(!localManualDraftSelected(selection))return null;
 return Object.freeze({auth,codec:schedulerDraftCodec,transport:createSchedulerDraftTransport({auth,codec:schedulerDraftCodec,fetchImpl:manualDraftFetch(fetchImpl),requestId,timeoutMs})});
}

// A distinct selector leaves the existing loopback-only manual fixture intact.
// These build flags expose a client; server identity and SQL grants authorize it.
export function pilotDraftSelected({mode,calendarFlag,pilotFlag,pilotStoreId,storeId,origin}={}){
 if(calendarFlag!=='1'||pilotFlag!=='1'||typeof storeId!=='string'
   ||!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(storeId)||storeId!==pilotStoreId)return false;
 try{
  const u=new URL(origin);if(u.origin!==origin)return false;
  if(mode==='scheduler-pilot-test')return u.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(u.hostname);
  return mode==='production'&&u.protocol==='https:';
 }catch{return false;}
}
// The pilot loads and saves through the same staged endpoint that Publish and
// the salesperson's day already use. /api/scheduler has no adapter installed, so
// a raw pilot request there always came back 503 and Load draft never landed.
export function createPilotDraftConnection({selection,auth,fetchImpl,requestId,timeoutMs}={}){
 if(!pilotDraftSelected(selection))return null;
 return Object.freeze({auth,codec:schedulerDraftCodec,transport:createSchedulerDraftTransport({auth,codec:schedulerDraftCodec,fetchImpl:manualDraftFetch(fetchImpl),requestId,timeoutMs})});
}

// Only status scalars leave the binding here. Drafts and submission tokens stay
// in their existing private owners, including a command awaiting a retry.
// savedAt is when this window last saw the month saved. Changes save by themselves (fix 1), so the line shows the
// time of the last save in place of a Save button.
const savedClock=at=>new Date(at).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
export function manualDraftView(snapshot,month,error=null,{savedAt=null}={}){
 const entry=snapshot?.months?.find(e=>e.month===month),s=entry?.controller;
 const pending=snapshot?.editor?.pending===true,dirty=snapshot?.editor?.dirtyMonths?.includes(month)===true;
 const busy=Boolean(entry?.operation),uncertain=s?.status==='uncertain',conflict=s?.status==='conflict';
 const issue=error||entry?.error||s?.error||null;
 const name=/^\d{4}-\d{2}$/.test(month||'')?monthName(month):'this month';
 let message='Draft not loaded.';
 if(s?.status==='loading')message='Loading draft.';
 else if(busy)message='Saving this draft.';
 else if(uncertain)message='Sage couldn\'t confirm this save. Your changes are still on screen.';
 else if(entry?.awaitingAcknowledgement&&['saved','dirty'].includes(s?.status))message='Save confirmed for the submitted draft. Local changes still need review.';
 else if(conflict)message=`Someone saved a newer ${name}, so close and reopen to see it.`;
 else if(entry?.recoveryNeedsSave&&!issue)message='Reviewed draft ready to save.';
 else if(issue==='source-not-materialized')message='Review the existing schedule facts before saving.';
 else if(issue==='source-status-forbidden')message='Recovering this draft requires permission to check whether it was published.';
 else if(issue==='source-status-unavailable')message='Could not check whether this draft was published. Reload the draft to try again.';
 else if(issue?.startsWith('source-'))message='The existing schedule facts need another review. No save was attempted.';
 else if(issue==='pending-editor-controls'||issue==='pending-choices')message='Finish or cancel the open form before saving.';
 else if(issue)message=entry?.loadAccepted?'Save not completed. Your changes are still here.':'Draft not loaded. Your changes are still here.';
 else if(pending)message='Finish or cancel the open form to save it.';
 else if(dirty)message='Saving your changes.';
 else if(s?.status==='absent')message=`Nothing saved for ${name} yet.`;
 else if(s?.status==='saved'&&!entry.awaitingAcknowledgement)message=savedAt?`Saved ${savedClock(savedAt)}`:`${name} saved.`;
 else if(s?.status==='ready')message='Draft loaded for this month.';
 const otherPending=snapshot?.months?.some(e=>e.month!==month&&(['save','retry'].includes(e.operation)||e.awaitingAcknowledgement||e.controller.status==='uncertain'))===true;
 if(otherPending)message+=' Another month has a save that needs review.';
 const active=snapshot?.active===true,blocked=busy||pending||uncertain||conflict||Boolean(entry?.awaitingAcknowledgement);
 return Object.freeze({message,month,phase:s?.status||'idle',revision:s?.draftRev??null,
  canLoad:active&&!entry?.loadAccepted&&!blocked&&!dirty,
  canSave:active&&entry?.loadAccepted===true&&!blocked&&(dirty||entry?.recoveryNeedsSave||s?.status==='absent'),
  canRetry:active&&uncertain&&!busy&&entry?.awaitingAcknowledgement===true,
  recoverable:entry?.recoverable===true,recoveryNeedsSave:entry?.recoveryNeedsSave===true,
  canReview:active&&(entry?.loadAccepted===true||entry?.recoverable===true)&&!blocked,busy,pending,dirty,issue,
  incompleteImport:Object.values(s?.draft?.overrides||{}).some(record=>record?.shifts?.some(shift=>shift.source?.kind==='CSV incomplete draft')),
  active,loaded:entry?.loadAccepted===true,blocked});
}

export function manualDraftFetch(fetchImpl=fetch){
 return (url,init)=>{
  if(url!=='/api/scheduler'||init.method!=='POST')throw Error('Invalid draft route.');
  const r=JSON.parse(init.body);let command;
  if(r.op==='read'&&r.input?.kind==='draft')command={action:'load',storeId:r.storeId,month:r.month};
  else if(r.op==='save')command={action:'save',storeId:r.storeId,month:r.month,requestId:r.requestId,draft:r.input.draft,baseRev:r.input.baseRev};
  else throw Error('Invalid draft action.');
  return fetchImpl('/api/scheduler-manual',{...init,mode:'same-origin',body:JSON.stringify(command)});
 };
}
