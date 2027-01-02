// Mounted integration probe. Run after Sales Home wiring with the local timed
// Week mock, alongside probe-sales-timed-week.mjs. No live endpoint is used.
import assert from "node:assert/strict";
import { checkCalendarMotion } from "./sales-calendar-motion-check.mjs";
const { chromium, webkit } = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch(engine === webkit ? {} : {
  ...(process.env.FEEL_CHROME ? { executablePath:process.env.FEEL_CHROME } : {}),
  args:["--no-sandbox","--no-proxy-server"],
});
try {
  for (const width of [390,320,393]) {
    const page = await browser.newPage({ viewport:{width,height:844}, isMobile:true, hasTouch:true,
      reducedMotion:"no-preference", serviceWorkers:"block", timezoneId:"America/New_York" });
    const errors = [];
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/api/scheduler-manual",route=>route.fulfill({json:{ version:"scheduler-own/2",revision:1,days:route.request().postDataJSON().month==="2026-12" ? [{date:"2026-12-18",status:"working",intervals:[[655,1135]]}] : [] }}));
    await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await page.addInitScript(()=>localStorage.setItem("lpc:last-view","sage-demo"));
    await page.goto("http://127.0.0.1:5590/");
    await page.locator("input[type=email],input[autocomplete=username]").fill("demo@sageonline.app");
    await page.locator("input[type=password]").fill("x");
    const button = name => page.getByRole("button",{name,exact:true});
    await button("Sign in").click();
    for (const name of ["Close the round-up","Back to work"])
      await page.addLocatorHandler(button(name),item=>item.click());
    await page.getByRole("group",{name:/Monthly sales: .* sold/}).waitFor();
    let defaultTitleSize;
    for (const mode of ["default","os","app"]) {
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
      await page.locator('.sh-week-day[aria-current="date"]').click();
      await page.locator(".sc-rest .sc-days").waitFor();
      assert.equal(await page.locator("[data-sales-reduce-motion] .sc-page").count(),Number(reduced));
      assert.equal(await page.evaluate(()=>matchMedia("(prefers-reduced-motion: reduce)").matches),mode==="os");
      const titleSize = await page.locator(".sc-tools h1").evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
      if (mode==="default") defaultTitleSize = titleSize;
      if (mode==="app") assert.ok(titleSize>defaultTitleSize,"Largest increases calendar title size");
      await checkCalendarMotion(page,reduced);
      await checkMonthSpread(page,reduced,mode==="os");
      await checkWeekPinch(page,reduced);
      await checkMonthThreshold(page);
      if (!reduced) {
        await checkPinchLeadIn(page);
        await checkRapidRegrab(page);
      }
      await checkScrollHandoff(page);
      await button("Home").click();
      await page.locator(".sc-page").waitFor({state:"detached"});
      console.log(engine.name(),width,mode,"PASS portal preference, inert outgoing view, reversal, trusted Month spread and feedback");
    }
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
    const d = commit ? 24 : Math.round(box.height/2)+12;
    const points = span => heading ? [{x:x-span,y,id:1},{x:x+span,y,id:2}] : [{x,y:y+span,id:1},{x,y:y-span,id:2}];
    await page.evaluate(()=>{window.trustedMoves=0;});
    await send("touchStart",points(d));
    const geometry = [];
    for (const ratio of [1.09,1.18,1.27,1.36]) {
      await send("touchMove",points(Math.round(d*ratio)));
      if (!reduced) geometry.push(await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
        const body = document.querySelector(".sc-body");
        resolve({ progress:Number(body.style.getPropertyValue("--sc-progress")),
          cut:Number.parseFloat(body.style.getPropertyValue("--sc-cut-bottom")),
          height:body.getBoundingClientRect().height });
      })))));
    }
    if (!reduced) {
      assert.ok(geometry.at(-1).progress>.55 && geometry.at(-1).progress<1);
      for (let i=1;i<geometry.length;i++) {
        assert.ok(geometry[i].progress>=geometry[i-1].progress,"aperture progress follows outward touch");
        assert.ok(geometry[i].cut<=geometry[i-1].cut,"reveal opens monotonically from the row");
      }
    }
    assert.ok(await page.evaluate(()=>window.trustedMoves>0));
    assert.equal(await page.locator(".sc-segments [aria-pressed=true]").textContent(),"Month");
    if (reduced) {
      assert.equal(await page.locator(".sc-transfer").count(),0);
      assert.equal(await thumb(),rest);
    } else {
      await page.locator(".sc-transfer[inert] .stw-week-scroll").waitFor({state:"attached",timeout:4000});
      const moved = await thumb();
      assert.ok(moved>0 && moved<rest, "thumb follows the spread before release");
      if (!commit) {
        await send("touchMove",points(d+2));
        await page.waitForFunction(value=>new DOMMatrix(getComputedStyle(document.querySelector(".sc-segments i")).transform).m41>value,moved,{timeout:4000});
      }
    }
    assert.deepEqual(await page.evaluate(()=>window.spreadTicks),[]);
    const settlement = reduced ? null : await watchSettlement(page, commit);
    await send("touchEnd",engine===webkit ? points(commit?Math.round(d*1.36):d+2) : []);
    if (!commit) {
      await page.locator(".sc-rest .sc-days").waitFor();
      assert.equal(await page.locator(".sc-days [aria-pressed=true]").getAttribute("data-week-anchor"),"2026-12-18");
      assert.equal(await thumb(),rest,"cancel returns thumb to Month before another spread");
      assert.deepEqual(await page.evaluate(()=>window.spreadTicks),[]);
    }
    if (settlement) await settlement();
  }
  await page.locator(".sc-rest .stw-week-scroll").waitFor();
  assert.equal(await page.locator(".stw-week-head [aria-pressed=true]").getAttribute("aria-label"),"Fri, Dec 18");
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


