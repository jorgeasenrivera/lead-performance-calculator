// Mounted integration probe. Run after Sales Home wiring with the local timed
// Week mock, alongside probe-sales-timed-week.mjs. No live endpoint is used.
import assert from "node:assert/strict";
import { checkCalendarMotion } from "./sales-calendar-motion-check.mjs";
const { chromium, webkit } = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const disabled = process.env.CHECK_DISABLED_SCHEDULE === "1";
const browser = await engine.launch(engine === webkit ? {} : {
  ...(process.env.FEEL_CHROME ? { executablePath:process.env.FEEL_CHROME } : {}),
  args:["--no-sandbox","--no-proxy-server"],
});
try {
  for (const width of disabled ? [390] : [390,320]) {
    const page = await browser.newPage({ viewport:{width,height:844}, isMobile:true, hasTouch:true,
      reducedMotion:"no-preference", serviceWorkers:"block", timezoneId:"America/New_York" });
    const errors = [];
    page.on("pageerror",e=>errors.push(e.message));
    let reads=0;
    await page.route("**/api/scheduler-manual",route=>{
      reads++;
      return width===320 ? route.fulfill({status:503,json:{}})
        : route.fulfill({json:{version:"scheduler-own/2",revision:0,days:[]}});
    });
    await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await page.addInitScript(()=>localStorage.setItem("lpc:last-view","sage-demo"));
    await page.goto("http://127.0.0.1:5590/");
    await page.locator("input[type=email],input[autocomplete=username]").fill("demo@sageonline.app");
    await page.locator("input[type=password]").fill("x");
    const button = name => page.getByRole("button",{name,exact:true});
    await button("Sign in").click();
    for (const name of ["Close the round-up","Back to work"])
      await page.addLocatorHandler(button(name),item=>item.click());
    await page.locator(".sh-pace-title").filter({hasText:/sold/}).waitFor();
    let defaultTitleSize;
    for (const mode of disabled ? ["default"] : ["default","os","app"]) {
      const reduced = mode!=="default";
      const stack = page.locator(".lpc > [data-sales-motion-root]");
      await page.emulateMedia({reducedMotion:mode==="os"?"reduce":"no-preference"});
      if (mode==="app") {
        await stack.waitFor({state:"detached"});
        await button("You and help").click();
        const settings = page.getByRole("dialog",{name:"Settings"});
        await settings.getByRole("radio",{name:"Largest",exact:true}).click();
        const toggle = settings.getByRole("switch",{name:"Reduce Motion"});
        assert.equal(await toggle.getAttribute("aria-checked"),"false");
        await toggle.click();
        assert.equal(await toggle.getAttribute("aria-checked"),"true");
        await settings.getByRole("button",{name:"Close",exact:true}).click();
      }
      await stack.waitFor({state:reduced?"attached":"detached"});
      await button("Open schedule for today").click();
      const opening=page.locator(".sc-rest .stw-week-scroll");
      await opening.waitFor();
      assert.ok(Math.abs(await opening.evaluate(el=>el.scrollTop)-34)<=1,"Week-first opens at 8 AM");
      assert.equal(await button("Week").getAttribute("aria-pressed"),"true");
      assert.equal(await page.locator(".stw-week-head [aria-pressed=true]").getAttribute("aria-label"),"Fri, Dec 18");
      if(mode==="default") await checkWeekScroll(page);
      assert.match(await page.locator(".sc-selected").innerText(),/No shift data/);
      if(mode==="default") await pinchWeek(page);
      else await button("Month").click();
      await page.locator(".sc-rest .sc-days").waitFor();
      assert.equal(await page.locator("[data-sales-reduce-motion] .sc-page").count(),Number(reduced));
      assert.equal(await page.evaluate(()=>matchMedia("(prefers-reduced-motion: reduce)").matches),mode==="os");
      const titleSize = await page.locator(".sc-tools h1").evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
      if (mode==="default") defaultTitleSize = titleSize;
      if (mode==="app") assert.ok(titleSize>defaultTitleSize,"Largest increases calendar title size");
      await checkCalendarMotion(page,reduced);
      await checkMonthSpread(page,reduced,mode==="os");
      await button("Home").click();
      await page.locator(".sc-page").waitFor({state:"detached"});
      console.log(engine.name(),width,mode,"PASS Week-first entry, portal preference, inert outgoing view, reversal, trusted Month spread and feedback");
    }
    assert.equal(reads>0,!disabled,"view navigation must respect the own-schedule read gate");
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { await browser.close(); }
// Route native two-contact input through the browser. WebKit has no public
// Playwright multi-touch API, so isolate its pinned local protocol adapter here.
async function checkMonthSpread(page, reduced, heading) {
  const session = engine === chromium ? await page.context().newCDPSession(page)
    : page._connection.toImpl(page).delegate._pageProxySession;
  const send = (type,touchPoints) => session.send("Input.dispatchTouchEvent",{type,touchPoints});
  await page.evaluate(()=>{
    window.spreadTicks = [];
    window.trustedMoves = 0;
    window.ReactNativeWebView = {postMessage(raw){
      const message = JSON.parse(raw);
      if (message.type==="buzz") window.spreadTicks.push(message.payload.name ?? message.payload);
    }};
    document.querySelector(".sc-main").addEventListener("touchmove",e=>{
      if (e.isTrusted && e.touches.length===2) window.trustedMoves++;
    });
  });
  const thumb = () => page.locator(".sc-segments i").evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).m41);
  await page.locator(".sc-segments i").evaluate(el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)));
  const rest = await thumb();
  for (const commit of reduced ? [true] : [false,true]) {
    const key = commit ? "2026-12-29" : "2026-12-01";
    const box = await page.locator(heading ? ".sc-tools h1" : '[data-week-anchor="'+key+'"]').boundingBox();
    const x = Math.round(box.x+box.width/2), y = Math.round(box.y+box.height/2);
    // Span the weekday strip and first row for the reversible case.
    const d = heading ? 24 : 58;
    const points = span => heading ? [{x:x-span,y,id:1},{x:x+span,y,id:2}] : [{x,y:y+span,id:1},{x,y:y-span,id:2}];
    await page.evaluate(()=>{window.trustedMoves=0;});
    await send("touchStart",points(d));
    for (const delta of [6,12,18,24]) await send("touchMove",points(d+delta));
    assert.ok(await page.evaluate(()=>window.trustedMoves>0));
    assert.equal(await page.locator(".sc-segments [aria-pressed=true]").textContent(),"Month");
    if (reduced) {
      assert.equal(await page.locator(".sc-transfer").count(),0);
      assert.equal(await thumb(),rest);
    } else {
      await page.locator(".sc-transfer[inert] .stw-week-scroll").waitFor({state:"attached",timeout:4000});
      await page.waitForFunction(()=>Math.abs(Number(document.querySelector('.sc-transfer').style.opacity)-(.18+.88*((82/58-1.06)/.4)))<.001,null,{timeout:5000});
      const moved = await thumb();
      assert.ok(Math.abs(moved/rest-(1-(82/58-1.06)/.4))<.001);
      assert.ok(moved>0 && moved<rest, "thumb follows the spread before release");
      if (!commit) {
        await send("touchMove",points(d+2));
        await page.waitForFunction(value=>new DOMMatrix(getComputedStyle(document.querySelector(".sc-segments i")).transform).m41>value,moved,{timeout:4000});
      }
    }
    assert.deepEqual(await page.evaluate(()=>window.spreadTicks),[]);
    await send("touchEnd",engine===webkit ? points(d+(commit?24:2)) : []);
    if (!commit) {
      await page.locator(".sc-rest .sc-days").waitFor();
      assert.equal(await page.locator(".sc-days [aria-pressed=true]").getAttribute("data-week-anchor"),"2026-12-18");
      assert.equal(await thumb(),rest,"cancel returns thumb to Month before another spread");
      assert.deepEqual(await page.evaluate(()=>window.spreadTicks),[]);
    }
  }
  await page.locator(".sc-rest .stw-week-scroll").waitFor();
  assert.equal(await page.locator(".stw-week-head [aria-pressed=true]").getAttribute("aria-label"),heading ? "Fri, Dec 18" : "Tue, Dec 29");
  assert.deepEqual(await page.evaluate(()=>window.spreadTicks),["tick"]);
  assert.equal(await thumb(),0);
  // A held spread on a real button used to trigger both the app's delayed
  // pointer-down buzz and a Week tick. Count numeric and named buzzes alike.
  await page.getByRole("button",{name:"Month",exact:true}).click();
  await page.locator(".sc-rest .sc-days").waitFor();
  const today = page.getByRole("button",{name:"Today",exact:true});
  const reset = () => page.evaluate(()=>{window.spreadTicks=[]; window.trustedMoves=0;});
  const ticks = () => page.evaluate(()=>window.spreadTicks);
  await page.getByRole("button",{name:"Next month",exact:true}).click();
  await page.locator(".sc-tools h1").filter({hasText:"January"}).waitFor();
  await reset();
  await today.tap();
  await page.locator('.sc-days [data-week-anchor="2026-12-18"][aria-pressed=true]').waitFor();
  assert.deepEqual(await ticks(),["tick"],"a normal Today tap acts and ticks once");
  for (const cancel of [true,false]) {
    await reset();
    const box = await today.boundingBox();
    const x = Math.round(box.x+box.width/2), y = Math.round(box.y+box.height/2);
    const points = span => [{x:x-span,y,id:1},{x:x+span,y,id:2}];
    assert.ok(await page.evaluate(points=>points.every(({x,y})=>
      document.elementFromPoint(x,y)?.closest("button")?.textContent==="Today"),points(10)));
    await send("touchStart",points(10));
    await page.waitForTimeout(140);
    assert.deepEqual(await ticks(),[],"no touch-down buzz on a held Today spread");
    for (const span of [15,20,25,30]) await send("touchMove",points(span));
    assert.ok(await page.evaluate(()=>window.trustedMoves>0));
    assert.deepEqual(await ticks(),[]);
    await send(cancel?"touchCancel":"touchEnd",engine===webkit?points(30):[]);
    await page.locator(cancel?".sc-rest .sc-days":".sc-rest .stw-week-scroll").waitFor();
    assert.deepEqual(await ticks(),cancel?[]:["tick"]);
  }
  assert.equal(await page.locator(".stw-week-head [aria-pressed=true]").getAttribute("aria-label"),"Fri, Dec 18");
  await page.evaluate(()=>{delete window.ReactNativeWebView;});
  if (engine===chromium) await session.detach();
}

