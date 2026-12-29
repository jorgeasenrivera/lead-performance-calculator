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
  const jan = "2027-01", feb = "2027-02";
  await context.route("**/rest/v1/app_data?**", async route => {
    const request = new URL(route.request().url());
    if (request.searchParams.get("key") !== "eq.lpc:board:sage-demo:v1") return route.continue();
    const requestedMode = boardMode;
    const response = await route.fetch();
    const payload = await response.json();
    const transform = row => {
      if (!row?.value) return row;
      const value = row.value;
      const month = requestedMode === "december" ? "2026-12" : requestedMode === "february" ? feb : jan;
      const associate = { internetUnits: requestedMode === "january" ? 0 : requestedMode === "february" ? 0.5 : 9 };
      const name = requestedMode === "december" ? "retired december" : "current colleague";
      const stats = { "dev okonjo": associate, [name]: associate, leader: { internetUnits: 20 } };
      return { ...row, value: { ...value, storeId: requestedMode === "other-store" ? "other" : "sage-demo",
        ym: month, goals: { "dev okonjo": requestedMode === "december" ? 99 : 23 }, months: { [month]: { stats } } } };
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
  const pace = page.getByRole("button", { name: "Pace", exact: true });
  const position = page.getByRole("button", { name: "Position", exact: true });
  const title = page.locator(".sh-pace-title");
  const chart = page.locator(".mc-trail svg");
  await position.click();
  assert.match(await page.locator(".sh-position").innerText(), /No leaderboard position/);
  assert.equal(await page.getByRole("button", { name: "View leaderboard" }).count(), 0);
  await pace.click();
  assert.match(await title.innerText(), /^January Pace\s*$/);
  assert.equal(await chart.getAttribute("aria-label"), "No monthly total");
  boardMode = "other-store";
  await page.waitForResponse(res => new URL(res.url()).searchParams.get("key") === "eq.lpc:board:sage-demo:v1");
  assert.equal(await chart.getAttribute("aria-label"), "No monthly total");
  boardMode = "january";
  await page.waitForFunction(() => /0 of 23 goal/.test(document.querySelector(".sh-pace-title")?.textContent));
  assert.match(await chart.getAttribute("aria-label"), /Monthly sales: 0 sold/);
  await position.click();
  assert.match(await page.locator(".sh-position").innerText(), /2nd/);
  assert.doesNotMatch(await page.locator(".sh-position").innerText(), /Retired December/);
  await pace.click();
  await page.clock.setFixedTime(new Date("2027-02-02T16:00:00Z"));
  await page.clock.fastForward(60000);
  await page.waitForFunction(() => /February Pace/.test(document.querySelector(".sh-pace-title")?.textContent), null, { timeout: 30000 });
  assert.equal(await chart.getAttribute("aria-label"), "No monthly total");
  boardMode = "february";
  await page.waitForFunction(() => /0\.5 of 23 goal/.test(document.querySelector(".sh-pace-title")?.textContent));
  assert.match(await chart.getAttribute("aria-label"), /Monthly sales: 0\.5 sold/);
  await position.click();
  assert.match(await page.locator(".sh-position").innerText(), /2nd[\s\S]+Current Colleague/);
  assert.doesNotMatch(await page.locator(".sh-position").innerText(), /Retired December/);
  console.log(`PASS ${engine} mounted Home: stale month and store rejected, January zero and February half-credit rendered`);
  await context.close();

  const scopePage = await browser.newPage();
  await scopePage.goto(`${origin}/scripts/sales-browser/home-month-scope.html`);
  const requested = n => scopePage.waitForFunction(count => window.monthProbe?.pending.length >= count, n);
  const scope = values => scopePage.evaluate(value => window.monthProbe.setScope(value), values);
  const waiting = () => scopePage.getByText("Unavailable", { exact: true }).waitFor();
  const resolve = (index, store, month, number) => scopePage.evaluate(({ index, store, month, number }) =>
    window.monthProbe.pending[index].resolve({ storeId: store, ym: month, months: { [month]: { stats: { employee: { internetUnits: number } } } } }),
  { index, store, month, number });
  await requested(1);
  await waiting();
  await scope({ store: "second", account: "a", associate: "a", month: jan });
  await requested(2);
  await resolve(0, "first", jan, 19);
  await waiting();
  await scope({ store: "second", account: "b", associate: "b", month: jan });
  await requested(3);
  await resolve(1, "second", jan, 24);
  await waiting();
  await resolve(2, "second", jan, 0);
  await scopePage.waitForFunction(() => /"internetUnits":0/.test(document.querySelector("output").textContent));
  await scope({ store: "second", account: "c", associate: "b", month: jan });
  await waiting();
  await scope({ store: "second", account: "c", associate: "c", month: feb });
  await requested(4);
  await waiting();
  await resolve(3, "second", feb, 0.5);
  await scopePage.waitForFunction(() => /"internetUnits":0\.5/.test(document.querySelector("output").textContent));
  console.log(`PASS ${engine} scope: pending, late prior store and account, mismatched associate, February half-credit`);
} finally {
  await browser.close();
}