async function checkWeekPinch(page, reduced) {
  const session = engine === chromium ? await page.context().newCDPSession(page)
    : page._connection.toImpl(page).delegate._pageProxySession;
  const send = (type,touchPoints) => session.send("Input.dispatchTouchEvent",{type,touchPoints});
  const heading = await page.locator(".sc-tools h1").boundingBox();
  const x = Math.round(heading.x+heading.width/2), y = Math.round(heading.y+heading.height/2);
  const points = span => [{x:x-span,y,id:1},{x:x+span,y,id:2}];
  const end = span => send("touchEnd",engine===webkit ? points(span) : []);
  const scale = await page.evaluate(()=>visualViewport.scale);
  await send("touchStart",points(42));
  for (const span of [34,26,18,12]) await send("touchMove",points(span));
  assert.equal(await page.locator(".sc-segments [aria-pressed=true]").textContent(),"Week");
  if (!reduced) await page.locator(".sc-transfer[inert] .sc-days").waitFor({state:"attached"});
  await send("touchMove",points(42));
  const returned = reduced ? null : await watchSettlement(page, false);
  await end(42);
  if (returned) await returned();
  await page.locator(".sc-rest .stw-week-scroll").waitFor();
  await send("touchStart",points(42));
  for (const span of [34,26,18,12]) await send("touchMove",points(span));
  const committed = reduced ? null : await watchSettlement(page, true);
  await end(12);
  if (committed) await committed();
  await page.locator(".sc-rest .sc-days").waitFor();
  assert.equal(await page.locator(".sc-segments [aria-pressed=true]").textContent(),"Month");
  assert.equal(await page.locator(".sc-detail[open]").count(),0);
  assert.equal(await page.evaluate(()=>visualViewport.scale),scale);
  assert.equal(await page.locator(".sc-days [aria-pressed=true]").count(),1);
}

