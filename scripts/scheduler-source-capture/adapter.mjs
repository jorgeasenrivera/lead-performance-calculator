import {excludedFromSchedule,weeklyCapMinutes} from '../scheduler-performance/staffing-policy.mjs';
// Injected trusted capture port only. No environment, driver, route or live grants.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {originalC113 as c113} from '../../api/_scheduler-c113.mjs';
import {INPUT_BINDING_VERSION,CONTEXT_CAPABILITY} from '../../api/_scheduler-contract.mjs';
import {createLegacyScheduleResolver,monthPeople} from '../../src/scheduler-editor-adapter.mjs';
import {storeKey} from '../../api/_store-keys.mjs';
import * as review from '../scheduler-delivery-local/provider/scripts/scheduler-performance/month-review-provenance.mjs';
import {preparePublication} from '../scheduler-delivery-relational/context.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const fail=code=>{throw Object.assign(new Error(code),{code});};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export function assembleSource(raw,{explicitManual=false,staffingApproval}={}){
 const copied=c113.plainSnapshot(raw,{maxDepth:24});if(!copied.ok)fail('SOURCE_INPUTS_INVALID');
 const x=copied.value,scope=x.scope;
 if(x.version!=='scheduler-source-snapshot/1'||!c113.validStoreId(scope?.storeId)||!c113.validMonth(scope?.month)||!Number.isSafeInteger(x.epoch)||x.epoch<1)fail('SOURCE_INPUTS_INVALID');
 const supplement=x.supplement;if(!supplement)fail('SOURCE_INPUTS_MISSING');
 if(!exact(supplement,['version','baseStore','teamState','months'])||supplement.version!=='scheduler-source-inputs/1')fail('SOURCE_INPUTS_INVALID');
 const source=x.rows?.[storeKey(scope.storeId)];if(!source||!Array.isArray(source.roster))fail('SOURCE_INPUTS_MISSING');
 if(Object.hasOwn(source,'__storeId')&&source.__storeId!==scope.storeId)fail('SOURCE_INPUTS_INVALID');
 const data=structuredClone(source),span=review.reviewSpan(scope.month);
 const peopleFor=monthPeople(data);
 const identities=people=>people.map(p=>({id:p.id,name:p.name,hiredAt:p.hiredAt??null,departedAt:p.departedAt??null})).sort((a,b)=>a.id.localeCompare(b.id));
 if(!Array.isArray(supplement.baseStore?.people)||!isDeepStrictEqual(identities(supplement.baseStore.people),identities(peopleFor(scope.month))))fail('SOURCE_ROSTER_MISMATCH');
 const head=x.heads?.[scope.month];if(!head?.draft_rev)fail('SOURCE_DRAFT_MISSING');
 const complete=(store,month)=>{if(!Array.isArray(store?.rules)||!store.rules.length||store.timezone!=='America/New_York'||!Array.isArray(store.people)||store.people.some(p=>!excludedFromSchedule(p,month+'-01')&&(!Array.isArray(p.off)||![p.start,p.end].every(Number.isFinite)||weeklyCapMinutes(p)===null)))fail('SOURCE_INPUTS_INCOMPLETE');};
 complete(supplement.baseStore,scope.month);
 const text=(month,kind,rev)=>{if(!rev)return null;const found=x.versions.filter(v=>v.month===month&&v.kind===kind&&v.rev===rev&&v.store_id===scope.storeId);if(found.length!==1)fail('SOURCE_INPUTS_INVALID');return found[0].version_text;};
 const months={};
 for(const month of span.months){const rev=x.heads[month]?.draft_rev||0;if(!rev)continue;
  const decoded=c113.deserializeVersion(text(month,'draft',rev),{storeId:scope.storeId,month,kind:'draft',rev});if(!decoded.ok)fail('SOURCE_INPUTS_INVALID');complete(decoded.draft.store,month);
  if(!isDeepStrictEqual(identities(decoded.draft.store.people),identities(peopleFor(month))))fail('SOURCE_ROSTER_MISMATCH');
  const extra=supplement.months?.[month];
  if(!exact(extra,['history','planningPolicy'])||!Array.isArray(extra.history))fail('SOURCE_INPUTS_MISSING');
  months[month]={store:{...decoded.draft.store,id:scope.storeId,history:extra.history,planningPolicy:extra.planningPolicy},overrides:decoded.draft.overrides};
 }
 if(span.months.some(month=>!months[month]))fail('SOURCE_INPUTS_MISSING');
 if(!Object.hasOwn(supplement.baseStore,'planningPolicy')||!Array.isArray(supplement.baseStore.history))fail('SOURCE_INPUTS_MISSING');
 const base=Object.fromEntries(span.days.map(day=>[day,null]));
 if(!explicitManual){
  // Planned legacy Off is the only legacy scheduling fact. Attendance and
  // presentAnyway cannot supply working intervals or undo planned absences.
  for(const month of span.months){
   const resolver=createLegacyScheduleResolver({stores:[{id:scope.storeId,people:peopleFor(month)}],snapshots:[{storeId:scope.storeId,revision:x.epoch,data:{...data,__storeId:scope.storeId}}],startDate:span.from,endDate:span.to});
   const report=resolver.report().stores[0];
   if(report.blocked||report.blockedDates.some(day=>day.startsWith(month+'-')&&span.days.includes(day)))fail('SOURCE_INPUTS_INVALID');
   for(const day of span.days.filter(day=>day.startsWith(month+'-'))){
    const record=resolver.explicitAssignmentForDay(day,0)?.record??null;
    if(record?.off.length&&!Object.hasOwn(months[month].overrides,day))fail('SOURCE_MATERIALIZATION_REQUIRED');
    base[day]=record;
   }
  }
 }
 if(staffingApproval && (staffingApproval.draftRev!==head.draft_rev || staffingApproval.sourceEpoch!==x.epoch))fail('SOURCE_CONFLICT');
 const input={definition:'month-review/1',scope,baseStore:supplement.baseStore,teamState:supplement.teamState,months,base,
  ...(staffingApproval?{staffingApproval}:{})};
 let reviewed;try{reviewed=review.reviewMonth(input,{sha256:hash});}catch{fail('SOURCE_INPUTS_INVALID');}
 if(reviewed.openIssues!==0){
  const shortfalls=reviewed.shortfalls;
  if(!staffingApproval && shortfalls?.length && shortfalls.length===reviewed.openIssues && shortfalls.length<=200)
   throw Object.assign(new Error('SOURCE_STAFFING_REVIEW'),{code:'SOURCE_STAFFING_REVIEW',shortfalls,draftRev:head.draft_rev,sourceEpoch:x.epoch});
  fail('SOURCE_REVIEW_ISSUES');
 }
 const calendar=c113.adjacentMonths(scope.month),adjacent=Object.fromEntries(['prev','next'].map(side=>[side,calendar[side]===null?null:x.heads[calendar[side]]?.draft_rev||0]));
 const snapshot={scope,head:{draftRev:head.draft_rev,publishedRev:head.published_rev},draftText:text(scope.month,'draft',head.draft_rev),publishedText:text(scope.month,'published',head.published_rev),prevAuditHash:head.last_audit_hash,auditRevision:head.audit_revision,adjacentNow:adjacent,neighborDraftTexts:Object.fromEntries(['prev','next'].map(side=>[side,text(calendar[side],'draft',adjacent[side])])),reviewInput:input,
 reviewBinding:{version:INPUT_BINDING_VERSION,scope,inputVersion:{id:'source-generation:'+scope.storeId,revision:x.epoch},inputDigest:reviewed.inputDigest,draftRev:head.draft_rev,publishedRev:head.published_rev,adjacent,sources:Object.fromEntries(['baseStore','teamState','baseAssignments','history','planningPolicy'].map(k=>[k,{id:'source-generation:'+scope.storeId+':'+k,revision:x.epoch}]))}};
 return {raw:x,snapshot,review: {definition:reviewed.definition,digest:reviewed.digest}};
}
export function createSourceCapture({enabled=false,port,assemble=assembleSource}={}){
 if(enabled!==true||typeof port?.snapshot!=='function'||typeof port?.register!=='function')fail('CAPTURE_DISABLED');
 return Object.freeze({async capture({scope,actor,now,requestId,staffingApproval}){
  if(!c113.validStoreId(scope?.storeId)||!c113.validMonth(scope?.month))fail('SOURCE_INPUTS_INVALID');
  const assembled=assemble(await port.snapshot(scope),staffingApproval?{staffingApproval:{...staffingApproval,actorId:actor.id}}:undefined);
  if(!isDeepStrictEqual(assembled.raw.scope,scope))fail('SOURCE_INPUTS_INVALID');
  const txid='capture:'+hash(review.canonicalJson(assembled.raw));
  assembled.snapshot.contextTransaction={id:txid,capabilities:{[CONTEXT_CAPABILITY]:true},register:async({bindingDigest})=>{
   if(!isDeepStrictEqual(await port.snapshot(scope),assembled.raw))fail('SOURCE_CONFLICT');
   return {registered:true,transactionId:txid,bindingDigest};
  }};
  const prepared=await preparePublication({request:{op:'publish',...scope,requestId,input:{draftRev:assembled.snapshot.head.draftRev,review:assembled.review}},actor,now,snapshot:assembled.snapshot,sourceEpoch:assembled.raw.epoch});
  const id=await port.register(assembled.raw,prepared.contextText);if(id!==prepared.contextId)fail('SOURCE_CONFLICT');
  return prepared;
 }});
}
