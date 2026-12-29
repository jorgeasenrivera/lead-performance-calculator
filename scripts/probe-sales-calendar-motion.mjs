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
  for (const width of [390,320]) {
    const page = await browser.newPage({ viewport:{width,height:844}, isMobile:true, hasTouch:true,
      reducedMotion:"no-preference", serviceWorkers:"block", timezoneId:"America/New_York" });
    const errors = [];
    page.on("pageerror",e=>errors.push(e.message));
    await page.route("**/api/scheduler-manual",route=>route.fulfill({json:{ version:"scheduler-own/2",revision:1,days:[] }}));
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
      await button("Open schedule for today").click();
      await page.locator(".sc-rest .sc-days").waitFor();
      assert.equal(await page.locator("[data-sales-reduce-motion] .sc-page").count(),Number(reduced));
      assert.equal(await page.evaluate(()=>matchMedia("(prefers-reduced-motion: reduce)").matches),mode==="os");
      const titleSize = await page.locator(".sc-tools h1").evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
      if (mode==="default") defaultTitleSize = titleSize;
      if (mode==="app") assert.ok(titleSize>defaultTitleSize,"Largest increases calendar title size");
      await checkCalendarMotion(page,reduced);
      await button("Home").click();
      await page.locator(".sc-page").waitFor({state:"detached"});
      console.log(engine.name(),width,mode,"PASS portal preference, inert outgoing view, reversal");
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { await browser.close(); }