async function checkMonthThreshold(page) {
  const session = engine === chromium ? await page.context().newCDPSession(page)
    : page._connection.toImpl(page).delegate._pageProxySession;
  const header = await page.locator(".sc-tools h1").boundingBox();
  const x = Math.round(header.x + header.width / 2);
  const y = Math.round(header.y + header.height / 2);
  let center = {x,y};
  const points = half => [{x:center.x-half,y:center.y,id:1},{x:center.x+half,y:center.y,id:2}];
  const send = (type, half) => session.send("Input.dispatchTouchEvent", {
    type, touchPoints:type==="touchEnd" && engine===chromium ? [] : points(half),
  });
  const spread = async (start, end) => {
    await send("touchStart",start);
    await send("touchMove",Math.round((start+end)/2));
    await send("touchMove",end);
    await send("touchEnd",end);
  };
  const day = await page.locator(".sc-days [aria-pressed=true]").getAttribute("data-week-anchor");
  await spread(46,58); // 1.261x and +24px: old rule committed too early.
  await page.locator(".sc-rest .sc-days").waitFor();
  assert.equal(await page.locator(".sc-days [aria-pressed=true]").getAttribute("data-week-anchor"),day);
  await spread(16,21); // 1.3125x and +10px: the old floor prevented commit.
  await page.locator(".sc-rest .stw-week-scroll").waitFor();
  assert.equal(await page.locator(".sc-segments [aria-pressed=true]").textContent(),"Week");
  assert.equal(day,"2026-12-18");
  const assertShift = async () => {
    assert.equal(await page.locator(".stw-week-head [aria-pressed=true]").getAttribute("aria-label"),"Fri, Dec 18");
    await page.getByRole("group",{name:"Friday, December 18, 2026",exact:true})
      .getByRole("group",{name:"10:55 AM to 6:55 PM",exact:true}).waitFor();
  };
  await assertShift();
  const grid = await page.locator(".sc-rest .stw-week-scroll").boundingBox();
  center = {x:Math.round(grid.x+grid.width/2),y:Math.round(grid.y+grid.height/2)};
  await send("touchStart",42);
  await send("touchMove",12);
  await send("touchMove",42);
  await send("touchEnd",42);
  await page.locator(".sc-rest .stw-week-scroll").waitFor();
  await assertShift();
  await spread(42,12);
  await page.locator(".sc-rest .sc-days").waitFor();
  assert.equal(await page.locator(".sc-days [aria-pressed=true]").getAttribute("data-week-anchor"),day);
  center = {x,y};
  await spread(16,21);
  await page.locator(".sc-rest .stw-week-scroll").waitFor();
  await assertShift();
  assert.equal(await page.locator(".sc-detail[open]").count(),0);
  assert.equal(await page.evaluate(()=>visualViewport.scale),1);
  if (engine===chromium) await session.detach();
}

async function checkRapidRegrab(page) {
  await page.getByRole("button",{name:"Month",exact:true}).click();
  await page.locator(".sc-rest .sc-days").waitFor();
  const session = engine === chromium ? await page.context().newCDPSession(page)
    : page._connection.toImpl(page).delegate._pageProxySession;
  const header = await page.locator(".sc-tools h1").boundingBox();
  const x = Math.round(header.x + header.width/2), y = Math.round(header.y + header.height/2);
  const points = half => [{x:x-half,y,id:1},{x:x+half,y,id:2}];
  const send = (type,half) => session.send("Input.dispatchTouchEvent",{
    type,touchPoints:type==="touchEnd" && engine===chromium ? [] : points(half),
  });
  await send("touchStart",40);
  await send("touchMove",45);
  await send("touchMove",51);
  await page.waitForFunction(()=>Number(document.querySelector(".sc-body").style.getPropertyValue("--sc-progress"))>.45);
  await page.evaluate(()=>{
    window.calendarRegrab = null;
    window.addEventListener("touchstart", () => {
      const body = document.querySelector(".sc-body");
      if (!window.calendarRegrab) window.calendarRegrab = {
        phase:body.dataset.scSettle,
        progress:Number(body.style.getPropertyValue("--sc-progress")),
      };
    }, {capture:true, once:true});
  });
  await send("touchEnd",51);
  await send("touchStart",40);
  const observed = await page.evaluate(()=>window.calendarRegrab);
  assert.equal(observed?.phase,"return");
  const before = observed.progress;
  assert.equal(await page.locator(".sc-body").getAttribute("data-sc-settle"),null);
  const grabbed = await page.locator(".sc-body").evaluate(el=>Number(el.style.getPropertyValue("--sc-progress")));
  assert.ok(grabbed>0 && grabbed<=before,`regrab inherits the live returning frame (${before} → ${grabbed})`);
  await send("touchMove",43);
  await send("touchMove",48);
  const settled = await watchSettlement(page, true);
  await send("touchEnd",48);
  await settled();
  await page.locator(".sc-rest .stw-week-scroll").waitFor();
  assert.equal(await page.locator(".stw-week-head [aria-pressed=true]").getAttribute("aria-label"),"Fri, Dec 18");
  await page.getByRole("group",{name:"Friday, December 18, 2026",exact:true})
    .getByRole("group",{name:"10:55 AM to 6:55 PM",exact:true}).waitFor();
  assert.equal(await page.locator(".sc-detail[open]").count(),0);
  assert.equal(await page.evaluate(()=>visualViewport.scale),1);
  if (engine===chromium) await session.detach();
}

