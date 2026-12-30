// Apply the proposed insertion in memory to the pinned Manager effect. No
// file write, network call, or API entry. Execute only the hook's roll effect.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { roomsOf } from "../../api/_rooms.mjs";
import { rollOffers } from "../../api/_stations.mjs";
import { TEST_ID } from "../../api/_store-keys.mjs";

const read = path => readFileSync(new URL(path,import.meta.url),"utf8");
const manager = read("../../src/Manager.jsx");
const diff = read("Manager.proposed.diff").split("\n").slice(3).filter(Boolean);
const before = diff.filter(line=>line[0]!=="+").map(l=>l.slice(1)).join("\n");
const after = diff.filter(line=>line[0]!=="-").map(l=>l.slice(1)).join("\n");
assert.equal(manager.split(before).length,2);
const patched=manager.replace(before,()=>after);
const start=patched.indexOf("  useEffect(() => {",patched.indexOf("const rolling = useRef(false);",patched.indexOf("function useStationRoom(")));
const end=patched.indexOf(" // eslint-disable-line",start);
const effect=patched.slice(start,end);
assert.ok(effect.includes("roll-phone-offers") && effect.includes("mutateQueueRow"));
export async function tick({config,mode="rotation",date,apiCall,loadQueueRow,demoStore,unmount=false}) {
  let fallback=0,calls=0,cleanup,display;
  const rolling={current:false};
  const args={demoStore,config,mode,date,store:config.stores[0],tick:0,rolling,busy:null,
    roomsOf,rollOffers,TEST_ID,plan:config.stores[0].stationPlan,
    useEffect(fn){cleanup=fn();},
    async apiCall(path,input){
      calls++;
      assert.equal(path,"/api/roll-phone-offers");
      assert.equal(input.method,"POST");
      return apiCall(input.body);
    },
    loadQueueRow,
    onRow(row){display=row;},
    mutateQueueRow(){fallback++;},
  };
  new Function(...Object.keys(args),effect.replace("import.meta.env.VITE_PHONE_DEMO_STORE","demoStore"))(...Object.values(args));
  if(unmount) cleanup?.();
  for(let n=0;rolling.current && n<500;n++) await sleep(10);
  assert.equal(rolling.current,false);
  cleanup?.();
  return {display,fallback,calls};
}
