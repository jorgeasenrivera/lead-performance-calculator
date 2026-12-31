import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const engines = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = engines[process.env.FEEL_BROWSER === "webkit" ? "webkit" : "chromium"];
const url = process.env.FEEL_URL || "http://127.0.0.1:5617";
const evidence = process.env.PROBE_EVIDENCE_DIR || "/tmp/sage-assist-proof";
const mock = process.env.PROBE_MOCK_URL || "http://127.0.0.1:5433";
assert.match(mock, /^http:\/\/127\.0\.0\.1:\d+$/);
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
  {id,label:"Dev Demo",name:"Dev Demo",joinedAt:day + "T14:00:00Z",status:"customer",statusAt:day+"T15:51:00Z",table:3}]});
function luminance(rgb) {
  const linear = rgb.match(/\d+/g).map(Number).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}
async function expectColors(button, expected) {
  const colors = await button.evaluate((element) => {
    const style = getComputedStyle(element);
    return [style.color, style.backgroundColor];
  });
  assert.deepEqual(colors, expected);
  const [dark, light] = colors.map(luminance).sort((a, b) => a - b);
  assert.ok((light + 0.05) / (dark + 0.05) >= 4.5, "picker label contrast");
}
try {
  for(const [width,kind] of [[320,"fly"],[320,"to"],[390,"fly"],[390,"to"]]) {
    await changeFloor(guest);
    const c=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,
      serviceWorkers:"block",timezoneId:"America/New_York",reducedMotion:"reduce"});
    const p=await c.newPage(),errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    p.setDefaultTimeout(20000);
    await p.clock.setFixedTime(new Date(day + "T16:00:00Z"));
    await p.addInitScript(()=>localStorage.setItem("lpc:last-view","sage-demo"));
    const checkLocation = width === 320 && kind === "fly";
    const building = {ring:[{lat:1,lng:1},{lat:1,lng:1.01},{lat:1.01,lng:1.01},{lat:1.01,lng:1}]};
    await c.route("**/rest/v1/app_data?**", async route => {
      if (route.request().method() !== "GET" || !decodeURIComponent(route.request().url()).includes("lpc:config:v2")) return route.continue();
      const response = await route.fetch();
      const data = await response.json();
      const floorPlan = { tables: [{n:"2",x:20,y:20},{n:"3",x:40,y:20}], zones:[], doors:[] };
      const seed = row => row?.value?.stores ? {...row,value:{...row.value,stores:row.value.stores.map(
        store => store.id === "sage-demo" ? {...store,floorPlan,...(checkLocation ? {fence:{building}} : {})} : store)}} : row;
      return route.fulfill({response,json:Array.isArray(data) ? data.map(seed) : seed(data)});
    });
    await p.goto(url);
    await p.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
    await p.locator('input[type=password]').fill("x");
    await p.getByRole("button",{name:"Sign in",exact:true}).click();
    for(const name of ["Close the round-up","Back to work"]) await p.addLocatorHandler(p.getByRole("button",{name,exact:true}),x=>x.click());
    await p.getByRole("tab",{name:"Live Floor"}).click();
    if (kind === "to" && width === 390) {
      // Same person and status, different customer. Poll the real room clock.
      let attempts = 0, loseNext = false;
      const replace = minute => changeFloor(row => ({...row, line:row.line.map(person =>
        person.id === id ? {...person,statusAt:day+"T15:"+minute+":00Z"} : person)}));
      await p.route("**/rest/v1/floor_public?**", async route => {
        if (route.request().method() === "PATCH") {
          attempts++;
          if (loseNext) {
            loseNext = false;
            await replace(55);
            return route.fulfill({json:[]}); // the original CAS lost
          }
        }
        return route.continue();
      });
      const clock = minute => p.locator('.v108-floor-clock[data-primary=true] time[datetime="PT'+(60-minute)*60+'S"]').waitFor();
      const request = async () => {
        await p.locator(".fba-btn.to").click();
        await p.locator('.sales-ask [data-n="2"]').click();
        return p.getByRole("button",{name:"Request T.O.",exact:true});
      };
      await clock(51);
      for (const [selector,minute] of [[".sales-ask",52],[".v108-floor-guest-sheet",53],[".v108-floor-action-confirm",54]]) {
        if (minute === 52) await request();
        if (minute === 53) {
          await p.locator(".v108-seat-open").click();
          await p.locator('.v108-floor-guest-sheet [data-n="2"]').click();
        }
        if (minute === 54) await p.locator(".v108-guest-return").click();
        const dialog = p.locator(selector);
        await dialog.waitFor();
        await replace(minute);
        await clock(minute);
        assert.equal(await dialog.count(),0,selector+" must close on the new turn");
        assert.equal(attempts,0);
      }
      loseNext = true;
      await (await request()).click();
      await clock(55);
      await p.locator(".fba-receipt").waitFor({state:"detached"});
      assert.equal(attempts,1,"no replay on replacement after CAS loss");
      assert.equal(await ownRequest(),undefined);
      const person = (await readFloor()).data.line.find(x=>x.id===id);
      assert.equal(person.status,"customer");
      assert.equal(person.table,3);
      console.log(engine.name(),"guest changes close all drafts and fence CAS replay PASS");
    }
    const label=kind==="to"?"T.O.":"FlyBy";
    let writes = 0;
    if (checkLocation) {
      p.on("request", r => {
        if (r.url().includes("/rest/v1/floor_public") && ["PATCH","POST"].includes(r.method())) writes++;
      });
      await p.evaluate(() => {
        window.fixes = [];
        Object.defineProperty(navigator, "geolocation", {configurable:true, value:{
          getCurrentPosition: success => window.fixes.push(success)
        }});
      });
      const reply = (index, lat) => p.evaluate(async ([i,latitude]) => {
        window.fixes[i]({coords:{latitude,longitude:1.005,accuracy:3}});
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      }, [index,lat]);
      const ask = p.locator(".fba-sheet.ask"), suggestion = ask.locator(".fba-lot");
      const dismiss = async () => { await p.keyboard.press("Escape"); await ask.waitFor({state:"detached"}); };
      await p.locator(".fba-btn.fly").click();
      await ask.waitFor(); await dismiss();
      await p.locator(".fba-btn.to").click();
      await ask.waitFor();
      await reply(1,1.005); // T.O. inside
      await reply(0,1.1); // dismissed FlyBy outside
      assert.equal(await suggestion.getAttribute("aria-pressed"),"false","stale fix must not pin T.O.");
      await dismiss();
      await p.locator(".fba-btn.fly").click();
      await ask.waitFor(); await reply(2,1.1);
      assert.equal(await suggestion.getAttribute("aria-pressed"),"true","current outside suggestion");
      await dismiss();
    }
    await p.locator(".fba-btn."+kind).click();
    const picker=p.locator(".fba-sheet.ask");
    const send=picker.getByRole("button",{name:kind==="to"?"Request T.O.":"Request Flyby",exact:true});
    const unselected = kind === "to" ? ["rgb(72, 44, 36)", "rgb(241, 199, 163)"]
      : ["rgb(27, 56, 44)", "rgb(192, 227, 187)"];
    const selected = ["rgb(251, 239, 212)", kind === "to" ? "rgb(86, 55, 45)" : "rgb(33, 75, 63)"];
    await expectColors(send, unselected);
    const lot = picker.getByRole("button", { name: "Out on the lot", exact: true });
    await lot.click();
    await expectColors(send, selected);
    await lot.click();
    await expectColors(send, unselected);

    if (checkLocation) {
      await p.evaluate(() => window.fixes[3]({coords:{latitude:1.1,longitude:1.005,accuracy:3}}));
      await p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      assert.equal(await lot.getAttribute("aria-pressed"),"false","manual clear wins");
      assert.equal(writes,0);
    }
    // Preserve the existing no-location request at both supported widths.
    if (kind === "fly") {
      await send.click();
      const unpinned = await waitForOwnRequest();
      assert.equal(unpinned.table, null);
      assert.equal(unpinned.spot, "floor");
      if (checkLocation) assert.equal(writes,1,"exactly one unpinned submit");
      await p.getByRole("button", {name:"Never mind", exact:true}).click();
      await p.getByRole("button", {name:"Cancel request", exact:true}).click();
      await p.locator(".fba-receipt").waitFor({state:"hidden"});
      await p.waitForFunction(() => !document.querySelector(".fba-receipt"));
      await p.locator(".fba-btn."+kind).click();
    }
    // The current guest table is 3. Select another pin and check the write.
    const pin = picker.locator('.fbp-tbl[data-n="2"]');
    await pin.click();
    assert.ok(await pin.evaluate((element) => element.classList.contains("sel")));
    await expectColors(send, selected);
    await p.screenshot({path:`${evidence}/${kind}-${width}-selected.png`});
    await send.click();
    const receipt=p.locator('.fba-receipt[data-assist-kind="'+kind+'"]');
    await receipt.getByRole("status").filter({hasText:label+" requested"}).waitFor();
    assert.equal(await receipt.locator(".fba-cue-mark").evaluate(e=>getComputedStyle(e).animationName),"none");
    const mine=await waitForOwnRequest();
    assert.equal(mine.kind,kind);
    assert.equal(String(mine.table),"2");
    assert.equal(mine.spot,"floor");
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
