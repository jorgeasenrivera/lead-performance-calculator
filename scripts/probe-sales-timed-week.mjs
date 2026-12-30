import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const {chromium,webkit}=await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine=process.env.FEEL_BROWSER==="webkit" ? webkit : chromium;
const browser=await engine.launch(engine===webkit ? {} : {
  ...(process.env.FEEL_CHROME ? {executablePath:process.env.FEEL_CHROME} : {}),
  args:["--no-sandbox","--no-proxy-server"],
});
const evidence=process.env.PROBE_EVIDENCE_DIR;
if(evidence) await mkdir(evidence,{recursive:true});
try {
 for (const [width,textScale] of [[390,100],[320,100],[320,200]]) {
   const c=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,
     reducedMotion:"reduce",serviceWorkers:"block",timezoneId:"America/New_York"});
   let january=false, refused=false, outage=false, phase=-1;
   const reads=[], errors=[];
   await c.route("**/api/scheduler-manual", async route=>{
     const body=route.request().postDataJSON();
     reads.push(body);
     if (outage) return route.fulfill({status:503,json:{}});
     if (refused && body.month==="2027-01") return route.fulfill({status:403,json:{}});
     const visible=phase!==-1 && (body.month==="2026-12" || january);
     const date=body.month==="2026-12" ? "2026-12-29" : "2027-01-02";
     await route.fulfill({status:200,json:{version:"scheduler-own/2",revision:visible?1:0,
       days:visible?[{date,status:"working",intervals:phase===1 && january && body.month==="2027-01"
         ? [[360,540]] : phase===2 && body.month==="2026-12" ? [[300,480]]
         : phase===4 && body.month==="2026-12" ? [[0,600]]
         : phase===5 && body.month==="2026-12" ? [[300,600]] : [[655,1135]]}]:[]}});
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
   await p.locator(".sh-pace-title").filter({hasText:/sold/}).waitFor();
   const pace=await p.locator(".sh-pace").textContent();
   await p.getByRole("button",{name:"Open schedule for today"}).click();
   const month=p.getByRole("button",{name:"Month",exact:true});
   await month.waitFor();
   assert.equal(await month.getAttribute("aria-pressed"),"false");
   await p.locator(".sc-rest .stw-week-scroll").waitFor();
   await month.click();
   await p.locator(".sc-rest .sc-days").waitFor();
   const cdp=engine===chromium ? await c.newCDPSession(p) : null;
   const session=cdp || p._connection.toImpl(p).delegate._pageProxySession;
   const holdGrid=async()=>{
     const box=await timed.boundingBox(), x=Math.round(box.x+box.width/2), y=Math.round(box.y+box.height/2);
     const points=[{x:x-50,y,id:1},{x:x+50,y,id:2}];
     const send=(type,touchPoints=points)=>session.send("Input.dispatchTouchEvent",{type,touchPoints});
     const initial=await timed.evaluate(el=>parseFloat(el.style.getPropertyValue("--stw-hour")));
     await send("touchStart");
     await send("touchMove",[{x:x-60,y,id:1},{x:x+60,y,id:2}]);
     await p.waitForFunction(base=>parseFloat(document.querySelector(".stw-week-scroll").style.getPropertyValue("--stw-hour"))>base,initial);
     return async()=>{
       await send("touchMove");
       await send("touchEnd",cdp?[]:points);
     };
   };
   const pinch=async (locator,initial,end,{cancel=false,reverse=false}={}) => {
     await locator.scrollIntoViewIfNeeded();
     const b=await locator.boundingBox(), x=b.x+b.width/2, y=b.y+b.height/2;
     const points=d=>[{x:x-d/2,y,id:0},{x:x+d/2,y,id:1}];
     const send=async(type,points)=>{
       if(cdp) return cdp.send("Input.dispatchTouchEvent",{type,touchPoints:points});
       return locator.evaluate((el,{type,points})=>{
         const event=new Event(type.toLowerCase(),{bubbles:true,cancelable:true});
         Object.defineProperty(event,"touches",{value:points.map(({x,y})=>({clientX:x,clientY:y}))});
         el.dispatchEvent(event);
       },{type,points});
     };
     await send("touchStart",points(initial));
     for(let i=1;i<=6;i++) await send("touchMove",points(initial+(end-initial)*i/6));
     if(reverse) await send("touchMove",points(initial));
     await send(cancel?"touchCancel":"touchEnd",[]);
   };
   await pinch(p.locator('[data-week-anchor="2026-12-29"]'),40,96);
   const timed=p.getByRole("region",{name:"Week time grid"});
   const exact=p.getByRole("group",{name:"10:55 AM to 6:55 PM",exact:true});
   await timed.waitFor();
   assert.equal(await timed.locator(".stw-shift").count(),0);
   assert(Math.abs(await timed.evaluate(el=>el.scrollTop)-34)<=1,"empty Week opens at 8 AM");
   phase=0;
   await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
   await exact.waitFor();
   assert.equal(await p.locator(".stw-week-head button[aria-pressed=true]").getAttribute("aria-label"),"Tue, Dec 29");
   assert.equal(await exact.count(),1);
   const refresh=()=>p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
   const column=date=>timed.getByRole("group",{name:date,exact:true});
   phase=1;
   january=true;
   await refresh();
   const early=column("Saturday, January 2, 2027").getByRole("group",{name:"6:00 AM to 9:00 AM",exact:true});
   await early.waitFor();
   const [shift,viewport]=await Promise.all([early.boundingBox(),timed.boundingBox()]);
   assert(shift.y>=viewport.y-1 && shift.y+shift.height<=viewport.y+viewport.height+1);
   if(evidence) await p.screenshot({path:`${evidence}/early-${engine.name()}-${width}-${textScale}.png`});

   await timed.evaluate(el=>{el.scrollTop+=84;});
   await p.getByRole("button",{name:"Make hours larger"}).press("Enter");
   const minuteAtTop=first=>timed.evaluate((el,first)=>first+60*el.scrollTop/parseFloat(el.style.getPropertyValue("--stw-hour")),first);
   const manual=await minuteAtTop(360);
   const releaseEarly=await holdGrid();
   phase=2;
   await refresh();
   await column("Tuesday, December 29, 2026").getByRole("group",{name:"5:00 AM to 8:00 AM",exact:true}).waitFor();
   await releaseEarly();
   assert(Math.abs(await minuteAtTop(300)-manual)<2,"earlier bounds preserve the manually scrolled and zoomed hour");

   await p.getByRole("button",{name:"Make hours smaller"}).press("Enter");
   await timed.evaluate(el=>{el.style.height="300px";});
   const decemberColumn=column("Tuesday, December 29, 2026");
   // Exercise #597 at its exact original 46 px/hour after checking the 34 px opening.
   await pinch(timed,102,138);
   assert(Math.abs(await timed.evaluate(el=>parseFloat(el.style.getPropertyValue("--stw-hour")))-46)<.01);
   for(const delivered of [false,true]){
     phase=4;
     await refresh();
     await decemberColumn.getByRole("group",{name:"12:00 AM to 10:00 AM",exact:true}).waitFor();
     if(delivered){
       await timed.evaluate(el=>{
         el.scrollTop=680;
         el.dispatchEvent(new Event("scroll"));
       });
     }else{
       // Keep the live browser scroll, but withhold its event from React
       // until after the smaller grid commits.
       await timed.evaluate(el=>{
         window.holdWeekScroll=event=>{if(event.target===el)event.stopImmediatePropagation();};
         window.addEventListener("scroll",window.holdWeekScroll,true);
         el.scrollTop=680;
       });
     }
     assert.equal(await timed.evaluate(el=>el.scrollTop),680);
     phase=5;
     await refresh();
     await decemberColumn.getByRole("group",{name:"5:00 AM to 10:00 AM",exact:true}).waitFor();
     const top=await timed.evaluate(el=>el.scrollTop);
     assert(Math.abs(top-450)<=1,`shrinking bounds must preserve 680 → 450 px (scroll event delivered: ${delivered}, actual: ${top})`);
     console.log(engine.name(),width,textScale,`680 → ${top} px (${delivered ? "delivered" : "pending"} scroll event)`);
     if(!delivered) await p.evaluate(()=>window.removeEventListener("scroll",window.holdWeekScroll,true));
   }
   await timed.evaluate(el=>{el.style.removeProperty("height");});

   await p.evaluate(()=>{
     window.weekTicks=[];
     window.ReactNativeWebView={postMessage(message){
       const entry=JSON.parse(message);
       if(entry.type==="buzz") window.weekTicks.push(entry.payload.name);
     }};
   });
   const ticks=()=>p.evaluate(()=>window.weekTicks);
   for(const preference of ["quiet","0","1"]){
     await p.evaluate(pref=>{localStorage.setItem("lpcf:pref:buzz",pref);window.weekTicks=[];},preference);
     if(preference==="quiet"){
       await pinch(timed,130,38,{cancel:true});
       assert.equal(await month.getAttribute("aria-pressed"),"false");
       await pinch(timed,130,38,{reverse:true});
       assert.equal(await month.getAttribute("aria-pressed"),"false");
       assert.deepEqual(await ticks(),[]);
     }
     await pinch(timed,130,30);
     await p.locator('[data-week-anchor="2026-12-29"][aria-pressed=true]').waitFor();
     assert.equal(await month.getAttribute("aria-pressed"),"true");
     assert.deepEqual(await ticks(),preference==="0" ? [] : ["tick"]);
     await p.getByRole("button",{name:"Week",exact:true}).press("Enter");
     await timed.waitFor();
   }
   phase=3;
   await refresh();
   for(const date of ["Tuesday, December 29, 2026","Saturday, January 2, 2027"]){
     await column(date).getByRole("group",{name:"10:55 AM to 6:55 PM",exact:true}).waitFor();
   }
   if(evidence) await p.screenshot({path:`${evidence}/timed-week-${engine.name()}-${width}-${textScale}.png`});
   outage=true;
   const failed=p.waitForResponse(r=>r.url().endsWith("/api/scheduler-manual") && r.status()===503);
   await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
   await failed;
   assert.equal(await exact.count(),2);
   outage=false;
   const releaseRefusal=await holdGrid();
   await p.evaluate(()=>window.weekTicks=[]);
   refused=true;
   await p.evaluate(()=>document.dispatchEvent(new Event("visibilitychange")));
   await exact.first().waitFor({state:"detached"});
   assert.equal(await exact.count(),0);
   await releaseRefusal();
   assert.deepEqual(await ticks(),[]);
   assert.equal(await month.getAttribute("aria-pressed"),"false");
   assert.equal(await p.evaluate(()=>visualViewport.scale),1);
   await p.getByRole("button",{name:"Home",exact:true}).click();
   assert.equal(await p.locator(".sh-pace").textContent(),pace);
   assert.deepEqual([...new Set(reads.map(r=>r.month))].sort(),["2026-12","2027-01"]);
   assert(reads.every(r=>r.action==="own" && r.storeId==="sage-demo"));
   assert.deepEqual(errors,[]);
   console.log(engine.name(),width,textScale,"PASS delayed shifts, scroll and zoom anchor, date groups, pinch preferences and cancellation, scope withdrawal, pace unchanged");
   await c.close();
 }
} finally { await browser.close(); }
