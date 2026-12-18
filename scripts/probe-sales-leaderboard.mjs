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
  for(const width of [390,320]) {
    const c = await b.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:"reduce",serviceWorkers:"block",timezoneId:"America/New_York"});
    const p = await c.newPage(), errors = [];
    p.on("pageerror",e=>errors.push(e.message)); p.setDefaultTimeout(18000);
    await p.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await p.addInitScript(()=>localStorage.setItem("lpc:last-view","sage-demo"));
    await p.goto("http://127.0.0.1:5598/");
    await p.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
    await p.locator('input[type=password]').fill("x");
    await p.getByRole("button",{name:"Sign in",exact:true}).click();
    for (const name of ["Close the round-up","Back to work"]) await p.addLocatorHandler(p.getByRole("button",{name,exact:true}),x=>x.click());
    await p.getByRole("button",{name:"Position",exact:true}).click();
    const opener = p.getByRole("button",{name:"View leaderboard",exact:true});
    assert.equal(await p.locator(".mc-boardbtn").count(),0);
    await opener.click();
    const lb = p.getByRole("dialog",{name:"Leaderboard"}), back = lb.getByRole("button",{name:"Back"});
    await back.waitFor();
    const box = await lb.boundingBox();
    assert.ok(box.y >= -1 && box.y <= 1 && Math.abs(box.height - 844) < 2);
    assert.equal(await lb.locator(".sales-podium-card").count(),4);
    assert.equal(await lb.getByText("Tied 2nd",{exact:true}).count(),3);
    assert.deepEqual((await lb.locator(".sales-rank-list li > span:first-child").allTextContents()).slice(0,5),["1","2","2","2","5"]);
    assert.match(await lb.locator(".sales-rank-chase").innerText(),/2 to tie/);
    assert.equal(await lb.evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    assert.equal(await back.evaluate(el=>document.activeElement===el),true);
    await p.screenshot({path:`${dir}/leaderboard-${engine.name()}-${width}.png`});
    await p.keyboard.press("Escape");
    await lb.waitFor({state:"hidden"});
    assert.equal(await opener.evaluate(el=>document.activeElement===el),true);
    await opener.click();
    await back.click();
    await lb.waitFor({state:"hidden"});
    assert.equal(await p.getByRole("button",{name:"Position",exact:true}).getAttribute("aria-pressed"),"true");
    assert.deepEqual(errors,[]);
    console.log(engine.name(),width,"PASS full screen, four podium members, shared rank, Chase the lead, Back and focus");
    await c.close();
  }
} finally {await b.close();}
