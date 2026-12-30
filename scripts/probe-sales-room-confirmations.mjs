import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { takeOffer } from "../api/_stations.mjs";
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
async function waitForFixture(signal, label) {
  let timeout;
  try {
    await Promise.race([signal, new Promise((_,reject) => {
      timeout = setTimeout(() => reject(new Error(label)), 16000);
    })]);
  } finally {
    clearTimeout(timeout);
  }
}
const mutations = r=>["PATCH","POST","PUT","DELETE"].includes(r.method()) && /\/rest\/v1\/(floor_public|queue_public)(?:\?|$)/.test(r.url());
try {
for(const [width, state] of [[320,"waiting"],[390,"guest"],[390,"waiting"],[390,"receipt"],[393,"phone-offer"]]) {
  const c = await b.newContext({viewport:{width,height:state==="phone-offer"?852:844},isMobile:true,hasTouch:true,serviceWorkers:"block",timezoneId:"America/New_York",reducedMotion:"reduce"});
  let floorWritten = false, receiptRow;
  const heldRead = Promise.withResolvers();
  const releaseRead = Promise.withResolvers();
  const heldAck = Promise.withResolvers();
  const releaseAck = Promise.withResolvers();
  const receipts = [];
  let holdHere = false;
  await c.route("**/rest/v1/floor_public?**", async r=>{
    if (state === "receipt") {
      const req = r.request();
      if (mutations(req)) {
        const patch = req.postDataJSON();
        const person = patch.data.line.find(entry => entry.id === id);
        const event = patch.data.history.at(-1);
        receipts.push({ status:person.status, statusAt:person.statusAt, event });
        receiptRow = { ...receiptRow, ...patch };
        if (holdHere && person.status === "waiting") {
          holdHere = false;
          heldAck.resolve();
          await releaseAck.promise;
        }
        return r.fulfill({ json:[{id:receiptRow.id}] });
      }
      const query = new URL(req.url()).searchParams;
      if (query.get("id")?.startsWith("eq.")) {
        if (!receiptRow) {
          const [seed] = await (await fetch(mock + "/rest/v1/floor_public")).json();
          const joinedAt = "2026-12-18T15:00:00.000Z";
          receiptRow = { ...seed, data:{...seed.data,line:[
            {id:"receipt-ahead",label:"Alex Demo",status:"waiting",joinedAt},
            {id,label:"Dev Okonjo",status:"away",awayReason:"away",joinedAt,statusAt:joinedAt},
          ]} };
        }
        if (holdHere && query.get("select") === "data,updated_at") {
          heldRead.resolve();
          await releaseRead.promise;
        }
        const selected = query.get("select").split(",");
        return r.fulfill({json:[Object.fromEntries(selected.map(key => [key,receiptRow[key]]))]});
      }
    }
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
  const [phoneSeed] = state === "phone-offer" ? await (await fetch(mock + "/rest/v1/queue_public")).json() : [];
  const fixtureDay = phoneSeed ? phoneSeed.id.split(":")[1] : "2026-12-18";
  const at = time => `${fixtureDay}T${time}.000Z`;
  await p.clock.setFixedTime(new Date(at("16:00:00")));
  await p.addInitScript(phoneOffer => {
    localStorage.setItem("lpc:last-view","sage-demo");
    if (phoneOffer) localStorage.setItem("lpcf:pref:mile","0");
  }, state === "phone-offer");
  await p.goto(url);
  await p.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
  await p.locator('input[type=password]').fill("x");
  await p.getByRole("button",{name:"Sign in",exact:true}).click();
  for(const name of ["Close the round-up","Back to work"]) await p.addLocatorHandler(p.getByRole("button",{name,exact:true}),x=>x.click());
  if (state === "phone-offer") {
    const seed = phoneSeed;
    assert.ok(seed?.id, "Phone fixture needs a current queue row");
    const person = { id, label:"Dev Okonjo" };
    const joinedAt = at("15:55:00");
    let data = { ...seed.data, stations:{}, offers:{}, sits:[], history:[],
      line:[{ ...person, status:"waiting", joinedAt, statusAt:joinedAt }] };
    let stamp = at("16:00:00");
    await c.route("**/rest/v1/queue_public?**", async route => {
      const request = route.request();
      if (mutations(request)) return route.abort();
      const query = new URL(request.url()).searchParams;
      if (query.get("id") !== `eq.${seed.id}`) return route.continue();
      const row = { ...seed, data, updated_at:stamp };
      const selected = query.get("select");
      await route.fulfill({json:[!selected || selected === "*" ? row :
        Object.fromEntries(selected.split(",").map(key => [key,row[key]]))]});
    });
    await p.getByRole("tab",{name:"Phone Line",exact:true}).click({timeout:25000});
    await p.locator(".phone-line-rail").waitFor();
    const guidance = p.locator(".phone-desk-guidance");
    assert.equal(await guidance.count(),0);
    const publishOffer = (updatedAt, until) => {
      stamp = updatedAt;
      data = { ...data, offers:{"2":{ ...person, until }} };
    };
    const instruction = "Ask a manager to seat you at Desk 2.";
    publishOffer(at("16:00:01"), at("16:02:00"));
    await guidance.getByText(instruction,{exact:true}).waitFor();
    await guidance.getByText(/Offer expires in [1-9][0-9]*s/).waitFor();
    assert.equal(await p.getByRole("heading",{name:"At desk 2",exact:true}).count(),0);
    assert.equal(await p.getByRole("button",{name:/Take.*desk/}).count(),0);
    await p.clock.setFixedTime(new Date(at("16:02:01")));
    await guidance.waitFor({state:"hidden"});
    publishOffer(at("16:02:02"), at("16:04:00"));
    await guidance.getByText(instruction,{exact:true}).waitFor();
    // Deliver a fictional manager-side receipt through the normal read path.
    const receipt = takeOffer(data, "2", person, at("16:02:03"));
    assert.equal(receipt.changed,true);
    data = receipt.row;
    stamp = at("16:02:03");
    await p.getByRole("heading",{name:"At desk 2",exact:true}).waitFor();
    await p.getByText("At the desk",{exact:true}).waitFor();
    assert.equal(await guidance.count(),0);
    assert.deepEqual(writes,[]);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),width,"PASS offered desk manager guidance, expiry and manager receipt, zero browser writes");
    await c.close();
    continue;
  }
  await p.getByRole("tab",{name:"Live Floor"}).click();
  const floor=p.locator(".sf-pane-floor:not([inert])");
  const boxFits=async dialog=>{
    const d=await dialog.boundingBox();
    assert.ok(d.x>=0&&d.x+d.width<=width+1&&Math.abs(d.y+d.height/2-422)<3);
    if (await dialog.evaluate(el => el.tagName === "DIALOG")) {
      assert.equal(await dialog.evaluate(el => el.matches(":modal")), true);
      const heading = dialog.getByRole("heading");
      const confirm = dialog.locator(".v108-floor-confirm-go");
      const cancel = dialog.getByRole("button",{name:"Cancel",exact:true});
      await p.waitForFunction(() => document.activeElement === document.querySelector("dialog[open] h2"));
      await heading.press("Tab");
      assert.equal(await confirm.evaluate(el => el === document.activeElement), true);
      await confirm.press("Tab");
      assert.equal(await cancel.evaluate(el => el === document.activeElement), true);
      await cancel.press("Shift+Tab");
      assert.equal(await confirm.evaluate(el => el === document.activeElement), true);
      return;
    }
    assert.equal(await dialog.getAttribute("aria-modal"),"true");
    const confirm = dialog.locator(".sales-room-confirm-go");
    const back = dialog.getByRole("button",{name:"Go back"});
    await p.waitForFunction(()=>document.activeElement?.classList.contains("sales-room-confirm-back"));
    await back.press("Tab");
    assert.equal(await confirm.evaluate(el=>el===document.activeElement),true);
    await confirm.press("Shift+Tab");
    assert.equal(await back.evaluate(el=>el===document.activeElement),true);
  };
  if (state === "receipt") {
    const here = floor.getByRole("radio", {name:"Here",exact:true});
    const lunch = floor.getByRole("radio", {name:"Lunch",exact:true});
    const dialog = p.getByRole("dialog", {name:"Go to lunch?"});
    const floorPatch = r => mutations(r.request()) && r.url().includes("/rest/v1/floor_public");
    const received = new Date("2026-12-18T16:00:07Z");
    await floor.getByText("You're away", {exact:true}).waitFor();
    holdHere = true;
    await here.click();
    await waitForFixture(heldRead.promise, "Here never reached its guarded read");
    await lunch.click();
    await dialog.waitFor();
    assert.equal(receipts.length, 0, "opening Lunch writes nothing while Here is pending");
    await p.clock.setFixedTime(received);
    releaseRead.resolve();
    await waitForFixture(heldAck.promise, "Here never reached its held acknowledgment");
    const ack = p.waitForResponse(floorPatch);
    releaseAck.resolve();
    assert.ok((await ack).ok());
    await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await dialog.isVisible(), true, "a delayed Here acknowledgment must not dismiss Lunch");
    assert.equal(receipts[0].statusAt, "2026-12-18T16:00:00.000Z");
    assert.equal(receipts[0].event.t, receipts[0].statusAt);
    await dialog.getByRole("button", {name:"Cancel",exact:true}).click();
    await dialog.waitFor({state:"hidden"});
    assert.equal(receipts.length, 1, "cancel writes nothing after the Here receipt");
    await lunch.click();
    await dialog.waitFor();
    const confirmed = p.waitForResponse(floorPatch);
    await dialog.getByRole("button", {name:"Confirm lunch",exact:true}).click();
    assert.ok((await confirmed).ok());
    await floor.getByText("You're at lunch", {exact:true}).waitFor();
    assert.deepEqual(receipts.map(item => item.status), ["waiting","lunch"]);
    assert.equal(receipts[1].event.t, receipts[1].statusAt);

    // An actual external status change still invalidates the captured pause key.
    const returned = p.waitForResponse(floorPatch);
    await here.click();
    assert.ok((await returned).ok());
    await lunch.click();
    await dialog.waitFor();
    const next = new Date("2026-12-18T16:00:08Z").toISOString();
    receiptRow.updated_at = next;
    Object.assign(receiptRow.data.line.find(entry => entry.id === id),
      {status:"away",statusAt:next,awayReason:"away"});
    await floor.getByText("You're away", {exact:true}).waitFor();
    await dialog.waitFor({state:"hidden"});
    assert.deepEqual(receipts.map(item => item.status), ["waiting","lunch","waiting"]);

    // A replacement waiting turn is stale even when its visible status is identical.
    const rejoined = p.waitForResponse(floorPatch);
    await here.click();
    assert.ok((await rejoined).ok());
    await lunch.click();
    await dialog.waitFor();
    const newTurn = "2026-12-18T16:00:09.000Z";
    receiptRow.updated_at = newTurn;
    receiptRow.data.line.find(entry => entry.id === id).joinedAt = newTurn;
    await dialog.waitFor({state:"hidden"});
    assert.deepEqual(receipts.map(item => item.status), ["waiting","lunch","waiting","waiting"]);
    assert.equal(await here.getAttribute("aria-checked"), "true");
    assert.deepEqual(errors, []);
    console.log(engine.name(), width, "PASS held Here acknowledgment, cancel, exactly one Lunch write, and external invalidation");
    await c.close();
    continue;
  }
  if(state==="guest"){
    await floor.getByRole("button",{name:"Guest left",exact:true}).waitFor();
    assert.equal(await floor.getByRole("button",{name:"Home",exact:true}).count(),0);
    assert.equal(await floor.getByText(/Swing by, meet my guest|I need help now/).count(),0);
  }else{
    for(const [control,title,action] of [["Lunch","Go to lunch?","Confirm lunch"],["Away","Mark yourself away?","Confirm away"]]){
      const k=floor.getByRole("radio",{name:control,exact:true}), before=writes.length;
      await k.click();
      const d=p.getByRole("dialog",{name:title});
      await d.waitFor();await boxFits(d);
      assert.equal(await k.getAttribute("aria-checked"),"false");
      assert.equal(writes.length,before);
      await d.getByRole("button",{name:"Cancel",exact:true}).click();
      await d.waitFor({state:"hidden"});
      assert.equal(writes.length,before);
      await k.click();
      await d.waitFor();
      if(width===390 && control==="Away"){
        const sameButton = await k.elementHandle();
        const save=p.waitForResponse(r=>mutations(r.request())&&r.url().includes("/rest/v1/floor_public"));
        await d.getByRole("button",{name:action,exact:true}).click();
        assert.ok((await save).ok());
        await p.getByText("You're away",{exact:true}).waitFor();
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
  await desk.click();
  const d=p.getByRole("dialog",{name:"Leave this desk?"});
  await d.waitFor();await boxFits(d);
  assert.equal(writes.length,before);
  await p.screenshot({path:`${evidence}/sales-room-${engine.name()}-${width}-${state}.png`});
  await d.getByRole("button",{name:"Go back"}).click();
  await d.waitFor({state:"hidden"});
  assert.equal(writes.length,before);
  assert.match(await p.locator(".v108-phone-line .service-status h2").innerText(),/At desk/);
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
