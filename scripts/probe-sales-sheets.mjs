import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const { chromium, webkit } = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch(engine === webkit ? {} : {
  ...(process.env.FEEL_CHROME ? { executablePath: process.env.FEEL_CHROME } : {}),
  args:["--no-sandbox","--no-proxy-server"],
});
const dir = process.env.PROBE_EVIDENCE_DIR || "/tmp/sage-sales-sheets";
const linked = await fetch("http://127.0.0.1:5433/rest/v1/floor_people").then(res => res.json());
await mkdir(dir,{recursive:true});
try {
  for (const [width, viewportHeight] of [[320, 568], [342, 568], [390, 844], [393, 852], [852, 393]]) {
    const context = await browser.newContext({ viewport:{width,height:viewportHeight},isMobile:true,hasTouch:true,reducedMotion:"reduce",serviceWorkers:"block",timezoneId:"America/New_York" });
    await context.route("**/api/own-closing-video?**", route => route.fulfill({ json: {
      storeId:"sage-demo", associateId:linked[0].person_id, month:"2026-12",
      rates:{ bhVideoPct:0.64, engagedVideoPct:0, apptVideoDayPct:0.75 },
      goals:{ bhVideoPct:50, engagedVideoPct:50, apptVideoDayPct:60 },
    }}));
    const page = await context.newPage();
    const errors = []; page.on("pageerror",e=>errors.push(e.message)); page.setDefaultTimeout(18000);
    await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await page.addInitScript(()=>localStorage.setItem("lpc:last-view","sage-demo"));
    await page.goto("http://127.0.0.1:5594/");
    await page.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
    await page.locator('input[type=password]').fill("x");
    await page.getByRole("button",{name:"Sign in",exact:true}).click();
    for (const name of ["Close the round-up","Back to work"]) await page.addLocatorHandler(page.getByRole("button",{name,exact:true}), x=>x.click());
    await page.getByRole("button",{name:"Closing detail"}).click();
    const closing = page.getByRole("dialog",{name:"Closing rates"});
    await closing.getByText("Video percentages",{exact:true}).waitFor();
    assert.equal(await closing.locator(".mc-video-rates strong").allTextContents().then(x=>x.join(" ")), "64% 0% 75%");
    const paper = async (sheet, { color = "rgb(247, 243, 231)", height } = {}) => {
      await sheet.waitFor();
      const box = await sheet.boundingBox();
      assert.ok(box.x>=-1 && box.x+box.width<=width+1 && box.y>=-1 && Math.abs(box.y+box.height-viewportHeight)<=2, JSON.stringify(box));
      assert.equal(await sheet.evaluate(x=>getComputedStyle(x).backgroundColor),color);
      if (height) assert.ok(Math.abs(box.height - height) < 2, JSON.stringify(box));
    };
    await paper(closing);
    const internet = closing.getByRole("button",{name:/Internet/});
    assert.equal(await internet.getAttribute("aria-pressed"),"true");
    await internet.click();
    assert.equal(await internet.getAttribute("aria-pressed"),"true");
    await closing.getByText(/Internet · 30 days/).waitFor();
    await page.screenshot({path:`${dir}/closing-${engine.name()}-${width}x${viewportHeight}.png`});
    await closing.getByRole("button",{name:"Close",exact:true}).click();
    await page.getByRole("button",{name:"You and help"}).click();
    const settings = page.getByRole("dialog",{name:"Settings"});
    const settingsPaper = { color: "rgb(249, 245, 233)", height: Math.min(750, viewportHeight - 8) };
    await paper(settings, settingsPaper);
    const hero = await settings.locator(".mc-you-hero").boundingBox();
    assert.ok(Math.abs(hero.width - Math.min(338, width - 36)) < 1 &&
      Math.abs(hero.height - 92) < 1, JSON.stringify(hero));
    const badgeRow = await settings.getByRole("button",{name:"Customize your badge"}).boundingBox();
    assert.ok(Math.abs(badgeRow.width - (hero.width - 2)) < 1 &&
      Math.abs(badgeRow.height - 50) < 1, JSON.stringify(badgeRow));
    for (const size of ["Normal", "Large", "Largest"]) {
      const choice = settings.getByRole("radio", { name: size, exact: true });
      await choice.click();
      assert.equal(await choice.getAttribute("aria-checked"), "true");
      const zoom = await settings.evaluate(sheet => Number(getComputedStyle(sheet.parentElement).zoom));
      await paper(settings, { ...settingsPaper, height: Math.min(750, viewportHeight - 8 * zoom) });
      const unreachable = await settings.evaluate(sheet => {
        if (sheet.scrollWidth > sheet.clientWidth + 1) return ["horizontal overflow"];
        const controls = [...sheet.querySelectorAll("button:not([disabled])")];
        return controls.filter(control => {
          control.scrollIntoView({ block: "center", behavior: "instant" });
          const box = control.getBoundingClientRect();
          const mid = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          return !control.contains(mid);
        }).map(control => control.getAttribute("aria-label") || control.textContent.trim());
      });
      assert.deepEqual(unreachable, [], `${width}×${viewportHeight} ${size}`);
      const clippedLabels = await settings.getByRole("radio").evaluateAll(radios => radios.flatMap(radio => {
        const box = radio.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(radio);
        const clipped = [...range.getClientRects()].some(text =>
          text.left < box.left - 1 || text.right > box.right + 1 ||
          text.top < box.top - 1 || text.bottom > box.bottom + 1);
        return clipped ? [radio.textContent.trim()] : [];
      }));
      assert.deepEqual(clippedLabels, [], `${width}×${viewportHeight} ${size}: radio label fit`);
      const offsetRows = await settings.locator("button.mc-set-row").evaluateAll(rows => rows.flatMap(row => {
        const children = [...row.children].map(el => el.getBoundingClientRect());
        const center = rect => rect.top + rect.height / 2;
        return children.some(rect => Math.abs(center(rect) - center(children[0])) > 1)
          ? [row.textContent.trim()] : [];
      }));
      assert.deepEqual(offsetRows, [], `${width}×${viewportHeight} ${size}: setting row alignment`);
      assert.equal(await settings.getByRole("button", { name: "Your account", exact: true }).count(), 1);
      assert.equal(await settings.getByRole("button", { name: "Something looks wrong", exact: true }).count(), 1);
      assert.equal(await settings.getByRole("button", { name: "Sign out", exact: true }).count(), 1);
      await settings.getByRole("button", { name: /Sign out/i }).click({ trial: true });
      await settings.getByRole("button", { name: "Close", exact: true }).click({ trial: true });
    }
    const hap = settings.getByRole("switch",{name:"Haptics"});
    const motion = settings.getByRole("switch",{name:"Reduce Motion",exact:true});
    const motionScope = page.locator("[data-sales-motion-root]");
    await motion.waitFor();
    assert.equal(await motion.getAttribute("aria-checked"),"false");
    await page.waitForFunction(() => document.querySelector("[data-sales-motion-root]"));
    await page.emulateMedia({reducedMotion:"no-preference"});
    await motionScope.waitFor({state:"detached"});
    await motion.click();
    assert.equal(await motion.getAttribute("aria-checked"),"true");
    await motionScope.waitFor({state:"attached"});
    const motionBox = await motion.boundingBox();
    assert.ok(motionBox.height>=44 && motionBox.x>=0 && motionBox.x+motionBox.width<=width+1);
    await motion.click();
    await motionScope.waitFor({state:"detached"});
    await page.emulateMedia({reducedMotion:"reduce"});
    await motionScope.waitFor({state:"attached"});
    assert.equal(await hap.getAttribute("aria-checked"),"true"); await hap.click();
    assert.equal(await hap.getAttribute("aria-checked"),"false");
    await settings.getByRole("radio",{name:"Normal",exact:true}).click();
    await settings.getByRole("button",{name:"Close",exact:true}).click();
    await page.getByRole("button",{name:"You and help"}).click();
    assert.equal(await hap.getAttribute("aria-checked"),"false");
    await hap.click();
    await settings.evaluate(el=>el.scrollTop=0);
    await page.screenshot({path:`${dir}/settings-${engine.name()}-${width}x${viewportHeight}.png`});
    await settings.getByRole("button",{name:/Your account/}).click();
    await page.getByText(/Delete my account/i).waitFor();
    assert.deepEqual(errors,[]);
    console.log(engine.name(),`${width}×${viewportHeight}`,"PASS rates, reported zero, trend, bottom sheet, settings and account entry");
    await context.close();
  }
} finally { await browser.close(); }