async function checkScrollHandoff(page) {
  const session = engine === chromium ? await page.context().newCDPSession(page)
    : page._connection.toImpl(page).delegate._pageProxySession;
  const send = (type,touchPoints) => session.send("Input.dispatchTouchEvent",{type,touchPoints});
  await page.getByRole("button",{name:"Week",exact:true}).press("Enter");
  const grid = page.locator(".sc-rest .stw-week-scroll");
  await grid.waitFor();
  const surface = page.locator(".sc-main");
  assert.equal(await surface.evaluate(el=>getComputedStyle(el).touchAction),"none");
  assert.equal(await grid.evaluate(el=>getComputedStyle(el).touchAction),"none");
  await grid.evaluate(el=>{el.scrollTop=0;});
  const box = await grid.boundingBox();
  const x = Math.round(box.x+box.width/2), y = Math.round(box.y+box.height*.68);
  const point = yy => [{x:x-42,y:yy,id:1}];
  const points = (span,yy) => [{x:x-span,y:yy,id:1},{x:x+span,y:yy,id:2}];
  const drag = async () => {
    await send("touchStart",point(y));
    for(const delta of [10,20,30,42]) await send("touchMove",point(y-delta));
  };
  const scale = await page.evaluate(()=>visualViewport.scale);
  await drag();
  assert.ok(await grid.evaluate(el=>el.scrollTop>15),"one finger scrolls the timed grid");
  await send("touchEnd",engine===webkit ? point(y-42) : []);
  assert.equal(await page.locator(".sc-detail[open]").count(),0);
  assert.equal(await page.locator(".stw-week-head [aria-pressed=true]").getAttribute("aria-label"),"Fri, Dec 18");
  await grid.evaluate(el=>{el.scrollTop=0;});
  await drag();
  assert.ok(await grid.evaluate(el=>el.scrollTop>15),"grid has visibly moved before second contact");
  await send("touchStart",points(42,y-42));
  for(const span of [34,26,18,12]) await send("touchMove",points(span,y-42));
  await send("touchEnd",engine===webkit ? points(12,y-42) : []);
  await page.locator(".sc-rest .sc-days").waitFor();
  assert.equal(await page.locator(".sc-days [aria-pressed=true]").getAttribute("data-week-anchor"),"2026-12-18");
  assert.equal(await page.locator(".sc-detail[open]").count(),0);
  assert.equal(await page.evaluate(()=>visualViewport.scale),scale);
  await page.getByRole("button",{name:"Week",exact:true}).press("Enter");
  await grid.waitFor();
  await page.getByRole("group",{name:"Friday, December 18, 2026",exact:true})
    .getByRole("group",{name:"10:55 AM to 6:55 PM",exact:true}).waitFor();
  await page.getByRole("button",{name:"Month",exact:true}).press("Enter");
  await page.locator(".sc-rest .sc-days").waitFor();
  assert.equal(await page.locator(".sc-days [aria-pressed=true]").getAttribute("data-week-anchor"),"2026-12-18");
  assert.ok(await page.evaluate(()=>document.body.dispatchEvent(
    new WheelEvent("wheel",{ctrlKey:true,bubbles:true,cancelable:true}))),"browser zoom outside Calendar is uncanceled");
  if (engine===chromium) await session.detach();
}

