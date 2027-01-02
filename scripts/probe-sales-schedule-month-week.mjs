import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const { chromium, webkit } = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch(engine === webkit ? {} : {
  ...(process.env.FEEL_CHROME ? { executablePath: process.env.FEEL_CHROME } : {}),
  args:["--no-sandbox","--no-proxy-server"],
});
const evidence = process.env.PROBE_EVIDENCE_DIR;
if (evidence) await mkdir(evidence, { recursive: true });
try {
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    reducedMotion:"reduce",serviceWorkers:"block",timezoneId:"America/Denver"});
  await context.route("**/rest/v1/app_data?**",async route=>{
    const response=await route.fetch(), body=await response.json().catch(()=>null);
    const legacy=row=>row?.value?.storeId==="sage-demo" && row.value.goals
      ? {...row,value:{...row.value,off:{"dev okonjo":["2027-01-02"]}}} : row;
    return response.ok() && body
      ? route.fulfill({response,json:Array.isArray(body)?body.map(legacy):legacy(body)})
      : route.fulfill({response});
  });
  let mode="published"; const requests=[], errors=[];
  await context.route("**/api/scheduler-manual",async route=>{
    const body=route.request().postDataJSON(); requests.push(body);
    if(mode==="outage")return route.fulfill({status:503,json:{}});
    if(mode==="refused")return route.fulfill({status:403,json:{}});
    const days=body.month==="2026-12"?[{date:"2026-12-29",status:"working",intervals:[[540,1020]]}]:[
      {date:"2027-01-01",status:"off",intervals:[]},{date:"2027-01-02",status:"working",intervals:[[655,1135]]}];
    return route.fulfill({status:200,json:{version:"scheduler-own/2",revision:1,days}});
  });
  const p=await context.newPage();p.setDefaultTimeout(24000);p.on("pageerror",e=>errors.push(e.message));
  await p.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
  await p.addInitScript(()=>localStorage.setItem("lpc:last-view","sage-demo"));
  await p.goto("http://127.0.0.1:5590/");
  await p.locator("input[type=email],input[autocomplete=username]").fill("demo@sageonline.app");
  await p.locator("input[type=password]").fill("x");
  await p.getByRole("button",{name:"Sign in",exact:true}).click();
  await p.addLocatorHandler(p.getByRole("button",{name:"Close the round-up"}),async x=>x.click());
  await p.addLocatorHandler(p.getByRole("button",{name:"Back to work",exact:true}),async x=>x.click());
  // Capture the rendered report and actual chart data, not innerText:
  // WebKit can omit SVG tick text from innerText before the next layout.
  // Text content and paths compare all values even when layout is unsettled.
  const readPace=async()=>{
    await p.waitForFunction(()=>{
      const card=document.querySelector(".sh-pace");
      const title=card?.querySelector(".sh-pace-title")?.textContent||"";
      const count=card?.querySelector(".sh-current")?.textContent||"";
      const svg=card?.querySelector(".mc-trail svg");
      return /December Pace/.test(title) && /^\d+(?:\.\d+)?$/.test(count) && svg?.querySelectorAll(".grid .sh-axis").length===5 &&
        svg.querySelector(".todaydot")!==null;
    });
    return p.locator(".sh-pace").evaluate(card=>{
      const svg=card.querySelector(".mc-trail svg");
      const attrs=(node,keys)=>keys.map(key=>node.getAttribute(key));
      return {
        title:card.querySelector(".sh-pace-title").textContent,
        legend:[...card.querySelectorAll(".mc-legend span")].map(node=>node.textContent),
        count:svg.querySelector(".sh-current").textContent,
        chart:attrs(svg,["aria-label","viewBox"]),
        ticks:[...svg.querySelectorAll(".sh-axis")].map(node=>[node.textContent,...attrs(node,["x","y"])]),
        paths:[...svg.querySelectorAll("path")].map(node=>attrs(node,["class","d","fill"])),
        today:attrs(svg.querySelector(".todaydot"),["cx","cy"]),
        state:card.className,
      };
    });
  };
  // The month summary can render before the separate daily reports. This
  // fixture's first day's settled point is (0, 84.8); the month-only fallback
  // starts at (0, 99). Capture the real daily path before changing the calendar.
  await p.waitForFunction(() => document.querySelector(".sh-pace .mc-trail .edge")
    ?.getAttribute("d")?.startsWith("M0 84.8 L"));
  const pace=await readPace();
  assert.equal(pace.count,"15");
  assert.match(pace.chart[0],/Monthly sales: 15 sold/);
  assert(!pace.legend.some(label=>label.startsWith("Total ")));
  assert.equal(pace.ticks.length,12);
  await p.getByRole("button",{name:"Open schedule for today"}).click();
  await p.locator('[data-week-anchor="2026-12-29"]').click();
  await p.getByRole("button",{name:"Close day"}).click();
  await p.getByRole("button",{name:"Week",exact:true}).click();
  await p.getByRole("button",{name:"Sat, Jan 2",exact:true}).click();
  const exact=p.getByRole("group",{name:"10:55 AM to 6:55 PM",exact:true});
  await exact.waitFor();
  assert.match(await p.locator(".stw-week-foot").innerText(),/JANUARY 2[\s\S]*10:55 AM – 6:55 PM ET/);
  assert.equal(await exact.count(),1);
  if(evidence) await p.screenshot({path:`${evidence}/cross-month-week-${engine.name()}.png`});
  // Month has its own read, but the answer already shown in Week must survive
  // both the navigation and a temporary outage. No daily report for Jan 2.
  mode="outage";
  await p.getByRole("button",{name:"Month",exact:true}).click();
  await p.locator('[data-week-anchor="2027-01-02"][aria-pressed=true]').waitFor();
  const selected=p.locator(".sc-selected");
  assert.match(await selected.innerText(),/JANUARY 2[\s\S]*10:55 AM – 6:55 PM ET/);
  assert.doesNotMatch(await selected.innerText(),/Day off|No shift data/);
  if(evidence) await p.screenshot({path:`${evidence}/cross-month-month-${engine.name()}.png`});
  await p.locator('[data-week-anchor="2027-01-01"]').click();
  await p.getByRole("button",{name:"Close day"}).click();
  assert.match(await selected.innerText(),/JANUARY 1[\s\S]*Day off/);
  await p.locator('[data-week-anchor="2027-01-02"]').click();
  await p.getByRole("button",{name:"Close day"}).click();
  mode="refused";
  await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
  await selected.getByText("Day off",{exact:true}).waitFor();
  assert.doesNotMatch(await selected.innerText(),/10:55 AM/);
  await p.getByRole("button",{name:"Home",exact:true}).click();
  assert.deepEqual(await readPace(),pace);
  assert(requests.some(r=>r.month==="2027-01"));assert(requests.every(r=>r.action==="own" && r.storeId==="sage-demo"));
  assert.deepEqual(errors,[]);
  console.log(engine.name(),"PASS cross-month Week to Month, exact selected hours, off without shift, outage retention, refusal fallback, pace unchanged");
  await context.close();
} finally { await browser.close(); }
