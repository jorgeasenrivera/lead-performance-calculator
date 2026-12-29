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
      await p.emulateMedia({reducedMotion:text==="Large" ? "no-preference" : "reduce"});
      const rail=p.getByRole("button",{name:/Up line, off the floor\. Morgan is up next\. Open Live Floor/i});
      await rail.waitFor();
      const light = rail.locator(".sh-rail-light").first();
      await light.waitFor();
      await pageLightCheck(p, light, text === "Large");
      const profile = await p.getByRole("button",{name:"You and help",exact:true}).evaluate(el=>({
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
          thumb:css(".sh-mode-thumb").boxShadow,
          day:css(".sh-week-day[aria-current]").boxShadow,
        };
      });
      assert.deepEqual(referenceStyles,{
        weight:"500", rail:"rgb(0, 0, 0)", rim:"rgb(85, 108, 95)", leftStroke:"0px",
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
        el.dataset.probeThumbTravel = "false";
        const thumb=el.querySelector(".sh-mode-thumb");
        const sample=()=>{
          if (!thumb.isConnected) return;
          const css=getComputedStyle(thumb);
          const x=new DOMMatrix(css.transform).m41;
          const width=Number.parseFloat(css.width);
          if (x > 1 && x < width-1) el.dataset.probeThumbTravel = "true";
          if (x < width-1) requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      await switcher.evaluate(el=>{
        const root=el.closest(".sh-home-v108");
        const observer=new MutationObserver(()=>{
          const position=root.querySelector(".sh-position");
          if(position && !root.dataset.probePositionStart) {
            const css=getComputedStyle(position);
            root.dataset.probePositionStart=JSON.stringify([css.opacity,new DOMMatrix(css.transform).m41]);
          }
          const graph=root.querySelector(".mc-trail");
          if(graph && root.dataset.probePositionStart && !root.dataset.probePaceReturn) {
            root.dataset.probePaceReturn=JSON.stringify([getComputedStyle(graph).opacity,getComputedStyle(graph).transform,
              ...Array.from(graph.querySelectorAll(".area,.todaydot"),el=>getComputedStyle(el).animationName)]);
            observer.disconnect();
          }
        });
        observer.observe(root,{childList:true,subtree:true});
      });
      await position.click();
      await position.and(p.locator("[aria-pressed=true]")).waitFor();
      const thumbAtEnd = () => {
        const thumb = getComputedStyle(document.querySelector(".sh-mode-thumb"));
        return Math.abs(new DOMMatrix(thumb.transform).m41 - Number.parseFloat(thumb.width)) < 1;
      };
      await p.waitForFunction(thumbAtEnd);
      assert.equal(await switcher.getAttribute("data-probe-thumb-travel"),text === "Large" ? "true" : "false");
      const home=p.locator(".sh-home-v108");
      const [opacity,x]=JSON.parse(await home.getAttribute("data-probe-position-start"));
      if (text==="Large") { assert.equal(opacity,"0"); assert.ok(Math.abs(x-24)<.001); }
      else { assert.equal(opacity,"1"); assert.equal(x,0); }
      await pace.click();
      await p.waitForFunction(() => {
        const thumb = getComputedStyle(document.querySelector(".sh-mode-thumb"));
        return Math.abs(new DOMMatrix(thumb.transform).m41) < 1;
      });

      assert.equal(await rail.locator(`[data-id="${identity}"]`).count(),0);
      for(const selector of [".mc-spine",".mc-aurora",".mc-pts"]) assert.equal(await p.locator(`.sh-home-v108 ${selector}`).count(),0);
      const restored=JSON.parse(await home.getAttribute("data-probe-pace-return"));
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
      await p.screenshot({path:file+"-home.png",animations:"disabled"});
      await p.getByRole("button",{name:"Coaching"}).click();
      const coaching=p.getByRole("dialog",{name:"Coaching"});
      await coaching.getByRole("heading",{name:"Today’s standards"}).waitFor();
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
      await rail.click();
      await p.getByRole("tab",{name:"Live Floor"}).and(p.locator("[aria-selected=true]")).waitFor();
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
      const homeTab = p.getByRole("tab",{name:"Home",selected:false});
      await homeTab.click();
      await p.getByRole("tab",{name:"Home",selected:true}).waitFor();
      await p.waitForFunction(() => {
        const pane = document.querySelector('.ar-room[data-room="floor"]:not([inert]) .sf-pane-home.on:not([inert])');
        return pane && Math.abs(pane.parentElement.scrollLeft) <= 1 &&
          Math.abs(pane.getBoundingClientRect().left) <= 1;
      });
      await p.getByRole("button",{name:"Open schedule for today"}).click();
      await p.locator(".sc-rest .stw-week-scroll").waitFor();
      assert.equal(await p.getByRole("button",{name:"Week",exact:true}).getAttribute("aria-pressed"),"true");
      await p.getByRole("button",{name:"Month",exact:true}).click();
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
  // Home belongs to the Floor room; the existing room switches have no Home-only value.
  for(const [name,rooms] of [
    ["floor-only-lot-refusal",{floor:true,line:false}],
    ["floor-only",{floor:true,line:false}],
    ["phone-only",{floor:false,line:true}],
    ["no-room",{floor:false,line:false}],
  ]) {
    const refused = name.endsWith("lot-refusal");
    const floorWrites = [];
    const queueWrites = [];
    const context=await browser.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,reducedMotion:"reduce",serviceWorkers:"block"});
    await context.route(/\/rest\/v1\/(floor_public|queue_public)(?:\?|$)/,async route=>{
      if (!["GET","HEAD","OPTIONS"].includes(route.request().method())) {
        const target = route.request().url().includes("/floor_public") ? floorWrites : queueWrites;
        target.push(route.request().postDataJSON());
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
    const page=await context.newPage();
    await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await page.addInitScript(()=>{
      localStorage.setItem("lpc:last-view","sage-demo");
      localStorage.setItem("lpcf:pref:open:sage-demo","line");
    });
    await page.goto(appUrl);
    await page.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
    await page.locator('input[type=password]').fill("x");
    await page.getByRole("button",{name:"Sign in",exact:true}).click();
    for(const overlay of ["Close the round-up","Back to work"]) await page.addLocatorHandler(page.getByRole("button",{name:overlay,exact:true}),button=>button.press("Enter"));
    if(rooms.floor) {
      await page.getByRole("button",{name:/Up line.*Open Live Floor/}).waitFor();
      assert.equal(await page.locator(".sales-room-dock [role=tab]").count(),2);
      const dock=await page.locator(".sales-room-dock").boundingBox();
      assert.ok(Math.abs(dock.width-365)<2);
      await page.getByRole("button",{name:/Up line.*Open Live Floor/}).click();
      await page.getByRole("tab",{name:"Live Floor",selected:true}).waitFor();
      const join = page.getByRole("button",{name:"Join the floor",exact:true});
      await join.waitFor();
      assert.deepEqual([floorWrites.length,queueWrites.length],[0,0],"Opening Floor from Home only navigates");
      if (!refused) await page.screenshot({path:base+"/"+engine.name()+"-floor-entrance.png",animations:"disabled"});
      const arrival = page.locator(".v108-floor-status h2").filter({hasText:/You're (on the floor|up)/});
      if (refused) {
        await join.click();
        await page.getByText("Not on the lot yet",{exact:true}).waitFor();
        assert.equal(await arrival.count(),0);
        assert.deepEqual([floorWrites.length,queueWrites.length],[0,0]);
      } else {
        const response = page.waitForResponse(r=>r.url().includes("/rest/v1/floor_public") && r.request().method()==="PATCH");
        await join.click();
        assert.ok((await response).ok());
        await arrival.waitFor();
        assert.deepEqual([floorWrites.length,queueWrites.length],[1,0]);
        const signedIn = floorWrites[0].data.history.filter(entry=>entry.action==="signed-in" && entry.id===identity);
        assert.equal(signedIn.length,1);
      }
      await page.screenshot({path:base+"/"+engine.name()+"-"+name+".png",animations:"disabled"});
    } else {
      if (rooms.line) await page.locator(".sales-room-phone-wash").waitFor({state:"attached"});
      else await page.getByText(/has not turned on the floor or the phone line/).waitFor();
      assert.equal(await page.locator(".sh-home-v108,.mc-railw,.sales-room-dock").count(),0);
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
