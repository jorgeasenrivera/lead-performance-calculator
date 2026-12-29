import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, webkit } from "playwright";

const engine = process.env.FEEL_BROWSER || "chromium";
const browser = await (engine === "webkit" ? webkit : chromium).launch(
  engine === "chromium" ? { executablePath: process.env.FEEL_CHROME || undefined } : {},
);
const out = process.env.EVIDENCE_DIR;
if (out) await mkdir(out, { recursive: true });

try {
  for (const width of [320, 390]) for (const scale of [1, 1.3]) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error));
    await page.goto(`${process.env.FEEL_URL || "http://127.0.0.1:5831"}/scripts/sales-browser/home-details.html`);
    await page.waitForFunction(() => !!window.fixture);
    await page.evaluate((size) => window.fixture.setScale(size), scale);
    const slider = page.getByRole("slider");
    const readout = page.locator(".sales-pace-readout");
    const value = async (expected) => {
      await page.waitForFunction((text) => document.querySelector(".sales-pace-readout strong")?.textContent === text, expected);
    };
    await value("No associate report");
    assert.equal(await readout.isVisible(), false);
    await slider.focus();
    await page.keyboard.press("Home");
    await value("0");
    await page.keyboard.press("ArrowRight");
    await value("0.5");
    await page.keyboard.press("ArrowUp");
    await value("Units unavailable");
    await page.keyboard.press("End");
    await value("Future date");
    const { x, y, width: plotWidth, height } = await slider.boundingBox();
    await page.touchscreen.tap(x + plotWidth / 30, y + height / 2);
    await value("0.5");
    await page.mouse.move(x + plotWidth / 30, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + plotWidth * 10 / 30, y + height / 2, { steps: 4 });
    await page.mouse.up();
    await value("Future date");
    const legend = (await page.locator(".sales-pace-mix").innerText()).replace(/\s+/g, " ");
    assert.equal(legend, "New 0 Used 2.5 Total 2.5");

    const calls = page.getByRole("button", { name: "Calls", exact: true });
    await calls.click();
    const dialog = page.getByRole("dialog", { name: "Calls" });
    await dialog.waitFor();
    await dialog.getByRole("button", { name: "Close Calls" }).waitFor();
    await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Close Calls");
    assert.match(await dialog.innerText(), /Below goal/);
    assert.match(await dialog.innerText(), /Not reported/);
    const status = dialog.getByText("Below goal");
    assert.equal(await status.evaluate((el) => getComputedStyle(el).color), "rgb(106, 49, 41)");
    assert.ok(await dialog.locator(".sales-activity-surface").evaluate((el) => el.getAnimations().length > 0));
    if (out) {
      await page.waitForFunction(() => document.querySelector(".sales-activity-surface").getAnimations().length === 0);
      await page.screenshot({ path: `${out}/${engine}-${width}-${scale}-calls.png` });
    }
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    assert.ok(await calls.evaluate((el) => document.activeElement === el));

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.getByRole("button", { name: "Videos", exact: true }).click();
    const videos = page.getByRole("dialog", { name: "Videos" });
    assert.match(await videos.innerText(), /Goal met/);
    assert.equal(await videos.locator(".sales-activity-surface").evaluate((el) => el.getAnimations().length), 0);
    await videos.getByRole("button", { name: "Close Videos" }).click();
    await videos.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Tasks", exact: true }).click();
    const tasks = page.getByRole("dialog", { name: "Tasks" });
    assert.match(await tasks.innerText(), /Completed\s+4\s+Posted\s+5/);
    assert.equal(await tasks.getByRole("checkbox").count(), 0);
    const grip = tasks.locator(".sales-activity-grip");
    const box = await grip.boundingBox();
    await page.mouse.move(box.x + 40, box.y + 12);
    await page.mouse.down();
    await page.mouse.move(box.x + 40, box.y + 125, { steps: 6 });
    await page.mouse.up();
    await tasks.waitFor({ state: "hidden" });

    await page.evaluate(() => {
      const f = window.fixture;
      f.setState({ date: "2027-01-04", scope: "store-b/associate-b/2027-01",
        report: f.report, activityReport: f.activityReport, monthly: f.monthly });
    });
    await value("Loading report");
    assert.equal(await page.locator(".sales-pace-mix").count(), 0);
    await calls.click();
    assert.match(await dialog.innerText(), /Loading report/);
    await page.evaluate(() => {
      const f = window.fixture;
      f.setState({ date: "2027-01-04", scope: "store-b/associate-b/2027-01",
        report: { ...f.report, scope: "store-b/associate-b/2027-01", status: "failed" },
        activityReport: { ...f.activityReport, scope: "store-b/associate-b/2027-01", status: "failed" }, monthly: f.monthly });
    });
    await value("Report unavailable");
    assert.match(await dialog.innerText(), /Report unavailable/);
    await page.evaluate(() => {
      const f = window.fixture;
      f.setState({ date: "2027-02-01", scope: "store-b/associate-b/2027-02", report: f.report,
        activityReport: f.activityReport, monthly: f.monthly });
    });
    await dialog.waitFor({ state: "hidden" });
    assert.equal(await slider.getAttribute("aria-valuenow"), "1");
    assert.equal(await slider.getAttribute("aria-valuemax"), "28");
    await value("Loading report");
    assert.equal(await page.locator(".sales-pace-mix").count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    assert.deepEqual(errors, []);
    console.log(`PASS ${engine} ${width}px scale ${scale}: day data, keyboard/touch, motion, sheets, stale scope and rollover`);
    await context.close();
  }
} finally {
  await browser.close();
}
