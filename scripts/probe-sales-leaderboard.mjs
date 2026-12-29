import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const { chromium, webkit } = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const b = await engine.launch(engine === webkit ? {} : {
  ...(process.env.FEEL_CHROME ? { executablePath:process.env.FEEL_CHROME } : {}),
  args:["--no-sandbox","--no-proxy-server"],
});
const dir = process.env.PROBE_EVIDENCE_DIR || "/tmp/sage-leaderboard";
await mkdir(dir, { recursive:true });
try {
  for(const [width, matched] of [[390,false],[320,false],[390,true]]) {
    const c = await b.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:"reduce",serviceWorkers:"block",timezoneId:"America/New_York"});
    const p = await c.newPage(), errors = [];
    p.on("pageerror",e=>errors.push(e.message)); p.setDefaultTimeout(18000);
    await p.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await p.addInitScript(() => {
      localStorage.setItem("lpc:last-view", "sage-demo");
      localStorage.setItem("sage:sales:badge:v1:00000000-0000-4000-8000-000000000001",
        JSON.stringify({ color: "Green", icon: "Rocket" }));
    });
    if (matched) await p.route("**/rest/v1/app_data?**",async route => {
      const url = new URL(route.request().url());
      if (route.request().method() !== "GET" || !url.searchParams.get("key")?.includes("lpc:board:sage-demo:v1")) return route.continue();
      const response = await route.fetch();
      const data = await response.json();
      const setStats = row => {
        for (const month of Object.values(row.value?.months || {})) {
          month.stats = Object.fromEntries([["morgan lee",10],["dev okonjo",8],["jordan ellis",8],["riley chen",7],["casey reed",6.5]]
            .map(([key, units]) => [key,{showroomUnits:units}]));
        }
      };
      (Array.isArray(data) ? data : [data]).forEach(setStats);
      await route.fulfill({response,json:data});
    });
    await p.goto("http://127.0.0.1:5598/");
    await p.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
    await p.locator('input[type=password]').fill("x");
    await p.getByRole("button",{name:"Sign in",exact:true}).click();
    for (const name of ["Close the round-up","Back to work"]) await p.addLocatorHandler(p.getByRole("button",{name,exact:true}),x=>x.click());
    const pace = p.getByRole("button",{name:"Pace",exact:true});
    const position = p.getByRole("button",{name:"Position",exact:true});
    const opener = p.getByRole("button",{name:"View leaderboard",exact:true});
    await pace.waitFor();
    assert.equal(await pace.getAttribute("aria-pressed"),"true");
    assert.equal(await opener.count(),0);
    assert.equal(await p.locator(".mc-boardbtn, .mc-cap-b").count(),0);
    await position.click();
    await opener.waitFor();
    assert.equal(await opener.count(),1);
    const segments=p.locator(".sh-mode");
    assert.equal(await segments.evaluate(el=>getComputedStyle(el,"::before").transitionDuration),"0s");
    await p.emulateMedia({reducedMotion:"no-preference"});
    await p.locator(".lpc > [data-sales-motion-root]").waitFor({state:"detached"});
    const widthOfThumb = await position.evaluate(el=>el.getBoundingClientRect().width);
    assert.notEqual(await segments.evaluate(el=>getComputedStyle(el,"::before").transitionDuration),"0s");
    await pace.evaluate(el=>el.click());
    assert.equal(await pace.getAttribute("aria-pressed"),"true");
    await position.evaluate(el=>el.click());
    assert.equal(await position.getAttribute("aria-pressed"),"true");
    await p.waitForFunction(width=>{
      const style=getComputedStyle(document.querySelector(".sh-mode"),"::before");
      return Math.abs(new DOMMatrixReadOnly(style.transform).m41-width)<1;
    },widthOfThumb);
    await p.emulateMedia({reducedMotion:"reduce"});
    const positionStyle = await p.locator(".sh-position").evaluate(el => {
      const rank = getComputedStyle(el.querySelector("strong"));
      const card = getComputedStyle(el), cta = getComputedStyle(el.querySelector("button"));
      return [card.minHeight,rank.fontSize,rank.color,card.alignItems,card.borderRadius,cta.backgroundColor];
    });
    assert.deepEqual(positionStyle,["204px","53px","rgb(246, 219, 160)","flex-start","17px","rgb(242, 221, 173)"]);
    if (matched) {
      await p.emulateMedia({reducedMotion:"no-preference"});
      await p.locator(".lpc > [data-sales-motion-root]").waitFor({state:"detached"});
      await opener.evaluate(el=>el.addEventListener("click",()=>{
        const rect = el.getBoundingClientRect();
        window.leaderboardTapOrigin = [rect.x + rect.width/2, rect.y + rect.height/2];
      },{capture:true,once:true}));
    }
    await opener.click();
    const lb = p.getByRole("dialog",{name:"Leaderboard"}), back = lb.getByRole("button",{name:"Back"});
    await back.waitFor();
    if (matched) {
      const motion = await lb.evaluate(async el=>{
        const style = getComputedStyle(el);
        const origin = ["--board-x","--board-y"].map(key=>parseFloat(style.getPropertyValue(key)));
        const name = style.animationName;
        await Promise.all(el.getAnimations().map(animation=>animation.finished));
        return {origin,button:window.leaderboardTapOrigin,name};
      });
      assert.deepEqual(motion.origin,motion.button);
      assert.equal(motion.name,"rankIris");
      await p.emulateMedia({reducedMotion:"reduce"});
    }
    const box = await lb.boundingBox();
    assert.ok(box.y >= -1 && box.y <= 1 && Math.abs(box.height - 844) < 2);
    assert.equal(await lb.locator(".sales-podium-card").count(),matched ? 3 : 4);
    assert.equal(await lb.getByRole("button",{name:/, Tied 2nd,/}).count(),matched ? 2 : 3);
    const leaderSeat = lb.locator(".seat-1"), runnerSeat = lb.locator(".seat-2");
    const [leaderBox, runnerBox] = await Promise.all([leaderSeat.boundingBox(),runnerSeat.boundingBox()]);
    assert.ok(leaderBox.x > runnerBox.x && leaderBox.y < runnerBox.y);
    assert.ok(Math.abs(leaderBox.x + leaderBox.width / 2 - width / 2) < 2);
    assert.equal(await lb.locator(".sales-rank-runner").count(),1);
    assert.equal(await lb.locator(".sales-rank-flag").count(),1);
    for (const selector of [".sales-podium-card.mine .sales-rank-avatar", ".sales-rank-runner"]) {
      const mark = lb.locator(selector).locator(".sbp-mark");
      assert.equal(await mark.evaluate(el => getComputedStyle(el).backgroundColor), "rgb(167, 225, 167)");
      assert.match(await mark.locator("i").evaluate(el => getComputedStyle(el).maskImage), /badge-rocket\.png/);
    }
    assert.equal(await lb.locator(".sales-podium-card:not(.mine) .sbp-mark").count(), 0);
    assert.deepEqual((await lb.locator(".sales-rank-list li button > span:first-child").allTextContents()).slice(0,5),matched ? ["1","2","2","4","5"] : ["1","2","2","2","5"]);
    assert.match(await lb.locator(".sales-rank-chase").innerText(),/2 to tie/);
    assert.equal(await lb.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    assert.equal(await back.evaluate(el=>document.activeElement===el),true);
    await p.screenshot({path:`${dir}/leaderboard-${engine.name()}-${width}${matched ? "-reference-data" : ""}.png`});
    await p.evaluate(() => document.documentElement.style.setProperty("--sftxt","1.3"));
    assert.equal(await lb.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    assert.equal(await lb.locator(".sales-ranking-inner").evaluate(el=>getComputedStyle(el).zoom),"1.3");
    await p.screenshot({path:`${dir}/leaderboard-largest-${engine.name()}-${width}.png`});
    await p.evaluate(() => document.documentElement.style.setProperty("--sftxt","1"));
    await back.press("Shift+Tab");
    assert.equal(await lb.locator(".sales-rank-list button").last().evaluate(el=>document.activeElement===el),true);
    await p.keyboard.press("Tab");
    assert.equal(await back.evaluate(el=>document.activeElement===el),true);
    const first = lb.locator(".sales-rank-list button").first();
    const detail = lb.locator(".sales-rank-detail").first();
    await leaderSeat.click();
    assert.equal(await leaderSeat.getAttribute("aria-expanded"),"true");
    assert.equal(await first.getAttribute("aria-expanded"),"true");
    assert.equal(await detail.innerText(),matched ? "10 this month" : "11 this month");
    await first.click();
    assert.equal(await detail.isVisible(),false);
    await first.click();
    assert.equal(await detail.isVisible(),true);
    await p.screenshot({path:`${dir}/leaderboard-detail-${engine.name()}-${width}${matched ? "-reference-data" : ""}.png`});
    await p.keyboard.press("Escape");
    await lb.waitFor({state:"hidden"});
    assert.equal(await opener.evaluate(el=>document.activeElement===el),true);
    await opener.click();
    await back.click();
    await lb.waitFor({state:"hidden"});
    assert.equal(await p.getByRole("button",{name:"Position",exact:true}).getAttribute("aria-pressed"),"true");
    await p.emulateMedia({reducedMotion:"no-preference"});
    await p.locator(".lpc > [data-sales-motion-root]").waitFor({state:"detached"});
    await opener.click();
    await back.waitFor();
    await p.setViewportSize({width:width+12,height:844});
    const destination = await opener.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return [r.left+r.width/2,r.top+r.height/2];
    });
    const actual = await back.evaluate(el=>{
      const original=window.matchMedia;
      const media=original.call(window,"(prefers-reduced-motion: reduce)");
      const add=media.addEventListener.bind(media), remove=media.removeEventListener.bind(media);
      const listeners=new Set();
      media.addEventListener=(type,listener)=>{listeners.add(listener);add(type,listener);};
      media.removeEventListener=(type,listener)=>{listeners.delete(listener);remove(type,listener);};
      window.salesReturnListeners=listeners;
      window.matchMedia=()=>media;
      try { el.click(); } finally { window.matchMedia=original; }
      const dialog=el.closest(".sales-ranking");
      const iris=dialog.getAnimations().find(a=>a.effect.getKeyframes().at(-1).clipPath?.startsWith("circle(0px"));
      iris.pause();
      iris.currentTime=iris.effect.getTiming().duration*.8;
      const endpoint=iris?.effect.getKeyframes().at(-1).clipPath;
      dialog.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));
      return {endpoint,count:dialog.getAnimations().filter(a=>a.effect.getKeyframes().at(-1).clipPath?.startsWith("circle(0px")).length};
    });
    assert.equal(actual.count,1);
    const point=actual.endpoint?.match(/^circle\(0px at ([\d.]+)px ([\d.]+)px\)$/);
    assert.ok(point,actual.endpoint);
    assert.ok(destination.every((value,index)=>Math.abs(value-Number(point[index+1]))<.01));
    assert.equal(await p.evaluate(()=>window.salesReturnListeners.size),1);
    const underlyingSettings=p.getByRole("button",{name:"You and help"});
    const settingsBox=await underlyingSettings.boundingBox();
    await p.mouse.click(settingsBox.x+settingsBox.width/2,settingsBox.y+settingsBox.height/2);
    assert.equal(await p.getByRole("dialog",{name:"Settings"}).count(),0);
    assert.equal(await lb.count(),1);
    await lb.evaluate(dialog=>dialog.getAnimations().find(a=>a.effect.getKeyframes().at(-1).clipPath?.startsWith("circle(0px")).cancel());

    await lb.waitFor({state:"hidden"});
    assert.equal(await opener.evaluate(el=>document.activeElement===el),true);
    assert.equal(await p.evaluate(()=>window.salesReturnListeners.size),0);
    await opener.click();
    await back.click();
    await lb.waitFor({state:"hidden"});
    assert.equal(await opener.evaluate(el=>document.activeElement===el),true);
    await p.setViewportSize({width,height:844});
    await p.getByRole("button",{name:"You and help"}).click();
    const settings=p.getByRole("dialog",{name:"Settings"});
    await settings.getByRole("switch",{name:"Reduce Motion",exact:true}).click();
    await p.locator(".lpc > [data-sales-motion-root]").waitFor({state:"attached"});
    await settings.getByRole("button",{name:"Close",exact:true}).click();
    assert.equal(await segments.evaluate(el=>getComputedStyle(el,"::before").transitionDuration),"0s");
    await opener.click();
    assert.equal(await lb.evaluate(el=>getComputedStyle(el).animationName),"none");
    assert.equal(await back.evaluate(el=>{
      const dialog=el.closest(".sales-ranking");
      el.click();
      return dialog.hasAttribute("data-returning");
    }),false);
    await lb.waitFor({state:"hidden"});
    assert.equal(await opener.evaluate(el=>document.activeElement===el),true);

    await pace.click();
    assert.equal(await pace.getAttribute("aria-pressed"),"true");
    assert.equal(await opener.count(),0);
    assert.equal(await p.locator(".mc-boardbtn, .mc-cap-b").count(),0);
    await p.screenshot({path:`${dir}/pace-single-entry-${engine.name()}-${width}${matched ? "-reference-data" : ""}.png`});
    assert.deepEqual(errors,[]);
    console.log(engine.name(),width,"PASS single entry, full screen, centered podium, ties, chase markers, expansion, Back and focus");
    await c.close();
  }
} finally {await b.close();}
