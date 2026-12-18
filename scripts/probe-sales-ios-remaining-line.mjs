import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SourceTextModule, SyntheticModule, createContext } from "node:vm";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
const repo=process.cwd(), config={stores:[{id:"sage-demo",rooms:{floor:true,line:true}}]};
const store="sage-demo", date="2026-12-18", id="jules", person={id,label:"Jules Demo",status:"waiting"};
const floor={line:[person]}, phone={line:[person]}, empty={line:[]};
const deliveries=[];
let other=floor;
let platform="ios", failOther=false;
const fixtureDb=()=>({from(table){return {
  select(){return this},eq(){return this},
  maybeSingle:async()=> table!=="app_data" && failOther ? {data:null,error:{message:"fixture read failed"}} : {data:table==="app_data"?{value:config}:{data:other}},
  in:async()=>({data:[{id:"fixture",person_id:id,platform,activity_token:"absent-device",fcm_token:"absent-android"}]}),
}}});
const env={...process.env,QUEUE_HOOK_SECRET:"fixture-only",SUPABASE_SERVICE_ROLE_KEY:"fixture-only"};
const context=createContext({process:{env},console});
async function compile(path){
  const code=readFileSync(path,"utf8");
  const module=new SourceTextModule(code,{context});
  await module.link(async dependency=>{
    const real=dependency.startsWith(".")?await import(pathToFileURL(join(repo,"api",dependency))):{};
    const bindings=dependency==="@supabase/supabase-js"?{createClient:fixtureDb}:{...real};
    if(dependency==="./_push-apns.mjs")bindings.sendApns=async r=>{deliveries.push(r.payload.aps);return {ok:true};};
    if(dependency==="./_push-fcm.mjs")bindings.sendFcm=async r=>{deliveries.push(r.message.message.data);return {ok:true};};
    return new SyntheticModule(Object.keys(bindings),function(){for(const [k,v] of Object.entries(bindings))this.setExport(k,v);},{context});
  });
  await module.evaluate();
  return module.namespace.default;
}
async function change(handler,table,before,after,sent=1){
  let report;
  await handler({method:"POST",headers:{"x-lpc-secret":"fixture-only"},body:{table,
    old_record:{id:`${store}:${date}`,data:before},record:{id:`${store}:${date}`,data:after}}},
    {status(x){assert.equal(x,200);return this;},json(x){report=x;}});
  assert.equal(report.sent,sent);
  return deliveries.pop();
}
const next=await compile(join(repo,"api","queue-changed.mjs"));
const live=await change(next,"queue_public",phone,empty);
assert.equal(live.event,"update");
assert.ok(live["content-state"].floor);
assert.equal(live["content-state"].phone,null);
other=empty;
assert.equal((await change(next,"floor_public",floor,empty)).event,"end");
other=phone;
const reversed=await change(next,"floor_public",floor,empty);
assert.equal(reversed.event,"update");
assert.ok(reversed["content-state"].phone);
assert.equal(reversed["content-state"].floor,null);
failOther=true;
assert.equal(await change(next,"floor_public",floor,empty,0),undefined);
failOther=false;
config.stores[0].rooms.line=false;
assert.equal((await change(next,"floor_public",floor,empty)).event,"end");
config.stores[0].rooms.line=true;
platform="android"; other=floor;
const android = await change(next,"queue_public",phone,empty);
assert.equal(android.kind, "end");
console.log("Stubbed transport: either first exit updates iOS, final exit ends it, and Android retains its room-specific end.");
