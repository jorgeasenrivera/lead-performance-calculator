import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
const {chromium,webkit}=await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine=process.env.FEEL_BROWSER==="webkit"?webkit:chromium;
const browser=await engine.launch(engine===webkit?{}:{...(process.env.FEEL_CHROME ? {executablePath:process.env.FEEL_CHROME} : {}),args:["--no-sandbox"]});
const base=process.env.PROBE_EVIDENCE_DIR || "/tmp/sage-sales-home-layout";
await mkdir(base,{recursive:true});

const mockPort=process.env.PROPOSAL_MOCK_PORT || "5433";
const appUrl = process.env.FEEL_URL || "http://127.0.0.1:5590";
assert.match(appUrl, /^http:\/\/127\.0\.0\.1:\d+\/?$/, "Join checks may only run against a disposable local app");
const identity=await fetch("http://127.0.0.1:"+mockPort+"/rest/v1/floor_people").then(r=>r.json()).then(r=>r[0].person_id);
const measurements=[];
// A tab change alone is insufficient: on #659 a trusted drag exposed two
// discontinuous rails. WebKit exercises the JS recognizer, not native scrolling.
async function checkRailSwipe(page) {
  const session = engine === chromium ? await page.context().newCDPSession(page) : null;
  async function send(type,x,y) {
    const end = type === "touchEnd" || type === "touchCancel";
    if (session) return session.send("Input.dispatchTouchEvent",{type,touchPoints:end ? [] : [{x,y,id:1}]});
    await page.evaluate(({type,x,y,end}) => {
      if(type==="touchStart") window.swipeStart = document.elementFromPoint(x,y);
      const event=new Event(type.toLowerCase(),{bubbles:true,cancelable:true});
      const point={clientX:x,clientY:y};
      Object.defineProperties(event,{touches:{value:end?[]:[point]},changedTouches:{value:[point]}});
      window.swipeStart.dispatchEvent(event);
      if(end) delete window.swipeStart;
    },{type,x,y,end});
  }
  try {
    for(const [reverse,cancel] of [[false,true],[false,false],[true,false]]) {
      const rail=await page.locator(reverse?".sf-pane-floor.on .mcf-track":".sf-pane-home.on .mc-rail").boundingBox();
      const dock=await page.locator(".ar-ind").boundingBox();
      const x=Math.round(rail.width*(reverse?.25:.78)),y=Math.round(rail.y+rail.height/2);
      const step=(reverse?1:-1)*Math.round(page.viewportSize().width*.08);
      // Same target, registered after the recognizer. Read in the move event,
      // before Playwright can yield to the first animation frame.
      await page.locator(".sf-panes").evaluate(panes=>{
        // Effective text size includes the pane zoom, circle and glyph scales.
        window.railType=node=>{
          const text=node.querySelector("[data-rail-initials]") || node.querySelector(".sbp-mark") || node;
          const style=getComputedStyle(text);
          const width=node.getBoundingClientRect().width;
          return {width,em:parseFloat(style.fontSize)*(parseFloat(style.scale)||1)*width/parseFloat(getComputedStyle(node).width)};
        };
        window.firstLift=null;
        panes.addEventListener("touchmove",function sample(){
          const layer=document.querySelector("[data-swipe-rail]");
          if(!layer)return;
          panes.removeEventListener("touchmove",sample);
          const source=panes.querySelector(".sf-pane.on [data-lifted-line]");
          const rect=node=>{const r=node.getBoundingClientRect();return [r.x,r.y,r.width,r.height]};
          window.firstLift={source:rect(source),copy:rect(layer),
            original:railType(source.querySelector("[data-id]")),carried:railType(layer.children[1]),
            stream:layer.firstElementChild.style.width,
            badges:[...layer.children].slice(1).map(face=>face.style.transform)};
        },{passive:true});
      });
      await send("touchStart",x,y);
      for(let i=1;i<=5;i++) {
        await send("touchMove",x+i*step,y);
        await page.evaluate(()=>new Promise(requestAnimationFrame));
      }
      const first=await page.evaluate(()=>window.firstLift);
      assert(first && first.copy.every((value,i)=>Math.abs(value-first.source[i])<1), JSON.stringify(first));
      assert(first.stream && first.badges.length && first.badges.every(Boolean));
      assert(Math.abs(first.original.em-first.carried.em)<.08,"initials must match at lift "+JSON.stringify(first));
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const mid=await page.evaluate(()=>{
        const bounds=s=>document.querySelector(s)?.getBoundingClientRect();
        const panes=document.querySelector(".sf-panes"),shell=bounds("[data-swipe-rail]");
        return {progress:panes.scrollLeft/panes.clientWidth, left:shell?.x, height:shell?.height,
          home:bounds(".mc-rail").height, floor:bounds(".v108-floor-rail .mcf-track").height,
          type:[".mc-rail [data-id]",".mcf-track [data-id]","[data-swipe-rail] > span:nth-child(2)"]
            .map(selector=>railType(document.querySelector(selector))),
          paint:[".mc-rail",".v108-floor-rail .mcf-track","[data-swipe-rail]"].map(selector=>{
            const style=getComputedStyle(document.querySelector(selector));
            return [style.backgroundColor,style.borderTopColor,style.backgroundImage,style.opacity];
          }),
          pill:bounds(".ar-ind").x, hidden:document.querySelectorAll("[data-lifted-line]").length};
      });
      const [home,floor,copy]=mid.type;
      const progress=(copy.width-home.width)/(floor.width-home.width);
      assert(Math.abs(copy.em-(home.em+(floor.em-home.em)*progress))<.08,"swipe initials follow the badge "+JSON.stringify(mid.type));
      assert.deepEqual(mid.paint[0],mid.paint[1],"Home surface matches Floor");
      assert.deepEqual(mid.paint[2],mid.paint[1],"carried surface matches Floor");
      assert.equal(mid.hidden,2,"one shared rail replaces both endpoints while dragging");
      assert(Math.abs(mid.left)<1, "swipe rail must remain flush "+JSON.stringify({reverse,cancel,mid}));
      assert(mid.progress>.25 && mid.progress<.75, "swipe must follow contact "+JSON.stringify({reverse,cancel,mid}));
      assert(Math.abs(mid.height-(mid.home+(mid.floor-mid.home)*mid.progress))<1);
      assert(Math.abs(mid.pill-dock.x-(mid.progress-Number(reverse))*dock.width)<2);
      // Switching tabs must not snap the scroller ahead of the moving rail.
      await page.evaluate(({home,floor})=>{
        const panes=document.querySelector(".sf-panes");
        window.releaseErrors=[];
        // Catch a snap at the tab commit even when the next rAF comes
        // after the whole transition. Also compare each rail pose as written.
        const shell=document.querySelector("[data-swipe-rail]");
        const observer=new MutationObserver(()=>{
          if(!shell.isConnected){observer.disconnect();return;}
          const k=(shell.getBoundingClientRect().height-home)/(floor-home);
          window.releaseErrors.push(Math.abs(panes.scrollLeft-k*panes.clientWidth));
        });
        observer.observe(panes,{attributes:true,attributeFilter:["class"]});
        observer.observe(shell,{attributes:true,attributeFilter:["style"]});
        observer.observe(document.body,{childList:true});
      },{home:mid.home,floor:mid.floor});
      await send(cancel?"touchCancel":"touchEnd",x+5*step,y);
      await page.waitForFunction(home=>document.querySelector(home?".sf-pane-home.on":".sf-pane-floor.on")
        && !document.querySelector("[data-swipe-rail],[data-lifted-line],.sf-ramp"),reverse||cancel);
      const errors=await page.evaluate(()=>window.releaseErrors);
      assert(errors.length && Math.max(...errors)<2,"pane/rail release drift in px "+JSON.stringify(errors));
      assert.equal(await page.locator(".floor-roster-toggle[aria-expanded=true]").count(),0);
    }
  } finally { await session?.detach(); }
}

