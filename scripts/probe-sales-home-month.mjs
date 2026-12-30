import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";

const engine = process.env.FEEL_BROWSER || "chromium";
const browser = await (engine === "webkit" ? webkit : chromium).launch(
  engine === "chromium" ? { executablePath: process.env.FEEL_CHROME || undefined } : {},
);
const origin = process.env.FEEL_URL || "http://127.0.0.1:5590";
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
        stats["dev okonjo"] = { internetUnits: requestedMode === "zero" ? 0 : requestedMode === "december" ? 19 : 0.5 };
        if (requestedMode === "zero" || requestedMode === "december") goals["dev okonjo"] = 23;
      }
      if (requestedMode === "february") stats["current colleague"] = { internetUnits: 0.5 };
      return { ...row, value: { ...value, storeId: requestedMode === "other-store" ? "other" : "sage-demo",
        ym: month, roster: [...(value.roster || []), competing], people: [...(value.people || []), competing],
        goals, months: { [month]: { stats } } } };
    };
    await route.fulfill({ response, json: Array.isArray(payload) ? payload.map(transform) : transform(payload) });
  });
  await page.clock.install();
  await page.clock.setFixedTime(new Date("2027-01-01T05:00:00Z"));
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
    assert.equal(await chart.count(), 0);
    assert.equal(await title.locator("strong").count(), 0);
    assert.equal(await page.locator(".mc-units-none").innerText(), "No month row yet");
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

  const waitTitle = expected => page.waitForFunction(t =>
    document.querySelector(".sh-pace-title")?.textContent === t, expected);
  const foreground = () => page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("pageshow"));
  });
  await page.waitForTimeout(16200);
  const mounted = reads;
  console.log(engine, "stale January mount, board reads in 16.2 seconds", mounted);
  assert.equal(mounted, 4, "same as the unmodified development build");
  await waitTitle("January Pace");
  await expectUnavailable();
  boardMode = "zero";
  await foreground();
  await waitTitle("January Pace0 of 23 goal");
  assert.equal(reads, mounted + 1, "coalesce simultaneous foreground signals");
  assert.match(await chart.getAttribute("aria-label"), /Monthly sales: 0 sold/);
  await foreground();
  await page.clock.fastForward(121000);
  assert.equal(reads, mounted + 1, "a reported zero is current");

  await page.clock.setFixedTime(new Date("2027-01-01T04:59:00Z"));
  await reloadBoard("december");
  await page.clock.fastForward(61000);
  await waitTitle("December Pace19 of 23 goal");
  await page.clock.setFixedTime(new Date("2027-01-01T05:00:00Z"));
  await page.clock.fastForward(61000);
  await waitTitle("January Pace");
  await expectUnavailable();

  for (const mode of ["other-store", "absent", "identical"]) {
    await reloadBoard(mode);
    await expectUnavailable();
  }
  boardMode = "fraction";
  await page.clock.fastForward(121000);
  await waitTitle("January Pace0.5 sold");
  await page.getByRole("button", { name: "Position", exact: true }).click();
  assert.equal(await page.locator(".sh-position strong").innerText(), "#2");
  console.log(engine, "PASS ET year rollover, store, identity, cadence, zero and half-credit");
  await context.close();
} finally {
  await browser.close();
}
