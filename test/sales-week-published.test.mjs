import assert from "node:assert/strict";
import test from "node:test";
import { readOwnMonth } from "../src/scheduler-own-day.mjs";
import { keepWeekReply, weekPublishedRows } from "../src/sales-week-published.mjs";

const scope={storeId:"demo",accountId:"sam"};
const months=["2026-12","2027-01"];
const batch=Symbol();
const read = (month,status=200,revision=1,person=scope) => readOwnMonth({
  ...person,month,request:async body=>{
    assert.deepEqual(body,{action:"own",storeId:person.storeId,month});
    return {ok:status===200,status,body:{version:"scheduler-own/2", revision,
      days:revision ? [{date:month+"-02",status:"working",intervals:[[655,1135]]}] : []}};
  },
});
const start=()=>({scope,batch,refused:false,snapshots:{}});
const apply=(state,month,reply,extra={})=>keepWeekReply(state,{scope,batch,months,month,reply,...extra});

test("Week combines only requested published months, and outage keeps good rows",async()=>{
  let s=apply(start(),months[0],await read(months[0]));
  s=apply(s,months[1],await read(months[1],200,0));
  assert.equal(weekPublishedRows(s,scope,months).length,1);
  s=apply(s,months[1],await read(months[1]));
  s=apply(s,months[0],await read(months[0],503));
  assert.deepEqual(weekPublishedRows(s,scope,months).map(x=>[x.date,x.intervals[0]]),
    [["2026-12-02",[655,1135]],["2027-01-02",[655,1135]]]);
});

test("Either refusal clears both months and ignores other responses in that cycle",async()=>{
  let s=apply(start(),months[0],await read(months[0]));
  s=apply(s,months[1],await read(months[1],403));
  assert.equal(s.refused,true);
  assert.deepEqual(weekPublishedRows(s,scope,months),[]);
  assert.strictEqual(apply(s,months[0],await read(months[0])),s);
  const later=Symbol();
  let recovery={...s,batch:later,refused:false};
  assert.strictEqual(apply(recovery,months[1],await read(months[1])),recovery);
  recovery=apply(recovery,months[1],await read(months[1]),{batch:later});
  assert.equal(weekPublishedRows(recovery,scope,months).length,1);
});

test("Previous accounts, stores and request cycles cannot repopulate Week",async()=>{
  const s=start();
  const reply=await read(months[0],200,1,{...scope,accountId:"other"});
  assert.strictEqual(apply(s,months[0],reply),s);
  const filled=apply(s,months[0],await read(months[0]));
  assert.deepEqual(weekPublishedRows(filled,{...scope,storeId:"other"},months),[]);
  assert.strictEqual(apply(filled,months[0],await read(months[0]),{batch:Symbol()}),filled);
});

test("Historical Week inversion removes only the exact reviewed overlay", async () => {
  const { readFileSync } = await import("node:fs");
  const { createHash } = await import("node:crypto");
  const { salesTimedWeekPreviewInput } = await import("../scripts/scheduler-performance/sales-timed-week-preview-input.mjs");
  const current=readFileSync(new URL("../src/LeadPerformanceCalculator.jsx",import.meta.url),"utf8");
  const historical=salesTimedWeekPreviewInput(current);
  assert(!historical.includes("watchMonthSpread"));
  assert.equal(createHash("sha256").update(historical).digest("hex"),"42b1c7878bd72dd6110ed65b2682fed0642cdaacde870967f5db0f373b96baf2");
  const changed=current + "\n// unrelated edit\n";
  assert.equal(salesTimedWeekPreviewInput(changed),changed);
});
