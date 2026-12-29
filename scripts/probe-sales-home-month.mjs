import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";

const engine = process.env.FEEL_BROWSER || "chromium";
const browser = await (engine === "webkit" ? webkit : chromium).launch(
  engine === "chromium" ? { executablePath: process.env.FEEL_CHROME || undefined } : {},
);
const origin = process.env.FEEL_URL || "http://127.0.0.1:5594";
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+\/?$/);

try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block", timezoneId: "America/New_York" });
  const page = await context.newPage();
  let boardMode = "december";
  let reads = 0;
  const jan = "2027-01", feb = "2027-02";
  await context.route("**/rest/v1/app_data?**", async route => {
    const request = new URL(route.request().url());
    if (request.searchParams.get("key") !== "eq.lpc:board:sage-demo:v1") return route.continue();
    reads++;
    const requestedMode = boardMode;
    const response = await route.fetch();
    const payload = await response.json();
    const transform = row => {
      if (!row?.value) return row;
      const value = row.value;
      const month = requestedMode === "december" ? "2026-12" : requestedMode === "february" ? feb : jan;
      const equalName = requestedMode === "identical";
      const competing = { id: "competing-fixture", name: equalName ? "Dev Okonjo" : "Dev O." };
      const stats = { "dev o.": { internetUnits: 16 } };
      const goals = { "dev o.": 77 };
      if (requestedMode !== "absent") {
        stats["dev okonjo"] = { internetUnits: requestedMode === "zero" ? 0 : requestedMode === "december" ? 9 : 0.5 };
        if (requestedMode === "zero" || requestedMode === "february") goals["dev okonjo"] = 23;
      }
      if (requestedMode === "february") stats["current colleague"] = { internetUnits: 0.5 };
      return { ...row, value: { ...value, storeId: requestedMode === "other-store" ? "other" : "sage-demo",
        ym: month, roster: [...(value.roster || []), competing], people: [...(value.people || []), competing],
        goals, months: { [month]: { stats } } } };
    };
    await route.fulfill({ response, json: Array.isArray(payload) ? payload.map(transform) : transform(payload) });
  });
  await page.clock.install();
  await page.clock.setFixedTime(new Date("2027-01-02T16:00:00Z"));
  await page.addInitScript(() => {
    localStorage.setItem("lpc:last-view", "sage-demo");
    localStorage.setItem("lpcf:pref:mile", "0");
  });
  await page.goto(origin);
  await page.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
  await page.locator('input[type=password]').fill("x");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForFunction(() => !document.querySelector("#root").inert && !!document.querySelector(".sh-pace-title"));
  const title = page.locator(".sh-pace-title");
  const chart = page.locator(".mc-trail svg");
  const expectUnavailable = async () => {
    assert.equal(await chart.getAttribute("aria-label"), "No monthly total");
    await page.getByRole("button", { name: "Position", exact: true }).click();
    assert.match(await page.locator(".sh-position").innerText(), /No leaderboard position/);
    await page.getByRole("button", { name: "Pace", exact: true }).click();
  };
  const reloadBoard = async (mode) => {
    boardMode = mode;
    const response = page.waitForResponse(res => new URL(res.url()).searchParams.get("key") === "eq.lpc:board:sage-demo:v1");
    await page.reload();
    await (await response).finished();
    await page.waitForFunction(() => !document.querySelector("#root").inert && !!document.querySelector(".sh-pace-title"));
  };

  // Measure the old cadence across the same window that exposed the new timer.
  // Set MEASURE_BOARD_READS=1 on the baseline to record it independently.
  await page.waitForTimeout(16200);
  console.log(`${engine} board reads over the 16.2s stale-January window: ${reads}`);
  if (!process.env.MEASURE_BOARD_READS) {
    assert.equal(reads, Number(process.env.EXPECT_BOARD_READS || 4));
    assert.match(await title.innerText(), /^January Pace\s*$/);
    await expectUnavailable();
    for (const mode of ["other-store", "absent", "identical"]) {
      await reloadBoard(mode);
      await expectUnavailable();
    }
    await reloadBoard("zero");
    await page.waitForFunction(() => /0 of 23 goal/.test(document.querySelector(".sh-pace-title")?.textContent));
    assert.match(await chart.getAttribute("aria-label"), /Monthly sales: 0 sold/);

    await reloadBoard("fraction");
    await page.waitForFunction(() => /0\.5 sold/.test(document.querySelector(".sh-pace-title")?.textContent));
    assert.doesNotMatch(await title.innerText(), /77/);
    await page.getByRole("button", { name: "Position", exact: true }).click();
    assert.match(await page.locator(".sh-position").innerText(), /2nd/);
    await page.getByRole("button", { name: "Pace", exact: true }).click();

    await page.clock.setFixedTime(new Date("2027-02-02T16:00:00Z"));
    await page.clock.fastForward(60000);
    await page.waitForFunction(() => /February Pace/.test(document.querySelector(".sh-pace-title")?.textContent));
    await expectUnavailable();
    await reloadBoard("february");
    await page.waitForFunction(() => /0\.5 of 23 goal/.test(document.querySelector(".sh-pace-title")?.textContent));
    await page.getByRole("button", { name: "Position", exact: true }).click();
    assert.match(await page.locator(".sh-position").innerText(), /2nd[\s\S]+Current Colleague/);
    console.log(`PASS ${engine} mounted Home: old month/store, missing own report, alias collision, identical names, zero and half-credit`);
  }
  await context.close();
} finally {
  await browser.close();
}
