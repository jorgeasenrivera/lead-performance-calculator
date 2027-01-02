// Disabled public endpoint; injected composition is exercised only with fake data.
import {resolveSchedulerAuthority} from './_scheduler-authorization.mjs';
import {validStoreId,validMonth} from '../scripts/scheduler-performance/persistence/identity.mjs';
import {validShortfallApproval} from '../scripts/scheduler-performance/staffing-policy.mjs';
import {validDate} from '../scripts/scheduler-performance/shift-intervals.mjs';
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export function createManualSchedulerHandler({enabled=false,identity,draftHandler,publication,capture,grantFor,now}={}){
 if(enabled!==true||!identity?.verifyToken||!identity?.profileOf||typeof draftHandler!=='function'||!publication?.own||!publication?.publish||!publication?.status||!capture?.capture||typeof grantFor!=='function'||typeof now!=='function')throw Error('storage-not-configured');
 return async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST')return res.status(405).json({error:'method-not-allowed'});
  try{
   if(Object.keys(req.query||{}).length)return res.status(400).json({error:'invalid-request'});
   if(typeof req.body==='string'&&Buffer.byteLength(req.body)>1048576)return res.status(413).json({error:'request-too-large'});
   let r;try{r=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{return res.status(400).json({error:'invalid-request'});}
   if(Buffer.byteLength(JSON.stringify(r)||'')>1048576)return res.status(413).json({error:'request-too-large'});
   const keys={load:['action','storeId','month'],save:['action','storeId','month','draft','baseRev','requestId'],review:['action','storeId','month','requestId'],publish:['action','storeId','month','requestId','contextId'],own:['action','storeId','month'],status:['action','storeId','month'],outcome:['action','storeId','month','requestId']};
   if(r?.action==='review' && Object.hasOwn(r,'staffingApproval')){
    keys.review.push('staffingApproval');
    const approval=r.staffingApproval;
    if(!exact(approval,['draftRev','sourceEpoch','items'])||
        ![approval.draftRev,approval.sourceEpoch].every(value=>Number.isSafeInteger(value)&&value>0)||
        !Array.isArray(approval.items)||approval.items.length<1||approval.items.length>200||
        !approval.items.every(item=>validShortfallApproval(item,validDate)))return res.status(400).json({error:'invalid-request'});
   }
   if(!exact(r,keys[r?.action]||[])||!validStoreId(r.storeId)||!validMonth(r.month))return res.status(400).json({error:'invalid-request'});
   if(['save','review','publish','outcome'].includes(r.action)&&(typeof r.requestId!=='string'||!/^[A-Za-z0-9_-]{1,80}$/.test(r.requestId)))return res.status(400).json({error:'invalid-request'});
   const token=/^Bearer\x20([^\s]+)$/i.exec(req.headers?.authorization||'')?.[1];
   if(!token)return res.status(401).json({error:'unauthenticated'});
   const scope={storeId:r.storeId,month:r.month};
   if(r.action==='own')return res.status(200).json(await publication.own(token,scope));
   if(r.action==='status'||r.action==='outcome')return res.status(200).json(await publication.status(token,{...scope,requestId:r.action==='outcome'?r.requestId:null}));
   if(r.action==='publish')return res.status(200).json(await publication.publish(token,{...scope,contextId:r.contextId,requestId:r.requestId}));
   // Name the headers: on Node they are a getter on the request's prototype, so
   // spreading the request drops Authorization and every load and save was a 401.
   if(r.action==='load'||r.action==='save')return draftHandler({method:req.method,headers:req.headers,body:r.action==='load'?{op:'read',...scope,input:{kind:'draft'}}:{op:'save',...scope,requestId:r.requestId,input:{baseRev:r.baseRev,draft:r.draft}}},res);
   const actor=await identity.verifyToken(token);if(!actor)return res.status(401).json({error:'unauthenticated'});
   await resolveSchedulerAuthority({actor,request:{op:'publish',...scope,input:{}},profile:await identity.profileOf(actor.id),grantFor});
   let prepared, reviewRequired;
   try {
    prepared=await capture.capture({scope,actor,now:now(),requestId:r.requestId,...(r.staffingApproval?{staffingApproval:r.staffingApproval}:{})});
   } catch (error) {
    if(error?.code!=='SOURCE_STAFFING_REVIEW')throw error;
    reviewRequired=error;
   }
   // Recheck before returning either the captured plan or person-specific shortfalls.
   const current=await identity.verifyToken(token);if(current?.id!==actor.id)return res.status(401).json({error:'unauthenticated'});
   await resolveSchedulerAuthority({actor,request:{op:'publish',...scope,input:{}},profile:await identity.profileOf(actor.id),grantFor});
   if(reviewRequired)return res.status(422).json({error:'staffing-review',draftRev:reviewRequired.draftRev,sourceEpoch:reviewRequired.sourceEpoch,shortfalls:reviewRequired.shortfalls});
   return res.status(200).json({version:'scheduler-manual-review/1',contextId:prepared.contextId,draftRevision:prepared.context.expected.head.draftRev,days:prepared.context.projection.map(p=>({personId:p.personId,days:p.days}))});
  }catch(error){
   const code=error?.code;const known={forbidden:403,unauthenticated:401,conflict:409,'idempotency-conflict':409,'invalid-request':400};
   if(known[code])return res.status(known[code]).json({error:code});
   if(code==='SOURCE_CONFLICT')return res.status(409).json({error:'conflict'});
   if(typeof code==='string'&&/^(MANUAL_|SOURCE_)/.test(code)){
    // Names who and which days still need hours, so the manager can fix them all.
    const missing=Array.isArray(error.missing)?error.missing.filter(m=>exact(m,['personId','day'])&&typeof m.personId==='string'&&m.personId.length<=80&&/^\d{4}-\d{2}-\d{2}$/.test(m.day)).slice(0,200):[];
    // Or, with every hour in, which days are short of the store's minimum.
    const short=Array.isArray(error.short)?[...new Set(error.short.filter(d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)))].slice(0,62):[];
    return res.status(422).json(missing.length?{error:'review-incomplete',missing}:short.length?{error:'review-incomplete',short}:{error:'review-incomplete'});
   }
   // The code or error class only, never the message, which can carry a token
   // or a name. Without it a failed Publish left nothing in the runtime logs.
   console.error('scheduler-manual 503 '+(typeof code==='string'?code:error?.name||'error').slice(0,60));
   return res.status(503).json({error:'storage-unavailable'});
  }
 };
}
// Off everywhere except a Vercel preview that opts in to the staging project,
// or a production deployment that opts in to the live one with
// SCHEDULER_MANUAL_LIVE. Neither composition loads in the other's environment.
let staging,live;
export default async function handler(req,res){
 if(process.env.VERCEL_ENV==='preview'&&process.env.SCHEDULER_MANUAL_STAGING==='1'){
  try{staging||=(await import('./_scheduler-manual-staging.mjs')).createStagingManualHandler();}
  catch{staging=null;res.setHeader('Cache-Control','no-store');return res.status(503).json({error:'storage-not-configured'});}
  return staging(req,res);
 }
 if(process.env.VERCEL_ENV==='production'&&process.env.SCHEDULER_MANUAL_LIVE==='1'){
  try{live||=(await import('./_scheduler-manual-live.mjs')).createLiveManualHandler();}
  catch{live=null;res.setHeader('Cache-Control','no-store');return res.status(503).json({error:'storage-not-configured'});}
  return live(req,res);
 }
 res.setHeader('Cache-Control','no-store');return res.status(503).json({error:'storage-not-configured'});
}
