import assert from "node:assert/strict";
const {chromium}=await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const browser=await chromium.launch({
  ...(process.env.FEEL_CHROME ? {executablePath:process.env.FEEL_CHROME} : {}),
  args:["--no-sandbox","--no-proxy-server"],
});
try {
 for (const [width,textScale] of [[390,100],[320,100],[320,200]]) {
   const c=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,
     reducedMotion:"reduce",serviceWorkers:"block",timezoneId:"America/New_York"});
   let january=false, refused=false, outage=false;
   const reads=[], errors=[];
   await c.route("**/api/scheduler-manual", async route=>{
     const body=route.request().postDataJSON();
     reads.push(body);
     if (outage) return route.fulfill({status:503,json:{}});
     if (refused && body.month==="2027-01") return route.fulfill({status:403,json:{}});
     const visible=body.month==="2026-12" || january;
     const date=body.month==="2026-12" ? "2026-12-29" : "2027-01-02";
     await route.fulfill({status:200,json:{version:"scheduler-own/2",revision:visible?1:0,
       days:visible?[{date,status:"working",intervals:[[655,1135]]}]:[]}});
   });
   const p=await c.newPage();p.setDefaultTimeout(22000);p.on("pageerror",e=>errors.push(e.message));
   await p.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
   await p.addInitScript(()=>localStorage.setItem("lpc:last-view","sage-demo"));
   await p.goto("http://127.0.0.1:5590/");
   await p.locator("input[type=email],input[autocomplete=username]").fill("demo@sageonline.app");
   await p.locator("input[type=password]").fill("x");
   await p.getByRole("button",{name:"Sign in",exact:true}).click();
   await p.addLocatorHandler(p.getByRole("button",{name:"Close the round-up"}),async x=>x.click());
   await p.addLocatorHandler(p.getByRole("button",{name:"Back to work",exact:true}),async x=>x.click());
   if (textScale===200) await p.evaluate(()=>document.documentElement.style.fontSize="200%");
   const pace=await p.locator(".sh-pace").innerText();
   await p.getByRole("button",{name:"Open schedule for today"}).click();
   const month=p.getByRole("button",{name:"Month",exact:true});
   await month.waitFor();
   const cdp=await c.newCDPSession(p);
   const pinch=async (locator,initial,end)=> {
     await locator.scrollIntoViewIfNeeded();
     const b=await locator.boundingBox(), x=b.x+b.width/2, y=b.y+b.height/2;
     const points=d=>[{x:x-d/2,y,id:0},{x:x+d/2,y,id:1}];
     await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:points(initial)});
     for(let i=1;i<=6;i++) await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:points(initial+(end-initial)*i/6)});
     await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
   };
   await pinch(p.locator('[data-week-anchor="2026-12-29"]'),40,96);
   const timed=p.getByRole("region",{name:"Week time grid"});
   const exact=p.getByRole("group",{name:"10:55 AM to 6:55 PM",exact:true});
   await exact.waitFor();
   assert.equal(await p.locator(".stw-week-head button[aria-pressed=true]").getAttribute("aria-label"),"Tue, Dec 29");
   assert.equal(await exact.count(),1);
   await pinch(timed,130,38);
   await p.locator('[data-week-anchor="2026-12-29"][aria-pressed=true]').waitFor();
   assert.equal(await month.getAttribute("aria-pressed"),"true");
   await p.getByRole("button",{name:"Week",exact:true}).click();
   await exact.waitFor();
   january=true;
   await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
   await exact.nth(1).waitFor();
   if (process.env.PROBE_EVIDENCE_DIR) {
     await p.screenshot({path:`${process.env.PROBE_EVIDENCE_DIR}/timed-week-${width}-${textScale}.png`});
   }
   outage=true;
   const failed=p.waitForResponse(r=>r.url().endsWith("/api/scheduler-manual") && r.status()===503);
   await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
   await failed;
   assert.equal(await exact.count(),2);
   outage=false;
   refused=true;
   await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
   await exact.first().waitFor({state:"detached"});
   assert.equal(await exact.count(),0);
   assert.equal(await p.evaluate(()=>visualViewport.scale),1);
   await p.getByRole("button",{name:"Close",exact:true}).click();
   assert.equal(await p.locator(".sh-pace").innerText(),pace);
   assert.deepEqual([...new Set(reads.map(r=>r.month))].sort(),["2026-12","2027-01"]);
   assert(reads.every(r=>r.action==="own" && r.storeId==="sage-demo"));
   assert.deepEqual(errors,[]);
   console.log(width,textScale,"PASS real touch Month ↔ Week, exact shifts, January publish, scope withdrawal, pace unchanged");
   await c.close();
 }
} finally { await browser.close(); }