// WebKit's automation delivers trusted touch events but does not synthesize
// momentum scrolling. Verify that the app leaves a single finger to the UA.
async function checkWeekScroll(page) {
  const grid=page.locator(".sc-rest .stw-week-scroll");
  const box=await grid.boundingBox();
  const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height*.7);
  const session=engine===chromium ? await page.context().newCDPSession(page)
    : page._connection.toImpl(page).delegate._pageProxySession;
  const before=await grid.evaluate(el=>{
    window.singleMoves=[];
    window.scrollProbe=new AbortController();
    document.addEventListener("touchmove",event=>{
      if(event.isTrusted && event.touches.length===1) {
        window.singleMoves.push(event.defaultPrevented);
      }
    },{passive:true,signal:window.scrollProbe.signal});
    return [el.scrollTop,el.scrollHeight-el.clientHeight,getComputedStyle(el).overflowY];
  });
  assert.ok(before[1]>before[0]);
  assert.match(before[2],/auto|scroll/);
  const point=step=>[{x,y:y-15*step,id:1}];
  const send=(type,touchPoints)=>session.send("Input.dispatchTouchEvent",{type,touchPoints});
  await send("touchStart",point(0));
  for(let i=1;i<=10;i++) await send("touchMove",point(i));
  await send("touchEnd",engine===webkit?point(10):[]);
  const moves=await page.evaluate(()=>{
    window.scrollProbe.abort();
    return window.singleMoves;
  });
  assert.ok(moves.length && !moves.some(Boolean),"one finger remains available to scroll");
  if(engine===chromium) {
    await page.waitForFunction(top=>document.querySelector(".stw-week-scroll").scrollTop>top,before[0]);
    await session.detach();
  }
  assert.equal(await page.locator(".sc-detail,.sc-transfer").count(),0);
  const after=await grid.evaluate(el=>el.scrollTop);
  console.log(engine.name(),page.viewportSize().width,"PASS uncancelled one-finger input, Week scrollTop",before[0],"→",after);
}

