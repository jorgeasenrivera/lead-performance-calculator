import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, webkit } from "playwright";
const engine = process.env.FEEL_BROWSER || "chromium";
const browser = await (engine === "webkit" ? webkit : chromium).launch(engine === "chromium"
  ? { executablePath: process.env.FEEL_CHROME || "/usr/bin/chromium" } : {});
const origin = process.env.FEEL_URL || "http://127.0.0.1:5845";
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const mock = "http://127.0.0.1:5433";
const [{person_id:id}] = await fetch(mock+"/rest/v1/floor_people").then(r=>r.json());
const [{fdate}] = await fetch(mock+"/rest/v1/floor_public").then(r=>r.json());
const now = new Date(fdate + "T16:00:00Z");
const joinedAt = new Date(now.getTime()-15*60000).toISOString();
const statusAt = new Date(now.getTime()-3*60000).toISOString();
const actor = { id, name:"Dev Okonjo", label:"Dev O.", joinedAt, statusAt };
const ahead = { ...actor, id:"fixture-peer", name:"Fixture Peer", label:"Fixture Peer", status:"waiting" };
const evidence=process.env.EVIDENCE_DIR;
if (evidence) await mkdir(evidence,{recursive:true});
try {
 for (const width of [320,390]) for (const state of ["waiting","next","lunch","away","customer","off"]) {
  const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:"reduce",serviceWorkers:"block",timezoneId:"America/New_York"});
  let writes=0;
  await context.route("**/rest/v1/floor_public**",async route=>{
    if(route.request().method()!=="GET"){ writes++;return route.abort(); }
    const response=await route.fetch();
    const rows=await response.json();
    const self={...actor,status:state==="next"?"waiting":state};
    const line=state==="off"?[ahead]:state==="waiting"?[ahead,self]:[self];
    const row=r=>r?.data?{...r,data:{...r.data,line}}:r;
    await route.fulfill({response,json:Array.isArray(rows)?rows.map(row):row(rows)});
  });
  const page=await context.newPage();
  await page.clock.setFixedTime(now);
  await page.addInitScript(()=>{localStorage.setItem("lpc:last-view","sage-demo");localStorage.setItem("lpcf:pref:mile","0");});
  await page.goto(origin);
  await page.locator("input[type=email],input[autocomplete=username]").fill("demo@sageonline.app");
  await page.locator("input[type=password]").fill("x");
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await page.getByRole("tab",{name:"Live Floor",exact:true}).click();
  const stage=page.locator(".sf-pane-floor.on .v108-floor-stage");
  await stage.waitFor();
  assert.equal(await stage.locator(".mcf-count,.mcf-cap").count(),0);
  if(state==="off"){
    await stage.getByRole("button",{name:"Join the floor"}).waitFor();
    assert.equal(await stage.locator(".v108-floor-clock").count(),0);
  } else {
    assert.equal(await stage.locator(".v108-floor-clock").count(),state==="customer"?2:1);
    assert.equal(await stage.locator(".v108-floor-clock time").first().innerText(),"15:00");
    if(state==="waiting"||state==="next"){
      const marker = stage.locator(".mcf-you");
      assert.match(await marker.innerText(), /You/);
      const box=await marker.boundingBox();
      assert.ok(box.width>=26 && box.height>=26 && Math.abs(box.width-box.height)<1);
    }
    if(state==="customer") {
      await stage.getByRole("button",{name:"Guest left"}).waitFor();
      assert.equal(await stage.locator(".v108-floor-clock time").last().innerText(),"3:00");
    }
    if(state==="next") await page.getByRole("button",{name:"Grab the next up"}).waitFor();
  }
  if(evidence) await page.screenshot({path:`${evidence}/${engine}-${width}-${state}.png`});
  assert.equal(writes,0);
  console.log(`PASS ${engine} ${width} ${state}`);
  await context.close();
 }
} finally { await browser.close(); }