// Reverse across the inert trailing edge in the first frame of a crossing.
// A final Floor selection alone would miss dropped intermediate swipes.
async function checkInterrupt(page) {
  await page.getByRole("tab",{name:"Live Floor"}).click();
  await page.waitForFunction(()=>document.querySelector(".sf-pane-floor.on") && !document.querySelector(".sf-ramp"));
  const result=await page.evaluate(async()=>{
    const stack=document.querySelector(".ar-stack"),pill=document.querySelector(".ar-ind");
    const frame=()=>new Promise(requestAnimationFrame);
    const at=()=>document.querySelector(".ar-tab.on").textContent;
    const pos=()=>{ const r=pill.getBoundingClientRect(); return r.left/r.width; };
    const send=(node,type,x)=>{
      const event=new Event("touch"+type,{bubbles:true,cancelable:true}), point={clientX:x,clientY:220};
      Object.defineProperties(event,{touches:{value:type==="end"?[]:[point]},changedTouches:{value:[point]}});
      node.dispatchEvent(event);
    };
    send(stack,"start",280);send(stack,"move",145);
    for(let i=0;i<60&&!stack.classList.contains("ar-dragging");i++)await frame();
    const held=stack.querySelector(".ar-nxt > .q-page.sf").getBoundingClientRect().left;
    // A busy WebKit frame can span the entire crossing. Acquire the actual
    // incoming pane on mount, before the first paint, with the same frame cap.
    await new Promise((resolve,reject)=>{
      let raf, frames=0;
      const observer=new MutationObserver(check);
      function check(){
        if(!stack.classList.contains("x") && frames<60)return;
        observer.disconnect();
        cancelAnimationFrame(raf);
        if(stack.classList.contains("x"))resolve();
        else reject(new Error("Phone crossing never mounted"));
      }
      function tick(){ frames++; if(frames===60)check(); else raf=requestAnimationFrame(tick); }
      observer.observe(stack,{attributes:true,attributeFilter:["class"]});
      raf=requestAnimationFrame(tick);
      send(stack,"end",145);
    });
    const line=stack.querySelector(".ar-in > .q-page.sf");
    const target=document.elementFromPoint(55,220),first=at();
    send(target,"start",55);
    const before=line.getBoundingClientRect().x,slot=pos();
    send(target,"move",80);
    for(let i=0;i<8&&!stack.classList.contains("ar-dragging");i++)await frame();
    const moved=line.getBoundingClientRect().x-before,delta=(slot-pos())*innerWidth;
    send(target,"move",195);send(target,"end",195);
    return {first,held,width:innerWidth,before,moved,delta,inside:stack.contains(target)};
  });
  assert.equal(result.first,"Phone Line");
  assert(Math.abs(result.held-(result.width-135))<2 && Math.abs(result.before-result.held)<2, JSON.stringify(result));
  assert(result.inside && result.before>55 && Math.abs(result.moved-25)<2 && Math.abs(result.delta-25)<2, JSON.stringify(result));
  await page.waitForFunction(()=>document.querySelector(".ar-tab.on").textContent==="Live Floor" &&
    !document.querySelector(".ar-stack.x,.ar-dragging,.ar-fly,.ar-room>.q-page.sf[style*='translate:']"));
  await page.getByRole("tab",{name:"Home",exact:true}).click();
  await page.waitForFunction(()=>document.querySelector(".sf-pane-home.on") && !document.querySelector(".sf-ramp"));
}