// Pinch inside the actual timed grid, starting with independent contacts.
async function pinchWeek(page) {
  const grid=page.locator(".sc-rest .stw-week-scroll");
  const box=await grid.boundingBox();
  const x=Math.round(box.x+box.width/2), y=Math.round(box.y+box.height/2);
  const session=engine===chromium ? await page.context().newCDPSession(page)
    : page._connection.toImpl(page).delegate._pageProxySession;
  const points=d=>[{x:x-d,y,id:1},{x:x+d,y,id:2}];
  const send=(type,touchPoints)=>session.send("Input.dispatchTouchEvent",{type,touchPoints});
  await grid.evaluate(el=>{
    window.trustedPinch=false;
    el.addEventListener("touchmove",e=>{window.trustedPinch=e.isTrusted && e.touches.length===2;},{once:true});
  });
  await send("touchStart",points(80));
  for(const d of [70,60,50,40,30]) await send("touchMove",points(d));
  await send("touchEnd",engine===webkit?points(30):[]);
  if(engine===chromium) await session.detach();
  assert.ok(await page.evaluate(()=>window.trustedPinch));
  await page.locator('.sc-rest .sc-days [data-week-anchor="2026-12-18"][aria-pressed=true]').waitFor();
  assert.match(await page.locator(".sc-selected").innerText(),/No shift data/);
}