async function checkPinchLeadIn(page) {
  const session = engine === chromium ? await page.context().newCDPSession(page)
    : page._connection.toImpl(page).delegate._pageProxySession;
  const place = async selector => {
    const box = await page.locator(selector).boundingBox();
    return {x: Math.round(box.x + box.width/2), y: Math.round(box.y + box.height/2)};
  };
  let center;
  const send = (type, half) => session.send("Input.dispatchTouchEvent", {
    type, touchPoints: type==="touchEnd" && engine===chromium ? [] :
      [{x:center.x-half,y:center.y,id:1},{x:center.x+half,y:center.y,id:2}],
  });
  const frame = () => page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
    const body = document.querySelector(".sc-body");
    const hour = document.querySelector(".stw-week-scroll")?.style.getPropertyValue("--stw-hour");
    resolve({
      p:Number(body.style.getPropertyValue("--sc-progress")),
      alpha:Number(body.style.getPropertyValue("--sc-arrive-alpha")),
      cut:Number.parseFloat(body.style.getPropertyValue("--sc-cut-top")),
      height:body.getBoundingClientRect().height,
      hour:Number.parseFloat(hour),
    });
  }))));
  const checkAperture = (frames, raw) => {
    assert.ok(frames[0].p>0 && frames[0].p<raw[0]*.5, JSON.stringify(frames));
    assert.ok(frames[0].alpha>0 && frames[0].alpha<.08, "the first revealed strip starts translucent");
    const direction = Math.sign(frames.at(-1).height-frames[0].height);
    for (let i=1;i<frames.length;i++) {
      const a=frames[i-1], b=frames[i];
      assert.ok(b.p>a.p && b.p<raw[i] && b.alpha>a.alpha && b.cut<a.cut, JSON.stringify(frames));
      assert.ok(direction*(b.height-a.height)>=0, "the body follows touch monotonically");
    }
  };

  // Start on a different week from the selected Dec 18 row.
  await page.getByRole("button",{name:"Month",exact:true}).click();
  await page.locator(".sc-rest .sc-days").waitFor();
  const rowTop = await page.locator('[data-week-anchor="2026-12-18"]').evaluate(el =>
    el.getBoundingClientRect().top-el.closest(".sc-rest").getBoundingClientRect().top);
  center=await place('[data-week-anchor="2026-12-01"]');
  center.x=Math.round(page.viewportSize().width/2);
  await send("touchStart",80);
  await send("touchMove",84);
  assert.equal(await page.locator(".sc-transfer").count(),0,"spread stays inside the v108 dead zone");
  const month=[];
  for (const half of [85,86,87,88]) {
    await send("touchMove",half);
    month.push(await frame());
  }
  checkAperture(month,[85,86,87,88].map(half=>(half/80-1.06)/.4));
  assert.ok(Math.abs(month[0].cut/(1-month[0].p)-rowTop)<=2, `the aperture starts at the selected row (${month[0].cut/(1-month[0].p)} vs ${rowTop})`);
  await send("touchMove",80);
  await send("touchEnd",80);
  await page.locator(".sc-rest .sc-days").waitFor();

  await page.getByRole("button",{name:"Week",exact:true}).click();
  await page.locator(".sc-rest .stw-week-scroll").waitFor();
  center=await place(".stw-week-scroll");
  const openingHour=(await frame()).hour;
  await send("touchStart",80);
  let previous=openingHour;
  for (const half of [79,78,77]) {
    await send("touchMove",half);
    const {hour}=await frame();
    assert.ok(hour<previous && hour>openingHour*half/80,"grid zoom follows each initial movement at lower gain");
    previous=hour;
  }
  const week=[];
  for (const half of [45,44,43]) {
    await send("touchMove",half);
    week.push(await frame());
  }
  checkAperture(week,[45,44,43].map(half=>(26-openingHour*half/80)/11));
  console.log(engine.name(),page.viewportSize().width,"lead-in",JSON.stringify({month,week}));
  await send("touchMove",80);
  await send("touchEnd",80);
  await page.locator(".sc-rest .stw-week-scroll").waitFor();
  assert.equal(await page.locator(".stw-week-head [aria-pressed=true]").getAttribute("aria-label"),"Fri, Dec 18");
  await page.getByRole("group",{name:"Friday, December 18, 2026",exact:true})
    .getByRole("group",{name:"10:55 AM to 6:55 PM",exact:true}).waitFor();
  assert.equal(await page.locator(".sc-detail[open]").count(),0);
  assert.equal(await page.evaluate(()=>visualViewport.scale),1);
  if (engine===chromium) await session.detach();
}

async function watchSettlement(page, commit) {
  // Await the moving layer while the gesture is still held. The touch command
  // can return before React mounts the transfer.
  const layer = page.locator(commit ? ".sc-transfer" : ".sc-base");
  await layer.evaluate(layer=>{
    const card = layer?.querySelector(".sc-selected");
    const row = layer?.querySelector(".sc-days [aria-pressed=true]");
    const samples = [];
    let frame;
    const sample = () => {
      if (!layer?.isConnected) return;
      const active = layer.classList.contains("sc-rest");
      samples.push({
        settled:active, height:layer.offsetHeight, top:layer.closest(".sc-body").getBoundingClientRect().top,
        card:card?.offsetTop, row:row?.offsetTop,
      });
      if (!active) frame=requestAnimationFrame(sample);
    };
    sample();
    window.readCalendarSettlement = () => {
      cancelAnimationFrame(frame);
      if (!samples.at(-1)?.settled) sample();
      return samples;
    };
  });
  return async () => {
    await page.locator(".sc-rest").waitFor();
    const samples = await page.evaluate(()=>window.readCalendarSettlement());
    const settled = samples.at(-1);
    const moving = samples.findLast(frame=>!frame.settled);
    assert.ok(settled?.settled && moving, JSON.stringify(samples));
    for (const field of ["height","top","card","row"]) {
      if (moving[field] == null || settled[field] == null) continue;
      assert.ok(Math.abs(settled[field]-moving[field]) <= 2,
        `Calendar ${field} jumps at settlement (${moving[field]} → ${settled[field]})`);
    }
  };
}
