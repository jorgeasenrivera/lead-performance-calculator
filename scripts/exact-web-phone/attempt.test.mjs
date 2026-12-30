import test from "node:test";
import assert from "node:assert/strict";
import { makePhoneAttempt } from "./attempt.mjs";

const offer = {state:"offered",store:"fixture",day:"2027-01-04",desk:"1",offerId:"revision",
  offeredAt:"2027-01-04T15:00:00.000Z",until:"2027-01-04T15:03:00.000Z"};
const ack = {...offer,state:"accepted",operationId:"attempt",acceptedAt:"2027-01-04T15:01:00.000Z"};
const make = (postOnce,isCurrent=()=>true) => makePhoneAttempt({offer,postOnce,sameSession:isCurrent,liveOffer:()=>true,uuid:()=>"attempt"});

test("Cancel never sends. Two taps send once. An account switch discards delayed success.",async()=>{
  let count=0, finish, current=true;
  const post=()=>{count++;return new Promise(r=>finish=r)};
  const cancelled=make(post);
  assert.equal(cancelled.cancel().state,"cancelled");
  assert.equal((await cancelled.confirm()).state,"ignored");
  assert.equal(count,0);
  const attempt=make(post,()=>current);
  const pending=attempt.confirm();
  assert.equal((await attempt.confirm()).state,"ignored");
  assert.equal(count,1);
  current=false;finish(ack);
  assert.equal((await pending).state,"ignored");
});
test("Lost transport only allows a read-only check and one matching acknowledgement",async()=>{
  const actions=[];
  const attempt=make(async b=>{
    actions.push(b.action);
    if(actions.length===1) throw Error("lost");
    return ack;
  });
  assert.equal((await attempt.confirm()).state,"unknown");
  assert.equal((await attempt.confirm()).state,"ignored");
  assert.deepEqual(await attempt.checkReceipt(),{state:"accepted",desk:"1"});
  assert.equal((await attempt.checkReceipt()).state,"ignored");
  assert.deepEqual(actions,["accept-phone-offer","phone-offer-receipt"]);
});
test("Changed desk, store, day, timestamps, operation, revision or an expired acknowledgement never confirms",async()=>{
  for(const field of ["desk","store","day","offeredAt","until","operationId","offerId","acceptedAt"]) {
    const attempt=make(async()=>({...ack,[field]:offer.until+"1"}));
    assert.equal((await attempt.confirm()).state,"unknown");
  }
});
test("only pre-confirm requires a live offer, receipt retains operation and scope after consumption",async()=>{
  let live=false, session=true;
  const sent=[];
  const start=()=>makePhoneAttempt({offer,uuid:()=>"attempt",sameSession:()=>session,
    liveOffer:()=>live,postOnce:async body=>{
      sent.push(body);
      if(sent.length===1){live=false; throw Error("lost");}
      return ack;
    }});
  const stale=start();
  assert.equal((await stale.confirm()).state,"ignored");
  assert.equal(sent.length,0);
  live=true;
  assert.equal((await stale.confirm()).state,"ignored");
  const attempt=start();
  assert.equal((await attempt.confirm()).state,"unknown");
  assert.equal((await attempt.confirm()).state,"ignored");
  assert.equal((await attempt.checkReceipt()).state,"accepted");
  assert.deepEqual(sent[1],{...sent[0],action:"phone-offer-receipt"});
  assert.equal(sent.length,2);
});
test("receipt recovery closes permanently on session change, even if original account returns",async()=>{
  let session=true,calls=0;
  const attempt=make(async()=>{calls++;throw Error("lost")},()=>session);
  assert.equal((await attempt.confirm()).state,"unknown");
  session=false;
  assert.equal((await attempt.checkReceipt()).state,"ignored");
  session=true;
  assert.equal((await attempt.checkReceipt()).state,"ignored");
  assert.equal(calls,1);
});
