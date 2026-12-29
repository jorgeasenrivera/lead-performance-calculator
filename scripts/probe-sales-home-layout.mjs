import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
const {chromium,webkit}=await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine=process.env.FEEL_BROWSER==="webkit"?webkit:chromium;
const browser=await engine.launch(engine===webkit?{}:{...(process.env.FEEL_CHROME ? {executablePath:process.env.FEEL_CHROME} : {}),args:["--no-sandbox"]});
const base=process.env.PROBE_EVIDENCE_DIR || "/tmp/sage-sales-home-layout";
await mkdir(base,{recursive:true});

const mockPort=process.env.PROPOSAL_MOCK_PORT || "5433";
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
      const response=await route.fetch(), payload=await response.json();
      const seeded=x=>x?.data?.line?{...x,data:{...x.data,line:[
        {id:"fictional-ahead",label:"Morgan Demo",status:"waiting",joinedAt:"2026-12-18T14:00:00Z"},
        ...x.data.line.filter(row=>row.id!==identity).slice(0,1),

      ]}}:x;
      await route.fulfill({response,json:Array.isArray(payload)?payload.map(seeded):seeded(payload)});
    });
    const p=await c.newPage();
    await p.addInitScript(()=>document.addEventListener("DOMContentLoaded",()=>document.documentElement.style.setProperty("--satx","51px")));
    await p.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await p.addInitScript(()=>localStorage.setItem("lpc:last-view","sage-demo"));
    await p.goto(process.env.FEEL_URL || "http://127.0.0.1:5590");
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

      assert.equal(await rail.locator(`[data-id="${identity}"]`).count(),0);
      for(const selector of [".mc-spine",".mc-aurora",".mc-pts"]) assert.equal(await p.locator(`.sh-home-v108 ${selector}`).count(),0);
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
      assert.ok(await coaching.getByText("Coaching points are separate from leaderboard units.").isVisible());
      await coaching.getByText("Points and seven-day history").click();
      await coaching.getByText("this month so far").waitFor();
      await p.screenshot({path:file+"-coaching.png",animations:"disabled"});
      await p.keyboard.press("Escape");
      assert.equal(await p.getByRole("button",{name:"Coaching"}).evaluate(el=>document.activeElement===el),true);
      await rail.click();
      await p.getByRole("tab",{name:"Live Floor"}).and(p.locator("[aria-selected=true]")).waitFor();
      if(text==="Normal") {
        const dock = p.locator(".sales-room-dock");
        assert.ok(Math.abs((await dock.boundingBox()).width-candidate[".ar-bar"].width)<1);
        const wash = p.locator(".sales-room-phone-wash");
        await p.waitForFunction(()=>getComputedStyle(document.querySelector(".sales-room-phone-wash")).opacity==="0");
        await p.screenshot({path:file+"-floor.png",animations:"disabled"});
        await p.getByRole("tab",{name:"Phone Line"}).click();
        await p.waitForFunction(()=>getComputedStyle(document.querySelector(".sales-room-phone-wash")).opacity==="1");
        assert.ok(Math.abs((await dock.boundingBox()).width-candidate[".ar-bar"].width)<1);
        assert.equal(await wash.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(19, 45, 60)");
        await p.screenshot({path:file+"-phone.png",animations:"disabled"});
      }
      await p.getByRole("tab",{name:"Home"}).click();
      await p.getByRole("button",{name:"Open schedule for today"}).click();
      await p.getByRole("button",{name:"Next month"}).waitFor();
      measurements.push({width,height,text,scale,candidate});
      console.log(engine.name(),width,text,"Home, off-floor rail, Coaching, Floor routing, Schedule PASS");
      // Start each preference case on Home, with a fresh mounted schedule.
      await p.reload();
      await p.locator(".sh-week-scroll").waitFor();
      await p.locator(".mc-railw").waitFor();
    }
    await c.close();
  }
} finally {
  await writeFile(base+"/captures-"+engine.name()+".json",JSON.stringify(measurements,null,2));
  await browser.close();
}
