import test from 'node:test';
import assert from 'node:assert/strict';
import {createOwnClosingVideoRoute} from '../api/own-closing-video.mjs';
import {BOARD_STAT_FIELDS} from '../api/_store-keys.mjs';

const A={id:'p1',name:'Example A',roleId:'sales'};
const B={id:'p2',name:'Example B',roleId:'sales'};
const store='fictitious', month='2026-12';
const routeUrl='/api/own-closing-video?storeId=fictitious&month=2026-12';
function fixture({enabled=true, active=true, authId='linked', link=true, moved=false, wrongDataStore=false}={}) {
  const calls=[];
  const makeClient=()=>{
    calls.push('client');
    return {
      auth:{getUser:async(token)=> {calls.push('auth');return token==='fictional' ? {data:{user:{id:authId}}} : {error:{message:'bad token'}};}},
      from(table){
        calls.push(table);let selection;const pairs={};
        return {
          select(fields){selection=fields;return this;},
          eq(k,v){pairs[k]=v;return this;},
          async maybeSingle(){
            if(table==='profiles'){ assert.equal(selection,'role,active,pending,wants');assert.equal(pairs.id,authId);return {data:{active,role:'associate',wants:'associate',pending:false}}; }
            if(table==='floor_people'){
              assert.equal(selection,'user_id,store,person_id'); assert.equal(pairs.user_id,authId);
              return {data:link&&pairs.store===store&&authId==='linked'?{user_id:authId,store,person_id:moved&&calls.filter(x=>x==='floor_people').length>1?B.id:A.id}:null};
            }
            if(table==='app_data'&&pairs.key==='lpc:store:fictitious:v2') return {data:{value:{
              __storeId:wrongDataStore?'not-fictitious':store,
              roster:[A,B],months:{[month]:{stats:{'example a':{opps:12,bhVideoPct:0,engagedVideoPct:.4,unknownPrivate:'hidden'},'example b':{bhVideoPct:.999}}}},
            }}};
            if(table==='app_data'&&pairs.key==='lpc:config:v2') return {data:{value:{standards:{[store]:{sales:{tiers:[{cap:60,requirements:[{metric:'engagedVideoPct',min:45},{metric:'notAVideoMetric',min:50}]}]}}}}}};
            throw new Error('Unexpected table/filter');
          }
        };
      }
    };
  };
  const handle=createOwnClosingVideoRoute({enabled:()=>enabled,makeClient,clock:()=>new Date('2026-12-14T04:00:00Z')});
  async function ask(url=routeUrl,authorization='Bearer fictional',method='GET') {
    const reply={ headers:{} };
    await handle({url,method,headers:{authorization}}, {
      setHeader(k,v){reply.headers[k]=v;}, status(n){reply.status=n;return this;},json(body){reply.body=body;return this;},
    });
    return reply;
  }
  return {ask,calls};
}

test('off by default, with no service client or auth reads', async()=>{
  const {ask,calls}=fixture({enabled:false});
  assert.equal((await ask()).status,404);
  assert.deepEqual(calls,[]);
});
test('rejects writes and unsigned calls without using service client',async()=>{
  const {ask,calls}=fixture();
  assert.equal((await ask(routeUrl,'Bearer fictional','POST')).status,405);
  assert.equal((await ask(routeUrl,'')).status,401);
  assert.deepEqual(calls,[]);
});
test('auth failure and scope mismatches never read store data',async()=>{
  const f=fixture();
  assert.equal((await f.ask(routeUrl,'Bearer unverified')).status,401);
  assert.equal((await f.ask(routeUrl.replace(store,'other'))).status,403);
  assert.equal((await f.ask(routeUrl+'&personId=p2')).status,400);
  assert.equal((await f.ask(routeUrl+'&storeId=other')).status,400);
  assert.equal((await f.ask(routeUrl.replace(month,'2026-11'))).status,400);
  assert.ok(!f.calls.includes('app_data'));
});
test('inactive, wrong store snapshot, unlinked and relinked actors denied',async()=>{
  for(const [options,status] of [[{active:false},403],[{wrongDataStore:true},403],[{link:false},403],[{authId:'different'},403],[{moved:true},409]]){
    assert.equal((await fixture(options).ask()).status,status);
  }
});
test('own exact projection incl true zero, no other associate, no shared caching',async()=>{
  const r=await fixture().ask();
  assert.equal(r.status,200);
  assert.deepEqual(r.headers,{'Cache-Control':'private, no-store',Vary:'Authorization'});
  assert.deepEqual(r.body,{storeId:store,associateId:A.id,month,
    rates:{bhVideoPct:0,engagedVideoPct:.4,apptVideoDayPct:null},
    goals:{bhVideoPct:null,engagedVideoPct:45,apptVideoDayPct:null},
  });
  assert.ok(['bhVideoPct','engagedVideoPct','apptVideoDayPct'].every(k=>!BOARD_STAT_FIELDS.includes(k)));
});
