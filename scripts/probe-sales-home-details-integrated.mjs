import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, webkit } from "playwright";
const engine = process.env.FEEL_BROWSER || "chromium";
const browser = await (engine === "webkit" ? webkit : chromium).launch(
  engine === "chromium" ? { executablePath: process.env.FEEL_CHROME || undefined } : {},
);
const origin = process.env.FEEL_URL || "http://127.0.0.1:5833";
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+\/?$/);
const output = process.env.EVIDENCE_DIR;
if (output) await mkdir(output, { recursive: true });
try {
  for (const width of [320, 390]) for (const scale of ["1", "1.3"]) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true,
      hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block", timezoneId: "America/New_York" });
    const page = await context.newPage();
    const appReduce = width === 390 && scale === "1.3";
    await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await page.addInitScript((scale) => {
      localStorage.setItem("lpc:last-view", "sage-demo");
      localStorage.setItem("lpcf:pref:mile", "0");
      localStorage.setItem("lpcf:pref:text", scale);
    }, scale);
    await page.goto(origin);
    await page.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
    await page.locator('input[type=password]').fill("x");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();

    const slider = page.getByRole("slider", { name: "Select report date" });
    await slider.waitFor({ timeout: 20000 });
    await page.waitForFunction(() => {
      const value = document.querySelector(".sales-pace-readout strong")?.textContent;
      return value && value !== "Loading report" && value !== "Report unavailable";
    });
    await page.waitForFunction(() => !document.querySelector("#root").inert);
    const motionRoot = page.locator(".lpc > [data-sales-motion-root]");
    if (appReduce) {
      const profile = await page.getByRole("button", { name: "You and help" }).boundingBox();
      assert.ok(profile && profile.x >= 0 && profile.x + profile.width <= width);
      await page.touchscreen.tap(profile.x + profile.width / 2, profile.y + profile.height / 2);
      const settings = page.getByRole("dialog", { name: "Settings" });
      const setting = settings.getByRole("switch", { name: "Reduce Motion", exact: true });
      await setting.click();
      assert.equal(await setting.getAttribute("aria-checked"), "true");
      await settings.getByRole("button", { name: "Close", exact: true }).click();
      await settings.waitFor({ state: "hidden" });
    }
    if (scale === "1" || appReduce) {
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await motionRoot.waitFor({ state: appReduce ? "attached" : "detached" });
    }
    await slider.press("End");
    await page.waitForFunction(() => document.querySelector(".sales-pace-readout strong")?.textContent === "Future date");
    await slider.press("Home");
    await page.waitForFunction(() => /December 1, 2026/.test(document.querySelector(".sales-pace-readout").textContent));
    const plot = await slider.boundingBox();
    await page.touchscreen.tap(plot.x + plot.width / 3, plot.y + plot.height / 2);
    await page.waitForFunction(() => Number(document.querySelector(".sales-pace-zone").getAttribute("aria-valuenow")) > 1);
    const position = page.getByRole("button", { name: "Position", exact: true });
    const pace = page.getByRole("button", { name: "Pace", exact: true });
    await position.click();
    await page.locator(".sh-position").waitFor();
    assert.equal(await position.getAttribute("aria-pressed"), "true");
    assert.equal(await slider.count(), 0);
    assert.equal(await page.locator(".sh-position").evaluate(el => getComputedStyle(el).animationName),
      scale === "1.3" ? "none" : "sh-position-enter");
    if (output) await page.screenshot({ path: `${output}/${engine}-${width}-${scale}-position.png` });
    await pace.click();
    await slider.waitFor();
    assert.equal(await pace.getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator(".sh-pace").evaluate(el => getComputedStyle(el).animationName), "none");
    const opener = page.getByRole("button", { name: "Closing detail" });
    await opener.click();
    const rates = page.getByRole("dialog", { name: "Closing rates" });
    const trend = rates.locator(".sh-closing-trend");
    await trend.waitFor();
    assert.match(await trend.innerText(), /Last 30 days/);
    const buttons = rates.locator("button.mc-cl");
    assert.ok(await buttons.count() >= 2);
    const second = buttons.nth(1);
    await second.click();
    assert.equal(await second.getAttribute("aria-pressed"), "true");
    assert.equal(await trend.count(), 1);
    await second.click();
    assert.equal(await second.getAttribute("aria-pressed"), "true");
    assert.equal(await trend.count(), 1);
    if (output) await page.screenshot({ path: `${output}/${engine}-${width}-${scale}-rates.png` });
    await second.press("Escape");
    await rates.waitFor({ state: "hidden" });
    assert.equal(await opener.evaluate(el => el === document.activeElement), true);
    const homeRows = page.locator(".sh-today button.mc-row");
    assert.equal(await homeRows.count(), 3);
    const initial = await homeRows.allTextContents();
    for (const [index, name] of ["Calls", "Videos", "Tasks"].entries()) {
      await homeRows.nth(index).click();
      const dialog = page.getByRole("dialog", { name });
      assert.match(await dialog.innerText(), index < 2 ? /Goal/ : /Posted/);
      if (scale === "1.3") assert.equal(await dialog.locator(".sales-activity-surface").evaluate(el => el.getAnimations().length), 0);
      assert.equal(await dialog.getByRole("checkbox").count(), 0);
      await dialog.getByRole("button", { name: `Close ${name}` }).click();
      await dialog.waitFor({ state: "hidden" });
      assert.equal(await homeRows.nth(index).evaluate((el) => document.activeElement === el), true);
    }
    assert.deepEqual(await homeRows.allTextContents(), initial);
    console.log(`PASS ${engine} ${width}px scale ${scale}: actual Home, Position, persistent rates and three detail sheets`);
    await context.close();
  }
} finally {
  await browser.close();
}
