import assert from "node:assert/strict";

const { chromium, webkit } = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch(engine === webkit ? {} : {
  ...(process.env.FEEL_CHROME ? { executablePath: process.env.FEEL_CHROME } : {}),
  args: ["--no-sandbox"],
});
const url = process.env.FEEL_URL || "http://127.0.0.1:5590";
assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/?$/);

try {
  for (const [width, height, size, motion] of [
    [320, 568, "Largest", "reduce"], [390, 844, "Normal", "no-preference"],
    [393, 852, "Largest", "no-preference"], [393, 852, "Normal", "reduce"],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height }, isMobile: true, hasTouch: true, reducedMotion: motion,
      serviceWorkers: "block", timezoneId: "America/New_York",
    });
    let january = false;
    await context.route("**/rest/v1/app_data?**", async route => {
      if (route.request().method() !== "GET") return route.continue();
      const response = await route.fetch();
      if (!response.ok()) return route.fulfill({ response });
      const rows = await response.json();
      if (!Array.isArray(rows)) return route.fulfill({ response });
      const data = rows.map(row => {
        if (row.key === "lpc:board:sage-demo:v1" && row.value) {
          const month = january ? "2027-01" : "2026-12";
          return { ...row, value: { ...row.value, ym: month, months: {
            [month]: { stats: { "dev okonjo": { internetUnits: january ? 2 : 16 } } },
          }, goals: {} } };
        }
        const date = /^lpc:board:sage-demo:act:2026-12-(\d{2})$/.exec(row.key);
        if (!date || !row.value) return row;
        const value = { ...row.value };
        const day = Number(date[1]);
        const units = { 1: 1, 3: 0, 4: .5 }[day];
        if (units === undefined) delete value["dev okonjo"];
        else value["dev okonjo"] = { ...value["dev okonjo"], units };
        return { ...row, value };
      });
      return route.fulfill({ response, json: data });
    });
    const page = await context.newPage();
    if (width === 390) await page.clock.install();
    await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await page.addInitScript(() => localStorage.setItem("lpc:last-view", "sage-demo"));
    await page.goto(url);
    await page.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
    await page.locator('input[type=password]').fill("x");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    for (const name of ["Close the round-up", "Back to work"]) {
      await page.addLocatorHandler(page.getByRole("button", { name, exact: true }), button => button.press("Enter"));
    }
    const slider = page.getByRole("slider", { name: "Pace report day" });
    await slider.waitFor();
    // The sign-in animation can mount Home while it still owns focus.
    await page.waitForFunction(() => {
      const zone = document.querySelector("[data-sales-pace-scrub]");
      return zone && !zone.closest("[inert]");
    });
    if (size === "Largest") {
      await page.getByRole("button", { name: "You and help" }).click();
      const settings = page.getByRole("dialog", { name: "Settings" });
      await settings.getByRole("radio", { name: size, exact: true }).click();
      await settings.getByRole("button", { name: "Close", exact: true }).click();
    }
    const readout = page.locator("[data-sales-pace-readout]");
    assert.equal(await readout.count(), 0);
    assert.equal(await page.locator(".sh-pace-title strong").textContent(), "16");
    await slider.focus();
    await page.waitForFunction(() => document.activeElement?.hasAttribute("data-sales-pace-scrub"));
    await slider.press("Home");
    for (const [day, value] of [[1, "1 sold"], [2, "No report"], [3, "0 sold"], [4, "0.5 sold"]]) {
      if (day > 1) await slider.press("ArrowRight");
      const expected = `Dec ${day}, ${value}`;
      await page.waitForFunction(label => document.querySelector("[data-sales-pace-scrub]")?.getAttribute("aria-valuetext") === label, expected)
        .catch(async error => { console.error({width, size, expected, actual: await slider.getAttribute("aria-valuetext")}); throw error; });
      assert.equal(await readout.locator("text").first().textContent(), `Dec ${day} · ${value}`);
      assert.equal(await readout.locator("text").last().textContent(), "Estimated trend & bands");
      assert.ok(await readout.locator("text").last().isVisible());
      assert.ok(await readout.evaluate(tag => {
        const rect = tag.querySelector("rect").getBoundingClientRect();
        const labels = [...tag.querySelectorAll("text")].map(text => text.getBoundingClientRect());
        return labels.every(text => text.left >= rect.left && text.right <= rect.right) &&
          rect.left >= 0 && rect.right <= innerWidth;
      }), "Selected report chip fits inside the plot at the current text size");
    }
    assert.equal(await page.locator(".sh-pace-title strong").textContent(), "16");
    await slider.press("End");
    assert.equal(await slider.getAttribute("aria-valuenow"), "18");
    assert.equal(await slider.getAttribute("aria-valuetext"), "Dec 18, No report");

    await slider.scrollIntoViewIfNeeded();
    const box = await slider.boundingBox();
    const y = Math.round(box.y + box.height * .6);
    const at = day => Math.round(box.x + box.width * (day - 1) / 30);
    const session = engine === chromium ? await context.newCDPSession(page) : null;
    if (session) {
      const touch = (type, x, y) => session.send("Input.dispatchTouchEvent", {
        type, touchPoints: type === "touchEnd" ? [] : [{ x, y }],
      });
      await page.evaluate(() => {
        window.paceTrace = [];
        for (const type of ["pointerdown","pointermove","pointerup","pointercancel","lostpointercapture","touchmove"]) {
          document.addEventListener(type, e => window.paceTrace.push([type, e.clientX, e.target.getAttribute?.("class")]), true);
        }
      });
      await touch("touchStart", at(4), y);
      await touch("touchMove", at(10), y);
      await page.evaluate(() => new Promise(requestAnimationFrame));
      await touch("touchMove", at(15), y);
      await page.evaluate(() => new Promise(requestAnimationFrame));
      await touch("touchEnd");
    } else {
      await page.touchscreen.tap(at(4), y);
      assert.equal(await slider.getAttribute("aria-valuenow"), "4");
      await page.mouse.move(at(4), y);
      await page.mouse.down();
      await page.mouse.move(at(15), y, { steps: 8 });
      await page.mouse.up();
    }
    assert.equal(await slider.getAttribute("aria-valuenow"), "15", JSON.stringify(await page.evaluate(() => window.paceTrace)));
    const dock = page.locator(".sales-room-dock");
    const floor = dock.getByRole("tab", { name: /Floor/i });
    const home = dock.getByRole("tab", { name: /Home/i });
    assert.equal(await home.getAttribute("aria-selected"), "true");
    if (session) {
      const safeY = Math.round(box.y + box.height + 30);
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: width * .79, y: safeY }] });
      for (const fraction of [.65, .5, .35, .18]) {
        await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: width * fraction, y: safeY }] });
      }
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await page.waitForFunction(() => [...document.querySelectorAll(".sales-room-dock [role=tab]")]
        .some(el => /floor/i.test(el.textContent) && el.getAttribute("aria-selected") === "true"));
    } else await floor.click();
    await home.click();
    await slider.waitFor();
    assert.equal(await slider.getAttribute("aria-valuenow"), "15");
    if (width === 390) {
      await page.clock.setFixedTime(new Date("2027-01-01T05:00:00Z"));
      await page.clock.fastForward(61000);
      await page.waitForFunction(() => document.querySelector(".sh-pace-title")?.textContent === "January Pace");
      assert.equal(await slider.count(), 0);
      assert.equal(await readout.count(), 0);
      january = true;
      await page.evaluate(() => window.dispatchEvent(new Event("pageshow")));
      await slider.waitFor();
      await page.waitForFunction(() =>
        document.querySelector("[data-sales-pace-scrub]")?.getAttribute("aria-valuetext") === "Jan 1, No report");
      assert.equal(await slider.getAttribute("aria-valuenow"), "1");
      assert.equal(await page.locator(".sh-pace-title strong").textContent(), "2");
      assert.equal(await readout.count(), 0);
      await slider.press("Home");
      assert.equal(await readout.locator("text").first().textContent(), "Jan 1 · No report");
      console.log(engine.name(), "Eastern rollover and fresh January selection PASS");
    }
    console.log(engine.name(), width, size, motion, session ? "trusted touch" : "trusted mouse", "PASS");
    await context.close();
  }
} finally {
  await browser.close();
}
