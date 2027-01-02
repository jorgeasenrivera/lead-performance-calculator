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
