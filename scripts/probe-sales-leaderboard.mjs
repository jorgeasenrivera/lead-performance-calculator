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
          month.stats = Object.fromEntries([["morgan lee",10.5],["dev okonjo",8.5],["jordan ellis",8.5],["riley chen",7],["casey reed",6.5]]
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
        // Hold the actual opening iris before WebKit can finish and remove
        // it during the round trip to Back. StrictMode may remount the panel.
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (...args) {
          const animation = animate.apply(this,args);
          if (this.matches(".sales-ranking[role=dialog]") && animation.effect.getKeyframes()[0]?.clipPath) {
            animation.pause();
            window.leaderboardOpening = animation;
          }
          return animation;
        };
        window.restoreLeaderboardAnimate = () => { Element.prototype.animate = animate; };
      },{capture:true,once:true}));
    }
    const lb = p.getByRole("dialog",{name:"Leaderboard"}), back = lb.getByRole("button",{name:"Back"});
    try {
      await opener.click();
      await back.waitFor();
    } finally {
      if (matched) await p.evaluate(()=>window.restoreLeaderboardAnimate?.());
    }
    if (matched) {
      const motion = await lb.evaluate(el=>{
        const iris=el.getAnimations().find(animation=>animation.effect.getKeyframes()[0].clipPath);
        if (!iris || iris !== window.leaderboardOpening) throw Error("Expected the live captured Leaderboard iris");
        const start=iris?.effect.getKeyframes()[0].clipPath;
        const duration=iris?.effect.getTiming().duration;
        const easing=iris?.effect.getTiming().easing;
        const snapshot=document.querySelector('.sales-ranking-snapshot[data-direction="open"]');
        const hasDock=Boolean(snapshot?.querySelector(".sales-room-dock"));
        const isInert=snapshot?.inert;
        iris?.pause();
        if (iris) iris.currentTime=240;
        return {start,duration,easing,hasDock,isInert,button:window.leaderboardTapOrigin};
      });
      assert.equal(motion.duration,480);
      assert.equal(motion.easing,"cubic-bezier(0.53, 0.08, 0.26, 1)");
      assert.equal(motion.hasDock,true);
      assert.equal(motion.isInert,true);
      const point=motion.start?.match(/^circle\(4px at ([\d.]+)px ([\d.]+)px\)$/);
      assert.ok(point,motion.start);
      assert.ok(motion.button.every((value,index)=>Math.abs(value-Number(point[index+1]))<.01));
      await p.screenshot({path:`${dir}/leaderboard-iris-${engine.name()}-${width}.png`});
      const timings=await lb.evaluate(el=>{
        const css=selector=>getComputedStyle(el.querySelector(selector));
        const boardIris=el.getAnimations()[0];
        boardIris.finish();
        return [css(".seat-1").animationDuration,css(".seat-2").animationDelay,
          css(".sales-rank-fill").animationDuration,css(".sales-rank-disclosure").transitionDuration];
      });
      assert.deepEqual(timings,["0.25s","0.05s","0.42s","0.22s, 0.22s"]);
      assert.equal(await back.evaluate(el=>document.activeElement===el),true);
      await lb.locator(".seat-1").click();
      assert.equal(await lb.locator(".sales-podium-ping").evaluate(el=>getComputedStyle(el).animationDuration),"0.51s");
      await lb.locator(".seat-1").click();
      await back.focus();
      await p.emulateMedia({reducedMotion:"reduce"});
    }
    const box = await lb.boundingBox();
    assert.ok(box.y >= -1 && box.y <= 1 && Math.abs(box.height - 844) < 2);
    assert.equal(await lb.locator(".sales-podium-card").count(),matched ? 3 : 4);
    const checkPodiumNumbers = async () => {
      for (const card of await lb.locator(".sales-podium-card").all()) {
        const units = card.locator(".sales-rank-units");
        const label = await card.getAttribute("aria-label");
        assert.equal(await units.textContent(), label.match(/, ([0-9.]+) this month$/)[1]);
        assert.equal(await units.getAttribute("aria-hidden"), "true");
        assert.equal(await units.locator(".dm").count(), 0);
        assert.ok(await units.evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const text = range.getBoundingClientRect();
          const card = el.closest(".sales-podium-card").getBoundingClientRect();
          return getComputedStyle(el).fontFamily.includes("Geist Mono") &&
            text.left >= card.left && text.right <= card.right;
        }));
      }
    };
    await checkPodiumNumbers();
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
    await p.evaluate(() => document.documentElement.style.setProperty("--sftxt","1.15"));
    await checkPodiumNumbers();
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
    const detail = lb.locator(".sales-rank-disclosure").first();
    await leaderSeat.click();
    assert.equal(await leaderSeat.getAttribute("aria-expanded"),"true");
    assert.equal(await first.getAttribute("aria-expanded"),"true");
    assert.equal(await detail.innerText(),matched ? "10.5 this month" : "11 this month");
    await first.click();
    assert.equal(await detail.getAttribute("aria-hidden"),"true");
    await first.click();
    assert.equal(await detail.getAttribute("aria-hidden"),"false");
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
      const dialog=el.closest(".sales-ranking");
      el.click();
      const snapshot=document.querySelector('.sales-ranking-snapshot[data-direction="close"]');
      const iris=snapshot.getAnimations().find(a=>a.effect.getKeyframes().at(-1).clipPath?.startsWith("circle(0px"));
      iris.pause();
      iris.currentTime=iris.effect.getTiming().duration*.8;
      const endpoint=iris.effect.getKeyframes().at(-1).clipPath;
      dialog.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));
      return {endpoint,duration:iris.effect.getTiming().duration,count:snapshot.getAnimations().length,inert:snapshot.inert};
    });
    assert.equal(actual.count,1);
    assert.equal(actual.duration,360);
    assert.equal(actual.inert,true);
    const point=actual.endpoint?.match(/^circle\(0px at ([\d.]+)px ([\d.]+)px\)$/);
    assert.ok(point,actual.endpoint);
    assert.ok(destination.every((value,index)=>Math.abs(value-Number(point[index+1]))<.01));
    const underlyingSettings=p.getByRole("button",{name:"You and help"});
    const settingsBox=await underlyingSettings.boundingBox();
    await p.mouse.click(settingsBox.x+settingsBox.width/2,settingsBox.y+settingsBox.height/2);
    assert.equal(await p.getByRole("dialog",{name:"Settings"}).count(),0);
    assert.equal(await lb.count(),1);
    await p.locator(".sales-ranking-snapshot").evaluate(snapshot=>snapshot.getAnimations()[0].cancel());

    await lb.waitFor({state:"hidden"});
    assert.equal(await opener.evaluate(el=>document.activeElement===el),true);
    assert.equal(await p.locator(".sales-ranking-snapshot").count(),0);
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
    assert.equal(await lb.evaluate(el=>el.getAnimations({subtree:true}).length),0);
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
