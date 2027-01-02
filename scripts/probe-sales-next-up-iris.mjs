import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const evidence = process.env.PROBE_EVIDENCE_DIR;
if (evidence) await mkdir(evidence, { recursive: true });
const { chromium, webkit } = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const mock = process.env.FEEL_MOCK || "http://127.0.0.1:5433";
assert.match(mock, /^http:\/\/127\.0\.0\.1:\d+$/);
const [{person_id:id}] = await fetch(mock+"/rest/v1/floor_people").then(r=>r.json());
const local = process.env.FEEL_URL || "http://127.0.0.1:5595/";
assert.match(local, /^http:\/\/127\.0\.0\.1:\d+\/?$/);
const [floor] = await fetch(mock + "/rest/v1/floor_public").then(r => r.json());
const fixtureTime = new Date(floor.fdate + "T16:00:00Z");
const stamp = new Date(fixtureTime.getTime() - 60000).toISOString();
const nextStamp = new Date(fixtureTime.getTime() - 30000).toISOString();
const actor = {id,label:"Dev Okonjo",name:"Dev Okonjo",status:"waiting",joinedAt:stamp,statusAt:stamp};
const ahead = {id:"fixture-iris-other",label:"Fixture Other",status:"waiting",joinedAt:stamp,statusAt:stamp};
const sample = process.env.FEEL_IRIS_BADGE;
const samples = {
  "teal-rocket": { color: "Teal", icon: "Rocket", fill: "rgb(136, 227, 220)",
    rim: "rgb(220, 255, 248)", ink: "rgb(16, 57, 50)", night: "rgb(17, 47, 50)" },
  "purple-dice": { color: "Purple", icon: "Dice", fill: "rgb(222, 192, 244)",
    rim: "rgb(246, 229, 255)", ink: "rgb(63, 33, 90)", night: "rgb(50, 32, 67)" },
};
const customBadge = Object.hasOwn(samples, sample) ? samples[sample] : null;
const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const executablePath = engine === webkit ? process.env.FEEL_WEBKIT : process.env.FEEL_CHROME;
const browser = await engine.launch({ executablePath });
 try {
  for (const [pane,mode] of [["Home","flight"],["Live Floor","flight"],["Home","nav"],["Live Floor","reduce"],["Home","reduce"]]) {
   const viewport = mode === "reduce" ? { width: 320, height: 568 } : { width: 393, height: 852 };
   const page=await browser.newPage({viewport,isMobile:true,hasTouch:true,serviceWorkers:"block",reducedMotion:mode==="reduce"?"reduce":"no-preference"});
   await page.clock.setFixedTime(fixtureTime);
   const errors=[];
   page.on("pageerror",e=>errors.push({ name:e.name, message:e.message, stack:e.stack }));
   await page.addInitScript(({ largest, customBadge }) => {
     localStorage.setItem("lpcf:pref:mile", "0");
     if (customBadge) localStorage.setItem("sage:sales:badge:v1:00000000-0000-4000-8000-000000000001",
       JSON.stringify({ color: customBadge.color, icon: customBadge.icon }));
     if (!largest) return;
     localStorage.setItem("lpcf:pref:text", "1.3");
     function setInset() { document.documentElement.style.setProperty("--shell-inset-bottom", "34px"); }
     if (document.documentElement) setInset();
     else document.addEventListener("DOMContentLoaded", setInset, { once: true });
   }, { largest: mode === "reduce", customBadge });
   let advance=false,writes=0;
   await page.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url());
    if (url.hostname!=="127.0.0.1") return route.abort();
    if (!url.pathname.endsWith("/floor_public")) return route.continue();
    if (req.method()!=="GET") { writes++; return route.abort(); }
    const res=await route.fetch();
    const value=await res.json();
    const patch=row=>row && typeof row==="object" && row.updated_at ?
      {...row,updated_at:advance?nextStamp:stamp,
        ...(row.data ? {data:{...row.data,line:advance?[actor]:[ahead,actor]}} : {})} : row;
    return route.fulfill({response:res,json:Array.isArray(value)?value.map(patch):patch(value)});
   });
   await page.goto(local);
   for(const name of ["Back to work","Close the round-up"]) await page.addLocatorHandler(page.getByRole("button",{name,exact:true}),b=>b.click());
   await page.locator("input[type=email],input[autocomplete=username]").fill("demo@sageonline.app");
   await page.locator("input[type=password]").fill("x");
   await page.getByRole("button",{name:"Sign in",exact:true}).click();
   const requestedTab = page.getByRole("tab",{name:pane,exact:true});
   if (await requestedTab.getAttribute("aria-selected") !== "true") await requestedTab.click();
   const marker=page.locator(pane==="Home"?".sf-pane-home.on .mc-pip.you":".sf-pane-floor.on .mcf-you");
   const overlay=page.locator(".next-up-takeover");
   const badge=overlay.locator(".next-up-badge");
   const grab=page.getByRole("button",{name:"Grab the next up"});
   await marker.waitFor();
   await page.waitForFunction(expected => {
     const page = document.querySelector(".sf-panes.sf-floor");
     return page && Math.abs(page.scrollLeft - (expected === "Home" ? 0 : page.clientWidth)) < 1;
   }, pane);
   await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
   assert.equal(await grab.count(),0);
   if (mode!=="reduce") {
    await page.evaluate(() => {
      const read = element => element.getBoundingClientRect().toJSON();
      const source = () => document.querySelector(".sf-pane.on .mc-pip.you, .sf-pane.on .mcf-you");
      let origin;
      window.irisLift = new Promise(resolve => {
        const observer = new MutationObserver(() => {
          const stage = document.querySelector(".next-up-takeover[data-iris-priming=true]");
          if (!stage || !source()) return;
          observer.disconnect();
          const badge = stage.querySelector(".next-up-badge");
          const aperture = stage.querySelector(".next-iris-backdrop");
          origin = { marker:read(source()), flying:read(badge),
            center:{width:badge.offsetWidth,height:badge.offsetHeight},
            clip:getComputedStyle(aperture).clipPath,
            lifted:document.querySelectorAll('[data-iris-lifted="true"]').length };
          resolve(origin);
        });
        observer.observe(document.body, { subtree:true, childList:true, attributes:true,
          attributeFilter:["data-iris-priming"] });
      });
      window.irisFlight = new Promise(resolve => {
        const frames = [];
        let start;
        const frame = now => {
          const stage = document.querySelector(".next-up-takeover");
          if (!stage && start !== undefined) return resolve(frames);
          if (stage && !stage.dataset.irisPriming) {
            start ??= now;
            const badge = stage.querySelector(".next-up-badge");
            const aperture = stage.querySelector(".next-iris-backdrop");
            frames.push({ time:now-start, badge:read(badge), marker:source() && read(source()),
              clip:getComputedStyle(aperture).clipPath });
          }
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      });
    });
   }
   advance=true;
   await grab.waitFor({timeout:40000});
   assert.equal(await requestedTab.getAttribute("aria-selected"),"true");
   assert.equal(await page.locator(".sf-panes.sf-held").count(),0);
   const grabStyle = await grab.evaluate(button => getComputedStyle(button).backgroundImage);
   assert(grabStyle.includes("162deg, rgb(225, 214, 255), rgb(160, 155, 255) 69%"), grabStyle);
   assert.deepEqual(await grab.evaluate(button => {
     const style = getComputedStyle(button);
     return [style.color, style.borderTopColor];
   }), ["rgb(37, 16, 67)", "rgb(225, 214, 255)"]);
   if (mode!=="reduce") {
    const state=await page.evaluate(async()=>{
      const timeout = new Promise((_,reject)=>setTimeout(()=>{
        const marker = document.querySelector(".sf-pane.on .mc-pip.you, .sf-pane.on .mcf-you");
        reject(new Error("No lift: " + JSON.stringify({grab:!!document.querySelector(".grab-next"),
          takeover:!!document.querySelector(".next-up-takeover"),marker:marker?.getBoundingClientRect()})));
      },5000));
      return Promise.race([window.irisLift,timeout]);
    });
    const markerAt=state.marker,badgeAt=state.flying;
    for (const key of ["x","y","width","height"]) assert(Math.abs(markerAt[key]-badgeAt[key])<2,`Lift ${key}: marker ${markerAt[key]}, badge ${badgeAt[key]}`);
    assert.equal(state.lifted, pane === "Home" ? 1 : 2);
    assert.equal(state.center.width, 83);
    assert.equal(state.center.height, 83);
    assert.equal(await overlay.getAttribute("inert"), "");
    assert.equal(await badge.locator(".next-iris-queue-name").textContent(), pane === "Home" ? "" : "You");
    assert.match(state.clip, /^circle\(0px at /);
    if (customBadge) {
      const palette = await overlay.evaluate(root => {
        const css = selector => getComputedStyle(root.querySelector(selector));
        const badge = css(".next-up-badge");
        const mark = css(".next-up-badge .sbp-mark i");
        return {
          fill: badge.backgroundColor, rim: badge.borderTopColor,
          mark: mark.maskImage || mark.webkitMaskImage,
          backdrop: css(".next-iris-backdrop").backgroundImage,
          particleMask: css(".next-iris-owned-pix").maskImage,
          particleSize: css(".next-iris-owned-pix").width,
          ink: badge.color,
          wordmark: css(".next-up-wordmark strong").color,
          particles: [...root.querySelectorAll(".next-iris-pix")].map(item => getComputedStyle(item).color),
        };
      });
      const mask = `badge-${customBadge.icon.toLowerCase()}.png`;
      assert.equal(palette.fill, customBadge.fill);
      assert(palette.mark.includes(mask), palette.mark);
      assert(palette.backdrop.includes(customBadge.night), palette.backdrop);
      if (sample === "teal-rocket") {
        assert.match(palette.backdrop, /color\(srgb 0\.0511373? 0\.120471 0\.13051\) 40%/);
      }
      assert.equal(palette.rim, customBadge.rim);
      assert.equal(palette.ink, customBadge.ink);
      assert(palette.particleMask.includes(mask), palette.particleMask);
      assert.equal(palette.particleSize, "23px");
      assert.equal(palette.wordmark, palette.rim);
      assert(palette.particles.includes(palette.fill) && palette.particles.includes(palette.rim));
    } else {
      const backdrop = await overlay.locator(".next-iris-backdrop").evaluate(el => getComputedStyle(el).backgroundImage);
      assert(backdrop.includes("rgb(53, 40, 25)"), backdrop);
      assert.equal(await overlay.locator(".next-iris-owned-pix").count(), 0);
      assert.match(await overlay.locator(".next-iris-pix .room-cue-pix").first().evaluate(el => getComputedStyle(el).maskImage), /\/sage\/[^/]+\.png/);
    }
    if (evidence && mode === "flight") await page.screenshot({
      path: `${evidence}/iris-${engine.name()}-${pane.replaceAll(" ", "-")}.png`,
    });

    if (mode==="nav") {
      await page.getByRole("tab",{name:"Live Floor",exact:true}).click();
      await overlay.waitFor({state:"detached"});
      await page.getByRole("tab",{name:"Home",exact:true}).click();
      assert.equal(await overlay.count(),0);
    } else {
      const frames = await page.evaluate(() => Promise.race([window.irisFlight,
        new Promise((_,reject) => setTimeout(() => reject(new Error("No Iris return")), 4000))]));
      const intermediate = frame => frame.badge.width > markerAt.width + .5 && frame.badge.width < 82.5;
      const lift = frames.filter(frame => frame.time > 0 && frame.time < 570 && intermediate(frame));
      const land = frames.filter(frame => frame.time > 1640 && frame.time < 2155 && intermediate(frame));
      for (const [label, samples] of [["lift", lift], ["return", land]]) {
        assert(new Set(samples.map(frame => frame.badge.width.toFixed(1))).size >= 2, `${pane}: ${label} must paint distinct intermediate badge sizes`);
        assert(new Set(samples.map(frame => frame.clip)).size >= 2, `${pane}: ${label} aperture must paint distinct sizes`);
      }
      const center = frames.find(frame => frame.time >= 570 && frame.time < 1640 && frame.badge.width === 83);
      assert(center && center.clip !== state.clip, `${pane}: Iris must reach the center with an open aperture`);
      const landing = frames.at(-1);
      assert.match(landing.clip, /^circle\(0px at /);
      for (const key of ["x","y","width","height"]) assert(Math.abs(landing.marker[key]-landing.badge[key])<2,key);
      console.log(engine.name(), pane, JSON.stringify({ lift:lift.length, return:land.length, source:state.marker, landing:landing.badge }));
      await overlay.waitFor({state:"detached"});
    }
   } else assert.equal(await overlay.count(),0);
   assert.equal(await page.locator('[data-iris-lifted="true"]').count(),0);
   if (customBadge) {
     const restored = await marker.locator(".sbp-mark i").evaluate(el => {
       const style = getComputedStyle(el);
       return { mark: style.maskImage || style.webkitMaskImage, fill: getComputedStyle(el.parentElement).backgroundColor };
     });
     assert.equal(restored.fill, customBadge.fill);
     assert(restored.mark.includes(`badge-${customBadge.icon.toLowerCase()}.png`), restored.mark);
   }
   if (mode === "reduce") {
     const clearance = await grab.evaluate(button => {
       // WebKit 2215 reports unzoomed rects on the 1.3x dock. Measure its
       // actual first tappable row in the same viewport as unzoomed Grab.
       const dock = document.querySelector(".sales-room-dock");
       const x = innerWidth / 2;
       let dockTop = 0;
       while (dockTop < innerHeight && !dock.contains(document.elementFromPoint(x,dockTop))) dockTop++;
       if (dockTop === innerHeight) throw Error("Unreachable dock");
       const bounds = button.getBoundingClientRect();
       const text = button.querySelector("strong");
       const range = document.createRange();
       range.selectNodeContents(text);
       const label = range.getBoundingClientRect();
       if (!button.contains(document.elementFromPoint(x,bounds.bottom-2))) throw Error("Covered Grab");
       return { gap: dockTop - bounds.bottom, labelFits: label.left >= bounds.left &&
         label.right <= bounds.right && label.top >= bounds.top && label.bottom <= bounds.bottom,
         fontSize: Number.parseFloat(getComputedStyle(text).fontSize) };
     });
     assert(clearance.gap >= 3 && clearance.labelFits && clearance.fontSize >= 24, JSON.stringify(clearance));
   }
   await page.waitForFunction(() => {
     const button = document.querySelector(".grab-next");
     const style = getComputedStyle(button);
     return !button.disabled && style.opacity === "1" && style.transform === "none" && style.translate === "none";
   });
   if (mode !== "reduce") {
     await grab.dispatchEvent("pointerdown", { button: 0, pointerType: "touch", isPrimary: true });
     await page.waitForFunction(() => {
       const matrix = new DOMMatrix(getComputedStyle(document.querySelector(".grab-next")).transform);
       return Math.abs(matrix.a - .985) < .002 && Math.abs(matrix.m42 - 4) < .1;
     });
     await grab.dispatchEvent("pointerup", { button: 0, pointerType: "touch", isPrimary: true });
   }
   await grab.click();
   await page.getByRole("dialog",{name:"Grab the next up?"}).waitFor();
   assert.deepEqual(await page.locator(".room-claim-action").evaluate(button => {
     const style = getComputedStyle(button);
     return [style.backgroundColor, style.color];
   }), ["rgb(160, 155, 255)", "rgb(37, 16, 67)"]);
   if (evidence && mode === "flight") await page.screenshot({
     path: `${evidence}/grab-confirm-${engine.name()}-${pane.replaceAll(" ", "-")}.png`,
   });
   await page.waitForFunction(() => document.activeElement?.id === "sales-claim-title");
   await page.keyboard.press("Escape");
   await page.waitForFunction(() => document.activeElement?.matches(".grab-next"));
   assert.equal(await overlay.count(),0);
   assert.equal(await requestedTab.getAttribute("aria-selected"),"true");
   assert.equal(writes,0);
   assert.deepEqual(errors,[]);
   await page.close();
   console.log(engine.name(),pane,mode,"PASS");
  }
 } finally { await browser.close(); }
