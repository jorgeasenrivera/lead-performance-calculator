import test from 'node:test';
import assert from 'node:assert/strict';
import { badgeEndpoint } from '../api/_sales-badge-gateway.mjs';

test('shared badge endpoint defaults off and refuses client identity before querying', async () => {
  const actor='00000000-0000-4000-8000-000000000001';
  const operationId='00000000-0000-4000-8000-000000000002';
  const sent=[];
  const endpoint=badgeEndpoint({
    enabled:true,
    verifyUser:async token=>token==='fictional'?{id:actor}:null,
    query:async (sql,args)=>{sent.push({sql,args});return {rows:[{result:{status:'saved'}}]};},
  });
  const input={operationId,revision:0,color:'Blue',icon:'Bolt'};
  const post=(body,token='fictional')=>new Request('https://example.test/api/sales-badges?store=one',{
    method:'POST',headers:{authorization:'Bearer '+token},body:JSON.stringify(body),
  });
  assert.equal((await badgeEndpoint()(post(input))).status,404);
  assert.equal((await endpoint(post({...input,accountId:actor}))).status,400);
  assert.equal((await endpoint(post(input,'invalid'))).status,401);
  assert.equal(sent.length,0);
  const result=await endpoint(post(input));
  assert.equal(result.status,200);
  assert.equal(result.headers.get('Cache-Control'),'private, no-store');
  assert.deepEqual(sent[0].args,[actor,'one',operationId,0,'Blue','Bolt']);
});

test('initialization uses verified creation date and fails closed for legacy or spoofed dates', async () => {
  const actor='00000000-0000-4000-8000-000000000001';
  let date='2025-01-01T00:00:00Z';
  let input;
  const endpoint=badgeEndpoint({
    enabled:true,rolloutCutoff:'2025-01-02T00:00:00Z',
    verifyUser:async()=>({id:actor,created_at:date,user_metadata:{created_at:'2025-01-03T00:00:00Z'}}),
    query:async (sql,args)=>{input={sql,args};return {rows:[{result:{status:'initialized',own:{color:'Blue',icon:'Bolt',revision:1}}}]};},
  });
  const init=(extra={})=>new Request('https://example.test/api/sales-badges?store=one',{
    method:'POST',headers:{authorization:'Bearer fictional'},body:JSON.stringify({action:'initialize',...extra}),
  });
  assert.equal((await endpoint(init({created_at:'2025-01-03T00:00:00Z'}))).status,400);
  for (date of ['2025-01-01T00:00:00Z',undefined,'invalid']) assert.equal((await endpoint(init())).status,403);
  assert.equal(input,undefined);
  date='2025-01-02T00:00:00Z';
  assert.equal((await endpoint(init())).status,200);
  assert.match(input.sql,/badge_private\.initialize/);
  assert.deepEqual(input.args.slice(0,2),[actor,'one']);
  assert.ok(['Bolt','Comet','Rocket','Dice','Roadster','Headset','UFO','Flag'].includes(input.args[3]));
});