async function pageLightCheck(page, light, moving) {
  await page.waitForFunction(() => !!document.querySelector(".sh-rail-light")?.style.transform);
  const initial = await light.evaluate(el=>el.style.transform);
  if (moving) {
    await page.waitForFunction(value => document.querySelector(".sh-rail-light").style.transform !== value, initial);
  } else {
    const unchanged = await light.evaluate(async el=>{
      const first = el.style.transform;
      await new Promise(resolve => setTimeout(resolve, 160));
      return el.style.transform === first;
    });
    assert.ok(unchanged, "Reduced motion leaves the Home queue lights at the cap");
  }
}
try {
  for(const [width,height] of [[393,852],[320,844]]) {
    const c=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:"reduce",serviceWorkers:"block",timezoneId:"America/New_York"});
    await c.route("**/rest/v1/floor_public?**",async route=>{
      if(route.request().method()!=="GET")return route.continue();
      const response=await route.fetch({maxRetries:1,timeout:8000}), payload=await response.json();
      const seeded=x=>x?.data?.line?{...x,data:{...x.data,line:[
        {id:"fictional-ahead",label:"Morgan Demo",status:"waiting",joinedAt:"2026-12-18T14:00:00Z"},
        ...x.data.line.filter(row=>row.id!==identity).slice(0,1),

      ]}}:x;
      await route.fulfill({response,json:Array.isArray(payload)?payload.map(seeded):seeded(payload)});
    });
    if (width === 393) await c.route("**/rest/v1/app_data?**", async route => {
      if (route.request().method() !== "GET") return route.continue();
      const response = await route.fetch({maxRetries:1,timeout:8000});
      const data = await response.json().catch(()=>null);
      if (!response.ok() || !Array.isArray(data)) return route.fulfill({response});
      const rows = data.map(row => {
        if (row.key === "lpc:config:v2" && row.value?.stores) return {...row,value:{...row.value,
          stores:row.value.stores.map(store=>store.id==="sage-demo"?{...store,activityStandards:{
            ...store.activityStandards,minCalls:16,minVideos:2,
          }}:store)}};
        if (row.key === "lpc:board:sage-demo:act:2026-12-18" && row.value) return {...row,value:{...row.value,
          "dev okonjo":{calls:12,video:2,tasks:8,tasksPosted:10,uploadedAt:"2026-12-18T15:30:00Z"}}};
        if (row.key === "lpc:board:sage-demo:act:2026-12-17" && row.value) return {...row,value:{...row.value,
          "dev okonjo":{calls:16,video:2,rocked:true}}};
        if (row.key === "lpc:board:sage-demo:act:2026-12-16" && row.value) return {...row,value:{...row.value,
          "dev okonjo":{calls:15,video:2,rocked:true}}};
        return row;
      });
      return route.fulfill({response,json:rows});
    });
    const p=await c.newPage();
    await p.addInitScript(()=>document.addEventListener("DOMContentLoaded",()=>document.documentElement.style.setProperty("--satx","51px")));
    await p.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await p.addInitScript(()=>localStorage.setItem("lpc:last-view","sage-demo"));
    await p.goto(appUrl);
    await p.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
    await p.locator('input[type=password]').fill("x");
    await p.getByRole("button",{name:"Sign in",exact:true}).click();
    for(const name of ["Close the round-up","Back to work"]) await p.addLocatorHandler(p.getByRole("button",{name,exact:true}),x=>x.press("Enter"));
    await p.locator(".sh-week-scroll").waitFor();
    await p.locator(".mc-railw").waitFor();
    for(const [text,scale] of [["Normal","1"],["Large","1.15"],["Largest","1.3"]]) {
      await p.getByRole("button",{name:"You and help"}).click();
      const settings=p.getByRole("dialog",{name:"Settings"});
      await settings.getByRole("radio",{name:text,exact:true}).click();
      await settings.getByRole("button",{name:"Close",exact:true}).click();
      await p.evaluate(()=>document.fonts.ready);
      const dir=base+"/captures";
      await mkdir(dir,{recursive:true});
      const file=dir+"/"+engine.name()+"-"+width+"-"+text;
      const get=()=>p.evaluate(()=>Object.fromEntries([".sh-week-scroll",".sh-pace",".sh-today",".ar-bar"].map(key=>{
        const box=document.querySelector(key)?.getBoundingClientRect();return [key,box&&{x:box.x,width:box.width,height:box.height}];
      })));
      if ((width===393 && text==="Normal") || (width===320 && text==="Largest")) {
        await p.emulateMedia({reducedMotion:"no-preference"});
        await p.waitForSelector(".ar-stack:not([data-sales-motion-root]) .mc-railw");
        await checkRailSwipe(p);
        await checkInterrupt(p);
      }
      await p.emulateMedia({reducedMotion:text==="Large" ? "no-preference" : "reduce"});
      // Wait for the app's media-query listener before sampling queue paint.
      await p.waitForFunction(reduced =>
        document.querySelector(".ar-stack")?.hasAttribute("data-sales-motion-root") === reduced, text !== "Large");
      const rail=p.getByRole("button",{name:/Up line, off the floor\. Morgan is up next\. Open Live Floor/i});
      await rail.waitFor();
      const light = rail.locator(".sh-rail-light").first();
      await light.waitFor();
      await pageLightCheck(p, light, text === "Large");
      if (text==="Large") await checkRailSwipe(p);
      const profile = await p.locator(".owned-badge").evaluate(el=>({
        dimensions: [el.offsetWidth,el.offsetHeight], border:getComputedStyle(el).borderColor,
        background:getComputedStyle(el).backgroundColor, inner:el.querySelectorAll(".sbp-mark").length,
      }));
      assert.deepEqual(profile,{dimensions:[36,36],border:"rgb(255, 240, 187)",background:"rgb(241, 215, 137)",inner:0});
      const referenceStyles = await p.locator(".sh-home-v108").evaluate(home=>{
        const css = (selector, pseudo) => getComputedStyle(home.querySelector(selector),pseudo);
        return {
          weight:getComputedStyle(home).fontWeight,
          rail:css(".mc-rail").backgroundColor,
          rim:css(".mc-rail").borderRightColor,
          leftStroke:css(".mc-rail").borderLeftWidth,
          dots:css(".sh-rail-light").backgroundSize,
          thumb:css(".sh-mode","::before").boxShadow,
          day:css(".sh-week-day[aria-current]").boxShadow,
        };
      });
      assert.deepEqual(referenceStyles,{
        weight:"500", rail:"rgb(0, 0, 0)", rim:"rgb(130, 156, 130)", leftStroke:"0px",
        dots:"80px 100%", thumb:"rgba(126, 77, 41, 0.25) 0px -3px 0px 0px inset",
        day:"rgba(126, 77, 41, 0.25) 0px -3px 0px 0px inset",
      });
      const switcher = p.locator(".sh-mode");
      const pace = switcher.getByRole("button",{name:"Pace",exact:true});
      const position = switcher.getByRole("button",{name:"Position",exact:true});
      const border = await pace.boundingBox();
      await p.mouse.move(border.x + border.width/2, border.y + border.height/2);
      await p.mouse.down();
      assert.equal(await pace.evaluate(el=>getComputedStyle(el).filter),"brightness(1.1)");
      await p.mouse.up();
      assert.equal(await pace.evaluate(el=>getComputedStyle(el).filter),"none");
      await switcher.evaluate(el=>{
        el.dataset.probeThumbRuns = "0";
        el.addEventListener("transitionrun", event=>{
          if (event.pseudoElement === "::before" && event.propertyName === "transform") {
            el.dataset.probeThumbRuns = String(Number(el.dataset.probeThumbRuns) + 1);
          }
        },{once:true});
      });
      const graph = p.locator(".sh-pace .mc-trail");
      await graph.evaluate(el => { el.dataset.probeOriginalChart = "true"; });
      await position.click();
      await position.and(p.locator("[aria-pressed=true]")).waitFor();
      const thumbAtEnd = () => {
        const thumb = getComputedStyle(document.querySelector(".sh-mode"),"::before");
        return Math.abs(new DOMMatrix(thumb.transform).m41 - Number.parseFloat(thumb.width)) < 1;
      };
      await p.waitForFunction(thumbAtEnd);
      assert.equal(await switcher.getAttribute("data-probe-thumb-runs"),text === "Large" ? "1" : "0");
      const home=p.locator(".sh-home-v108");
      assert.equal(await p.locator(".sh-position").evaluate(el=>getComputedStyle(el).animationName),"none");
      await pace.click();
      await p.waitForFunction(() => {
        const thumb = getComputedStyle(document.querySelector(".sh-mode"),"::before");
        return Math.abs(new DOMMatrix(thumb.transform).m41) < 1;
      });

      assert.equal(await rail.locator(`[data-id="${identity}"]`).count(),0);
      for(const selector of [".mc-spine",".mc-aurora",".mc-pts"]) assert.equal(await p.locator(`.sh-home-v108 ${selector}`).count(),0);
      assert.equal(await graph.getAttribute("data-probe-original-chart"),"true");
      const restored=await graph.evaluate(el=>[getComputedStyle(el).opacity,getComputedStyle(el).transform,
        ...Array.from(el.querySelectorAll(".area,.todaydot"),node=>getComputedStyle(node).animationName)]);
      assert.deepEqual(restored.slice(0,2),["1","none"]);
      assert.ok(restored.slice(2).every(value=>value==="none"));
      const hero = await home.locator(".sh-pace").evaluate(el=>({
        background:getComputedStyle(el).backgroundImage,
        overlays:["::before","::after"].map(pseudo=>getComputedStyle(el,pseudo).content),
      }));
      assert.ok(hero.background.includes("forest-grain.webp"));
      assert.ok(!hero.background.includes("repeating-linear-gradient"));
      assert.deepEqual(hero.overlays,["none","none"]);
      const candidate=await get();
      assert.ok(candidate[".sh-week-scroll"].width > width*.84);
      if(text==="Normal" && width===393) {
        assert.ok(Math.abs(candidate[".sh-week-scroll"].width-361)<2);
        assert.ok(Math.abs(candidate[".ar-bar"].width-365)<2);
      }
      const target=await home.locator(".sh-coaching-target").evaluate(el=>[el.offsetWidth,el.offsetHeight]);
      assert.deepEqual(target,[18,18]);
      assert.equal(await home.locator(".sh-rates svg").evaluate(el=>getComputedStyle(el).color),"rgb(247, 209, 138)");
      await p.screenshot({path:file+"-home.png",animations:"disabled"});
      await p.getByRole("button",{name:"Coaching"}).click();
      const coaching=p.getByRole("dialog",{name:"Coaching"});
      await coaching.getByRole("heading",{name:"Today’s standards"}).waitFor();
      const handset=await coaching.locator(".sh-coaching-icon").first().locator("svg circle").evaluateAll(nodes=>
        nodes.map(dot=>[Math.floor(Number(dot.getAttribute("cx"))*7/18),Math.floor(Number(dot.getAttribute("cy"))*7/18)]));
      const originalHandset=["0110000","1110000","1100000","0110000","0011011","0001111","0000110"];
      assert.deepEqual(handset,originalHandset.flatMap((row,y)=>[...row].flatMap((pixel,x)=>pixel==="1"?[[x,y]]:[])));

      const style=await coaching.evaluate(el=>({
        background:getComputedStyle(el).backgroundColor,
        height:el.getBoundingClientRect().height,
        rows:el.querySelectorAll(".sh-coaching-icon").length,
        disclosure:el.querySelector("details").open,
      }));
      assert.equal(style.background,"rgb(249, 245, 233)");
      assert.equal(style.rows,4);
      assert.equal(style.disclosure,false);
      if (width===393 && text==="Normal") assert.ok(Math.abs(style.height-385)<1);
      await p.screenshot({path:file+"-coaching-closed.png",animations:"disabled"});
      if (width === 393) {
        for (const value of ["12 / 16","2 / 2","Not yet","Manager confirms"])
          await coaching.getByText(value,{exact:true}).waitFor();
      }

      assert.ok(await coaching.getByText("Coaching points are separate from leaderboard units.").isVisible());
      await coaching.getByText("Points and seven-day history").click();
      await coaching.getByText("this month so far").waitFor();
      const score = coaching.locator('.mc-ptshead .led-dot[style*="rgb(106, 49, 41)"]').first();
      await score.waitFor();
      assert.equal(await score.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(106, 49, 41)");
      assert.equal(await coaching.locator('ul[aria-label="Graded missed standards"] li').filter({hasText:"2026-12-18:"}).count(),0);
      if (width === 393) {
        await coaching.getByRole("list",{name:"Graded missed standards"}).getByText("2026-12-16: calls",{exact:true}).waitFor();
        const streak = coaching.getByText("CLEAN 1 DAY RUNNING",{exact:true});
        await streak.waitFor();
        assert.equal(await streak.evaluate(el=>getComputedStyle(el).color),"rgb(41, 69, 55)");
      }
      await p.screenshot({path:file+"-coaching.png",animations:"disabled"});
      await p.keyboard.press("Escape");
      assert.equal(await p.getByRole("button",{name:"Coaching"}).evaluate(el=>document.activeElement===el),true);
      if (text === "Large") await p.evaluate(() => {
        window.carry = [];
        const observe = () => {
          const rail = document.querySelector(".sf-pane-floor.on .mcf-track");
          if (rail) {
            const r = rail.getBoundingClientRect();
            window.carry.push([r.x, r.width, r.height,railType(rail.querySelector(".mcf-pip.hd"))]);
            if (!rail.parentElement.dataset.carry) return;
          }
          requestAnimationFrame(observe);
        };
        requestAnimationFrame(observe);
      });
      await rail.click();
      await p.getByRole("tab",{name:"Live Floor"}).and(p.locator("[aria-selected=true]")).waitFor();
      await p.waitForFunction(() => !document.querySelector(".sf-pane-floor.on [data-carry]"));
      const expanded = p.locator(".sf-pane-floor.on .v108-floor-rail .mcf-track");
      // Exercise the next-up cascade in the same mounted theme without changing queue state.
      const surfaces = await expanded.evaluate(floor=>{
        const home=document.querySelector(".sf-pane-home .mc-rail"), next=home.cloneNode(false);
        next.removeAttribute("data-away");
        next.classList.add("up");
        next.style.position="absolute";
        home.after(next);
        try {
          return [floor,home,next].map(node=>{
            const s=getComputedStyle(node);
            return [s.backgroundColor,s.borderTopColor,s.backgroundImage,s.opacity,s.boxShadow];
          });
        } finally { next.remove(); }
      });
      assert.deepEqual(surfaces[1],surfaces[0]);
      assert.deepEqual(surfaces[2],surfaces[0]);
      const strip = await expanded.boundingBox();
      assert(Math.abs(strip.x)<1 && Math.abs(strip.height-88)<1);
      const lead = expanded.locator(".mcf-pip.hd");
      assert(Math.abs((await lead.boundingBox()).width-52)<1);
      assert.equal(await lead.locator("[data-floor-name]:visible").innerText(),"Morgan");
      if (text === "Large") {
        const frames = await p.evaluate(() => window.carry);
        const origin=await p.locator(".mc-rail .mc-pip.hd").evaluate(node=>railType(node));
        const destination=await lead.evaluate(node=>railType(node));
        for(const [,,,sample] of frames) {
          const k=(sample.width-origin.width)/(destination.width-origin.width);
          assert(Math.abs(sample.em-(origin.em+(destination.em-origin.em)*k))<.08,"tap initials follow the badge "+JSON.stringify(sample));
        }
        assert(frames.some(([x,w,h])=>Math.abs(x)<1 && w<strip.width && h>47 && h<87.9),
          "real expanding Up line between Home and Floor " + JSON.stringify(frames));
      }
      if(text==="Normal") {
        const dock = p.locator(".sales-room-dock");
        const dockStyle = await dock.evaluate(el=>({
          blur:getComputedStyle(el).backdropFilter,
          shadow:getComputedStyle(el).boxShadow,
          indicator:getComputedStyle(el.querySelector(".ar-ind"),"::before").boxShadow,
        }));
        assert.equal(dockStyle.blur,"blur(10px)");
        assert.match(dockStyle.shadow,/0px 9px 26px 0px/);
        assert.match(dockStyle.indicator,/0px 1px 0px 0px inset/);
        assert.ok(Math.abs((await dock.boundingBox()).width-candidate[".ar-bar"].width)<1);
        const wash = p.locator(".sales-room-phone-wash");
        await p.waitForFunction(()=>getComputedStyle(document.querySelector(".sales-room-phone-wash")).opacity==="0");
        await p.screenshot({path:file+"-floor.png",animations:"disabled"});
        const drag = (type, x) => p.locator(".ar-stack").evaluate((stack,{type,x})=>{
          const event=new Event(type,{bubbles:true});
          Object.defineProperties(event,{
            touches:{value:type==="touchcancel"?[]:[{clientX:x,clientY:170}]},
            changedTouches:{value:[{clientX:x,clientY:170}]},
          });
          stack.dispatchEvent(event);
        },{type,x});
        const start = Math.round(width * .8);
        await drag("touchstart",start);
        for(const fraction of [.25,.5]) {
          const distance=Math.round(width*fraction);
          await drag("touchmove",start-distance);
          await p.waitForFunction(value=>Math.abs(Number(getComputedStyle(document.querySelector(".sales-room-phone-wash")).opacity)-value)<.02,distance/width);
          const layers=await p.locator(".sales-room-ground").evaluate(el=>({
            forest:getComputedStyle(el).backgroundImage,
            phone:getComputedStyle(el.firstElementChild).backgroundImage,
            visible:el.getBoundingClientRect().width>=innerWidth-1,
          }));
          assert.ok(layers.visible && layers.forest.includes("forest-grain.webp") && layers.phone.includes("forest-grain.webp"));
          assert.equal(await p.getByRole("tab",{name:"Live Floor"}).getAttribute("aria-selected"),"true");
        }
        await drag("touchcancel",start);
        await p.waitForFunction(()=>getComputedStyle(document.querySelector(".sales-room-phone-wash")).opacity==="0");

        await p.getByRole("tab",{name:"Phone Line"}).click();
        await p.waitForFunction(()=>getComputedStyle(document.querySelector(".sales-room-phone-wash")).opacity==="1");
        assert.ok(Math.abs((await dock.boundingBox()).width-candidate[".ar-bar"].width)<1);
        assert.equal(await wash.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(19, 45, 60)");
        await p.screenshot({path:file+"-phone.png",animations:"disabled"});
      }
      await p.getByRole("tab",{name:"Home"}).click();
      // Hit-test Schedule only after Home finishes sliding into place.
      await p.waitForFunction(() => {
        const rail = document.querySelector(".sf-panes");
        const home = rail?.querySelector(".sf-pane-home.on");
        const selected = document.querySelector('[role="tab"][aria-label="Home"][aria-selected="true"]');
        return selected && home && !home.closest("[inert]") && Math.abs(rail.scrollLeft) <= 2 &&
          !rail.classList.contains("sf-ramp") && !document.querySelector(".ar-stack.x");
      });
      await p.locator('.sh-week-day[aria-current="date"]').click();
      await p.getByRole("button",{name:"Next month"}).waitFor();
      measurements.push({width,height,text,scale,candidate});
      console.log(engine.name(),width,text,"Home, off-floor rail, Coaching, Floor routing, Schedule PASS");
      // Start each preference case on Home, with a fresh mounted schedule.
      if (text !== "Largest") {
        await p.reload();
        await p.locator(".sh-week-scroll").waitFor();
        await p.locator(".mc-railw").waitFor();
      }
    }
    await c.unrouteAll({behavior:"wait"});
    await c.close();
  }
  // Linked Home remains available for every store room combination.
  for(const [name,rooms] of [
    ["floor-only-badge-arrival",{floor:true,line:false}],
    ["floor-only-scrolled",{floor:true,line:false}],
    ["floor-only-lot-refusal",{floor:true,line:false}],
    ["floor-only",{floor:true,line:false}],
    ["phone-only",{floor:false,line:true}],
    ["no-room",{floor:false,line:false}],
  ]) {
    const scrolled = name === "floor-only-scrolled";
    const movingJoin = scrolled || name === "floor-only-badge-arrival";
    const refused = name.endsWith("lot-refusal");
    const floorWrites = [];
    const queueWrites = [];
    const context=await browser.newContext({viewport:{width:scrolled?320:393,height:852},isMobile:true,hasTouch:true,reducedMotion:movingJoin?"no-preference":"reduce",serviceWorkers:"block"});
    await context.route(/\/rest\/v1\/(floor_public|queue_public)(?:\?|$)/,async route=>{
      if (!["GET","HEAD","OPTIONS"].includes(route.request().method())) {
        const target = route.request().url().includes("/floor_public") ? floorWrites : queueWrites;
        target.push(route.request().postDataJSON());
        // Keep this extra normal-motion scenario independent of the real
        // fixture write exercised by the following reduced-motion scenario.
        if (movingJoin && target === floorWrites) {
          assert.equal(route.request().method(),"PATCH");
          return route.fulfill({json:[{id:"fixture"}]});
        }
      }
      await route.continue();
    });
    if (refused) {
      await context.grantPermissions(["geolocation"]);
      await context.setGeolocation({latitude:40,longitude:-70,accuracy:5});
    }
    await context.route("**/rest/v1/app_data?**",async route=>{
      if(route.request().method()!=="GET" || !decodeURIComponent(route.request().url()).includes("lpc:config:v2")) return route.continue();
      const response=await route.fetch({maxRetries:1,timeout:8000});
      const payload=await response.json();
      const configure=row=>row?.value?.stores?{...row,value:{...row.value,stores:row.value.stores.map(store=>store.id==="sage-demo"?{...store,rooms,...(refused?{fence:{ring:[{lat:0,lng:0},{lat:0,lng:1},{lat:1,lng:1},{lat:1,lng:0}]}}:{})}:store)}}:row;
      await route.fulfill({response,json:Array.isArray(payload)?payload.map(configure):configure(payload)});
    });
    const disabledRequests=[];
    if (!rooms.floor) context.on("request",request=>{
      const {pathname}=new URL(request.url());
      if (pathname==="/rest/v1/floor_public" || (!rooms.line && pathname==="/rest/v1/queue_public")
        || (pathname==="/api/open-room" && (!rooms.line || request.postDataJSON()?.room!=="line"))) {
        disabledRequests.push(request.method()+" "+pathname);
      }
    });
    const page=await context.newPage();
    await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await page.addInitScript(scrolled=>{
      localStorage.setItem("lpc:last-view","sage-demo");
      localStorage.setItem("lpcf:pref:open:sage-demo","line");
      if (scrolled) {
        localStorage.setItem("lpcf:pref:text","1.3");
        document.addEventListener("DOMContentLoaded",()=>{
          document.documentElement.style.setProperty("--shell-inset-top","54px");
          document.documentElement.style.setProperty("--shell-inset-bottom","34px");
        });
      }
    },scrolled);
    await page.goto(appUrl);
    await page.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
    await page.locator('input[type=password]').fill("x");
    await page.getByRole("button",{name:"Sign in",exact:true}).click();
    for(const overlay of ["Close the round-up","Back to work"]) await page.addLocatorHandler(page.getByRole("button",{name:overlay,exact:true}),button=>button.press("Enter"));
    if(rooms.floor) {
      await page.getByRole("button",{name:/Up line.*Open Live Floor/}).waitFor();
      assert.equal(await page.locator(".sales-room-dock [role=tab]").count(),2);
      const dock=await page.locator(".sales-room-dock").boundingBox();
      assert.ok(Math.abs(dock.width-(scrolled?292:365))<2);
      await page.getByRole("button",{name:/Up line.*Open Live Floor/}).click();
      await page.getByRole("tab",{name:"Live Floor",selected:true}).waitFor();
      const join = page.getByRole("button",{name:"Join the floor",exact:true});
      await join.waitFor();
      assert.equal(await join.locator('.room-cue-pix[style*="walk.png"]').count(),0);
      assert.equal(await join.locator('.room-cue-pix[style*="arrow.png"]').count(),1);
      const entry=page.locator(".sf-pane-floor.on .v108-floor-entry-stage");
      await entry.getByRole("heading",{name:"Off the floor",exact:true}).waitFor();
      assert.equal(await entry.locator(".floor-entry-lamps i").count(),6);
      assert.equal(await entry.locator(".floor-entry-badge").count(),1);
      assert.equal(await entry.locator(".mcf-you").count(),0);
      if (movingJoin) {
        const toggle=entry.getByRole("button",{name:/Up line.*Show names/});
        await toggle.tap();
        const roster=page.getByRole("region",{name:"On the floor",exact:true});
        await roster.waitFor();
        const rail=await entry.locator(".mcf-track").boundingBox();
        assert(Math.abs(rail.x)<1 && Math.abs(rail.height-88)<1,"expanded Floor rail reaches left edge");
        assert((await entry.getByRole("button",{name:/Up line.*Hide names/}).boundingBox()).height>=44);
        assert.equal(await entry.locator("[data-floor-name]:visible").count(),await entry.locator(".mcf-pip").count());
        assert((await roster.locator("li strong").count())>0);
        await page.keyboard.press("Escape");
        await roster.waitFor({state:"hidden"});
        assert(await toggle.evaluate(el=>document.activeElement===el));
        await page.keyboard.press("Enter");
        await roster.waitFor();
        await page.keyboard.press("Escape");
      }
      const pane=page.locator(".sf-pane-floor.on > .sf-scroll");
      if (scrolled) {
        // Mobile WebKit has no Playwright wheel input. Scroll the same real overflow pane.
        if (engine===webkit) await pane.evaluate(el=>el.scrollBy(0,38));
        else {
          await page.mouse.move(130,310);
          await page.mouse.wheel(0,50);
        }
        await page.waitForFunction(()=>document.querySelector(".sf-pane-floor.on > .sf-scroll").scrollTop>30);
      }
      if (movingJoin) await page.evaluate(()=>{
        window.joinFrames=[];
        const watch=new MutationObserver(()=>{
          const badge=document.querySelector(".sf-pane-floor.on .mcf-you");
          if(!badge)return;
          watch.disconnect();
          function read(){
            const r=badge.getBoundingClientRect();
            const rail=badge.closest(".mcf-track").getBoundingClientRect();
            window.joinFrames.push({left:r.left,right:r.right,center:r.y+r.height/2,rail:rail.y+rail.height/2});
            if(badge.style.translate)requestAnimationFrame(read);
            else window.joinRest=true;
          }
          read();
        });
        watch.observe(document.body,{childList:true,subtree:true});
      });
      assert.deepEqual([floorWrites.length,queueWrites.length],[0,0],"Opening Floor from Home only navigates");
      if (!refused) await page.screenshot({path:base+"/"+engine.name()+(scrolled?"-scrolled":"")+"-floor-entrance.png",animations:"disabled"});
      const arrival = page.locator(".sf-pane-floor .mcf-title, .sf-pane-floor .v108-floor-status h2").filter({hasText:/You're (on the floor|up)/});
      if (refused) {
        await join.click();
        await page.getByText("Not on the lot yet",{exact:true}).waitFor();
        assert.equal(await arrival.count(),0);
        assert.deepEqual([floorWrites.length,queueWrites.length],[0,0]);
      } else {
        const preRail=await entry.locator(".mcf-track").boundingBox();
        const center=preRail.y+preRail.height/2;
        const scrollBefore=await pane.evaluate(el=>el.scrollTop);
        const response = page.waitForResponse(r=>r.url().includes("/rest/v1/floor_public") && r.request().method()==="PATCH");
        await join.click();
        assert.ok((await response).ok());
        await arrival.waitFor();
        assert.deepEqual([floorWrites.length,queueWrites.length],[1,0]);
        const signedIn = floorWrites[0].data.history.filter(entry=>entry.action==="signed-in" && entry.id===identity);
        assert.equal(signedIn.length,1);
        const self=page.locator(".sf-pane-floor.on .mcf-you");
        if (movingJoin) {
          await page.waitForFunction(()=>window.joinRest);
          const samples=await page.evaluate(()=>window.joinFrames);
          const end=await self.boundingBox();
          const scrollAfter=await pane.evaluate(el=>el.scrollTop);
          assert(samples.every(r=>Math.abs(r.center-center)<1 && Math.abs(r.rail-center)<1),
            "badge and rail stay on the entry centerline "+JSON.stringify({center,scrollBefore,scrollAfter,first:samples[0],last:samples.at(-1)}));
          assert(samples[0].right<=1,"badge starts beyond the left edge");
          assert(new Set(samples.filter(r=>r.left>0 && r.left<end.x-2).map(r=>Math.round(r.left))).size>=4,"distinct visible badge poses");
          assert(samples.every((r,i)=>!i||r.left>=samples[i-1].left-1),"no reverse jump");
          assert(Math.abs(samples.at(-1).left-end.x)<2,"badge settles in the real slot");
          assert.deepEqual([floorWrites.length,queueWrites.length],[1,0]);
        } else assert.equal(await self.evaluate(el=>el.style.translate),"");
        const [homeFace,floorFace]=await self.evaluate(floor=>{
          const home=document.querySelector(".sf-pane-home .mc-rail .mc-pip.you");
          return [home,floor].map(node=>{
            const after=getComputedStyle(node,"::after");
            return [node.dataset.id,getComputedStyle(node).boxShadow,after.content,after.animationName];
          });
        });
        assert.deepEqual(homeFace,floorFace,"own Up line badge uses the Floor shadow without a Home-only pulse");
        const joined=await page.locator(".sf-pane-floor.on .mcf-track").boundingBox();
        assert(Math.abs(joined.y+joined.height/2-center)<1,"joining keeps the rail level");
        if (scrolled) {
          assert(await pane.evaluate(el=>el.scrollTop>30),"join retains the visible scroll position");
          await pane.evaluate(el=>el.scrollTo(0,0));
          await page.waitForFunction(()=>document.querySelector(".sf-pane-floor.on > .sf-scroll").scrollTop===0);
        }
      }
      await page.screenshot({path:base+"/"+engine.name()+"-"+name+".png",animations:"disabled"});
    } else {
      // The saved Phone preference opens an enabled line, otherwise linked Home.
      const dock=page.locator(".sales-room-dock");
      if (rooms.line) {
        await page.locator(".sales-room-phone-wash").waitFor({state:"attached"});
        await page.getByRole("tab",{name:"Phone Line",selected:true}).waitFor();
        await page.locator('.ar-room[data-room="line"]:not([hidden]) .sf-line').waitFor();
        await page.getByRole("tab",{name:"Home",exact:true}).click();
        await page.getByRole("tab",{name:"Home",selected:true}).waitFor();
      }
      const home=page.locator(".sf-pane-home.on .sh-home-v108");
      for (const part of [".sh-personal strong",'.sh-week-day[aria-current="date"]',".sh-pace",".sh-today",".sh-coaching-open"]) {
        await home.locator(part).waitFor();
      }
      assert.equal(await dock.count(),Number(rooms.line));
      assert.deepEqual(await dock.locator("[role=tab]").allTextContents(),rooms.line?["Home","Phone Line"]:[]);
      assert.equal(await page.locator(".mc-railw,.sf-pane-floor,.grab-next").count(),0);
      if (!rooms.line) assert.equal(await page.locator('.ar-room[data-room="line"] .sf-line').count(),0);
      assert.deepEqual(disabledRequests,[]);
      assert.deepEqual([floorWrites.length,queueWrites.length],[0,0]);
    }
    console.log(engine.name(),name,rooms.floor
      ? refused ? "navigation only and lot refusal with no arrival or writes PASS" : "navigation only and explicit Join with one confirmed write PASS"
      : "room gate PASS");
    await context.unrouteAll({behavior:"wait"});
    await context.close();
  }
} finally {
  await Promise.all(browser.contexts().map(context=>context.unrouteAll({behavior:"wait"})));
  await writeFile(base+"/captures-"+engine.name()+".json",JSON.stringify(measurements,null,2));
  await browser.close();
}
