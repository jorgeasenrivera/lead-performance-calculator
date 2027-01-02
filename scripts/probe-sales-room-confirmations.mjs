import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const engines = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = engines[process.env.FEEL_BROWSER === "webkit" ? "webkit" : "chromium"];
const url = process.env.FEEL_URL || "http://127.0.0.1:5617";
const evidence = process.env.PROBE_EVIDENCE_DIR || "/tmp/sage-room-confirmations";
const mock = "http://127.0.0.1:5433";
assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/?$/);
await mkdir(evidence,{recursive:true});
const [identity] = await (await fetch(mock + "/rest/v1/floor_people")).json();
assert.ok(identity.person_id, "fixture must be the linked fictional salesperson");
const id=identity.person_id;
const b = await engine.launch(engine.name()==="webkit" ? {} : {
  ...(process.env.FEEL_CHROME ? { executablePath:process.env.FEEL_CHROME } : {}),
  args:["--no-sandbox","--no-proxy-server"],
});
const mutations = r=>["PATCH","POST","PUT","DELETE"].includes(r.method()) && /\/rest\/v1\/(floor_public|queue_public)(?:\?|$)/.test(r.url());
try {
for(const [width, state] of [[320,"waiting"],[390,"guest"],[390,"waiting"]]) {
  const c = await b.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block",timezoneId:"America/New_York",reducedMotion:"reduce"});
  let floorWritten = false;
  await c.route("**/rest/v1/floor_public?**", async r=>{
    if(mutations(r.request())) { floorWritten=true; return r.continue(); }
    if(floorWritten) return r.continue();
    const res=await r.fetch(), body=await res.json();
    const fix=x=>x?.data?.line ? {...x,data:{...x.data,line:[
      {id:"demo-ahead",label:"Alex Demo",status:"waiting",joinedAt:"2026-12-18T14:00:00Z"},
      ...x.data.line.filter(y=>y.id!==id),
      {...x.data.line[0],id,label:"Dev Okonjo",name:"Dev Okonjo",status:state==="guest"?"customer":"waiting"},
    ]}}:x;
    await r.fulfill({response:res,json:Array.isArray(body)?body.map(fix):fix(body)});
  });
  const p=await c.newPage(), writes=[], errors=[];
  p.on("request",r=>{if(mutations(r)) writes.push(new URL(r.url()).pathname);});
  p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(16000);
  await p.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
  await p.addInitScript(() => {
    localStorage.setItem("lpc:last-view", "sage-demo");
    localStorage.setItem("lpcf:pref:mile", "0");
  });
  await p.goto(url);
  await p.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
  await p.locator('input[type=password]').fill("x");
  await p.getByRole("button",{name:"Sign in",exact:true}).click();
  for(const name of ["Close the round-up","Back to work"]) await p.addLocatorHandler(p.getByRole("button",{name,exact:true}),x=>x.click());
  await p.getByRole("tab",{name:"Live Floor"}).click();
  const floor=p.locator(".sf-pane-floor:not([inert])");
  const boxFits=async dialog=>{
    const d=await dialog.boundingBox();
    assert.ok(d.x>=0&&d.x+d.width<=width+1&&Math.abs(d.y+d.height/2-422)<3);
    assert.equal(await dialog.getAttribute("aria-modal"),"true");
    const confirm = dialog.locator(".sales-room-confirm-go");
    const back = dialog.getByRole("button",{name:"Go back"});
    await p.waitForFunction(()=>document.activeElement?.classList.contains("sales-room-confirm-back"));
    await back.press("Tab");
    assert.equal(await confirm.evaluate(el=>el===document.activeElement),true);
    await confirm.press("Shift+Tab");
    assert.equal(await back.evaluate(el=>el===document.activeElement),true);
  };
  if(state==="guest"){
    await floor.getByRole("button",{name:"Guest left",exact:true}).waitFor();
    assert.equal(await floor.getByRole("button",{name:"Home",exact:true}).count(),0);
    assert.equal(await floor.getByText(/Swing by, meet my guest|I need help now/).count(),0);
  }else{
    for(const [control,title,action] of [["Lunch","Going to lunch?","Confirm lunch"],["Away","Stepping away?","Confirm away"]]){
      const k=floor.getByRole("radio",{name:control,exact:true}), before=writes.length;
      await k.click();
      const d=p.getByRole("dialog",{name:title});
      await d.waitFor();await boxFits(d);
      assert.equal(await k.getAttribute("aria-checked"),"false");
      assert.equal(writes.length,before);
      await d.getByRole("button",{name:"Go back"}).click();
      await d.waitFor({state:"hidden"});
      assert.equal(writes.length,before);
      await k.click();
      await d.waitFor();
      if(width===390 && control==="Away"){
        const sameButton = await k.elementHandle();
        const save=p.waitForResponse(r=>mutations(r.request())&&r.url().includes("/rest/v1/floor_public"));
        await d.getByRole("button",{name:action,exact:true}).click();
        assert.ok((await save).ok());
        await p.getByText("Out of the line",{exact:true}).waitFor();
        assert.equal(await k.getAttribute("aria-checked"),"true");
        assert.ok(await sameButton.evaluate(e=>e.isConnected),"availability changes keep the segmented control mounted");
      }else{
        await p.keyboard.press("Escape");
        await d.waitFor({state:"hidden"});
        assert.equal(writes.length,before);
      }
    }
  }
  await p.getByRole("tab",{name:"Phone Line"}).click();
  const desk=p.getByRole("button",{name:"Leave the desk",exact:true});
  await desk.waitFor();
  const before=writes.length;
  const myDay = p.getByRole("button", {name:"My day",exact:true});
  await myDay.tap();
  const summary = p.getByRole("dialog", {name:"My day at the desk"});
  await summary.getByRole("button", {name:"Activity details"}).tap();
  const details = p.getByRole("dialog", {name:"My day",exact:true});
  const back = details.getByRole("button", {name:"Back to the line"});
  await back.waitFor();
  assert.ok(await back.evaluate(el => el === document.activeElement), "Details must initially own focus");
  const frame = await details.locator(".sf-day-root").boundingBox();
  assert.ok(Math.abs(frame.x) < 2 && Math.abs(frame.y) < 2 &&
    Math.abs(frame.width - width) < 2 && Math.abs(frame.height - 844) < 2);
  await p.screenshot({path:`${evidence}/phone-details-${width}-${state}.png`});
  for (let i=0;i<8;i++) {
    await p.keyboard.press("Tab");
    assert.ok(await details.evaluate(el => el.contains(document.activeElement) || document.activeElement === document.body));
    assert.equal(await p.locator(".ar-dock :focus, .ar-bar :focus").count(),0);
  }
  await back.tap();
  assert.ok(await myDay.evaluate(el => el === document.activeElement), "Back restores My day focus");
  await p.keyboard.press("Enter");
  await summary.getByRole("button", {name:"Activity details"}).press("Enter");
  await back.waitFor();
  await p.keyboard.press("Escape");
  await details.waitFor({state:"detached"});
  assert.ok(await myDay.evaluate(el => el === document.activeElement), "Escape restores My day focus");
  assert.equal(writes.length,before);
  await desk.click();
  const d=p.getByRole("dialog",{name:"Leave this desk?"});
  await d.waitFor();await boxFits(d);
  assert.equal(writes.length,before);
  await p.screenshot({path:`${evidence}/sales-room-${engine.name()}-${width}-${state}.png`});
  await d.getByRole("button",{name:"Go back"}).click();
  await d.waitFor({state:"hidden"});
  assert.equal(writes.length,before);
  assert.match(await p.locator(".sfl-title").innerText(),/At desk/);
  if(width===390 && state==="waiting"){
    await desk.click();await d.waitFor();
    const save=p.waitForResponse(r=>mutations(r.request())&&r.url().includes("/rest/v1/queue_public"));
    await d.getByRole("button",{name:"Leave the desk"}).click();
    assert.ok((await save).ok());
    await desk.waitFor({state:"hidden"});
  }
  assert.deepEqual(errors,[]);
  console.log(engine.name(),width,state,"PASS room confirmation, cancellation, and existing action path");
  await c.close();
}
}finally{await b.close();}
