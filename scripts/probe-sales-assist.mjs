import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const engines = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = engines[process.env.FEEL_BROWSER === "webkit" ? "webkit" : "chromium"];
const url = process.env.FEEL_URL || "http://127.0.0.1:5617";
const evidence = process.env.PROBE_EVIDENCE_DIR || "/tmp/sage-assist-proof";
const mock = "http://127.0.0.1:5433";
assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/?$/);
await mkdir(evidence,{recursive:true});
const [{person_id:id}] = await (await fetch(mock + "/rest/v1/floor_people")).json();
assert.ok(id, "linked fictional salesperson");
const browser = await engine.launch(engine.name()==="webkit" ? {} : {
  ...(process.env.FEEL_CHROME ? { executablePath:process.env.FEEL_CHROME } : {}),
  args:["--no-sandbox","--no-proxy-server"],
});
const seeded = await (await fetch(mock + "/rest/v1/floor_public?store=eq.sage-demo&select=id")).json();
assert.equal(seeded.length, 1, "mock must have exactly one demo floor day");
const rowId = seeded[0].id;
assert.match(rowId, /^sage-demo:\d{4}-\d{2}-\d{2}$/);
const day = rowId.slice("sage-demo:".length);
const rowUrl = mock + "/rest/v1/floor_public?id=eq." + encodeURIComponent(rowId);
async function readFloor() {
  const [record] = await (await fetch(rowUrl)).json();
  assert.equal(record?.id,rowId);
  return record;
}
async function changeFloor(fn) {
  const row=await readFloor();
  const response=await fetch(rowUrl,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({
    data:fn(row.data),updated_at:new Date(Math.max(Date.now(),Date.parse(row.updated_at)+1)).toISOString(),
  })});
  assert.ok(response.ok);
}
const ownRequest=async()=>(await readFloor()).data.assists?.find(a=>a.byId===id&&!a.doneAt);
async function waitForOwnRequest() {
  for(let i=0;i<30;i++){const mine=await ownRequest();if(mine)return mine;await new Promise(r=>setTimeout(r,100));}
  assert.fail("the fictional report never recorded the request");
}
const guest = (row) => ({...row,assists:[],line:[...row.line.filter(x=>x.id!==id),
  {id,label:"Dev Demo",name:"Dev Demo",joinedAt:day + "T14:00:00Z",status:"customer",table:3}]});
try {
  for(const [width,kind] of [[320,"fly"],[390,"to"]]) {
    await changeFloor(guest);
    const c=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,
      serviceWorkers:"block",timezoneId:"America/New_York",reducedMotion:"reduce"});
    const p=await c.newPage(),errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.setDefaultTimeout(20000);
    await p.clock.setFixedTime(new Date(day + "T16:00:00Z"));
    await p.addInitScript(()=>localStorage.setItem("lpc:last-view","sage-demo"));
    await p.goto(url);
    await p.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
    await p.locator('input[type=password]').fill("x");
    await p.getByRole("button",{name:"Sign in",exact:true}).click();
    for(const name of ["Close the round-up","Back to work"]) await p.addLocatorHandler(p.getByRole("button",{name,exact:true}),x=>x.click());
    await p.getByRole("tab",{name:"Live Floor"}).click();
    const label=kind==="to"?"T.O.":"FlyBy";
    await p.locator(".fba-btn."+kind).click();
    const picker=p.locator(".fba-sheet.ask");
    const send=picker.getByRole("button",{name:kind==="to"?"Send the T.O.":"Send the FlyBy",exact:true});
    const colors=await send.evaluate(e=>[getComputedStyle(e).color,getComputedStyle(e).backgroundColor]);
    assert.deepEqual(colors,kind==="to"?["rgb(72, 44, 36)","rgb(241, 199, 163)"]:["rgb(27, 56, 44)","rgb(192, 227, 187)"]);
    await send.click();
    const receipt=p.locator('.fba-receipt[data-assist-kind="'+kind+'"]');
    await receipt.getByRole("status").filter({hasText:label+" requested"}).waitFor();
    assert.equal(await receipt.locator(".fba-cue-mark").evaluate(e=>getComputedStyle(e).animationName),"none");
    const mine=await waitForOwnRequest();
    assert.equal(mine.kind,kind);
    await picker.waitFor({state:"detached"});
    await p.screenshot({path:`${evidence}/${kind}-${width}-requested.png`});
    await receipt.getByRole("button",{name:"Never mind",exact:true}).click();
    const modal=p.getByRole("dialog",{name:`Cancel ${label} request?`});
    const keep=modal.getByRole("button",{name:"Keep request",exact:true});
    await keep.waitFor();
    await p.waitForFunction(()=>document.activeElement?.classList.contains("sales-room-confirm-back"));
    await p.screenshot({path:`${evidence}/${kind}-${width}-confirmation.png`});
    assert.equal((await ownRequest())?.id,mine.id,"opening the dialog cannot cancel");
    await keep.press("Escape");
    await modal.waitFor({state:"hidden"});
    assert.equal((await ownRequest())?.id,mine.id,"Escape cannot cancel");
    await receipt.getByRole("button",{name:"Never mind",exact:true}).click();
    if(kind==="to"){
      // A manager can claim it while the associate is deciding. The CAS must
      // see the claimed row, even if the UI hasn't yet received the poll.
      await changeFloor(row=>({...row,assists:row.assists.map(a=>a.id===mine.id?{...a,claimedBy:"Pat Demo",claimedAt:new Date().toISOString()}:a)}));
      const cancel=modal.getByRole("button",{name:"Cancel request",exact:true});
      if(await cancel.isVisible()) await cancel.click({timeout:2000}).catch(()=>{});
      await receipt.getByRole("status").filter({hasText:"Pat Demo is on the way"}).waitFor();
      assert.equal((await ownRequest())?.claimedBy,"Pat Demo");
      assert.ok(!(await ownRequest())?.cancelled);
      assert.equal(await receipt.getByRole("button",{name:"Never mind",exact:true}).count(),0);
    } else {
      await modal.getByRole("button",{name:"Cancel request",exact:true}).click();
      await receipt.waitFor({state:"hidden"});
      await p.waitForTimeout(900);
      assert.ok((await readFloor()).data.assists.find(a=>a.id===mine.id)?.cancelled);
    }
    const self=(await readFloor()).data.line.find(x=>x.id===id);
    assert.equal(self.status,"customer");assert.equal(self.table,3);
    assert.deepEqual(errors,[]);
    console.log(engine.name(), width, label, kind==="to"?"claim wins":"confirmed cancel", "PASS");
    await c.close();
  }
} finally {await browser.close();}
