import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";

const engine = process.env.FEEL_BROWSER || "chromium";
const browser = await (engine === "webkit" ? webkit : chromium).launch(
  engine === "chromium" ? { executablePath: process.env.FEEL_CHROME || undefined } : {},
);
const origin = process.env.FEEL_URL || "http://127.0.0.1:5590";
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+\/?$/);

// Node wall time stays independent of page.clock. A stuck Playwright call
// must fail the probe even if the browser also stops answering close().
async function stage(name, run) {
  const started = performance.now();
  console.log(engine, "START", name);
  const deadline = setTimeout(() => {
    throw new Error(`Sales home-month stalled at ${name} after 30000 ms wall time`);
  }, 30000);
  try {
    const result = await run();
    console.log(engine, "DONE", name, `${Math.round(performance.now() - started)} ms`);
    return result;
  } finally {
    clearTimeout(deadline);
  }
}

try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 },
    isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block", timezoneId: "America/New_York" });
  const page = await context.newPage();
  let boardMode = "december";
  let reads = 0, associate;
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
      associate = value.roster.find(person => person.name === "Dev Okonjo").id;
      const month = requestedMode === "december" ? "2026-12" : requestedMode === "february" ? feb : jan;
      const equalName = requestedMode === "identical";
      const competing = { id: "competing-fixture", name: equalName ? "Dev Okonjo" : "Dev O." };
      const stats = { "dev o.": { internetUnits: 16 } };
      const goals = { "dev o.": 77 };
      if (requestedMode !== "absent") {
        stats["dev okonjo"] = { internetUnits: requestedMode === "zero" ? 0 : requestedMode === "december" ? 19 : 0.5 };
        if (requestedMode === "zero" || requestedMode === "december") goals["dev okonjo"] = 23;
      }
      if (requestedMode === "goal") {
        stats["dev okonjo"] = { internetUnits: 7.5 };
        goals["dev okonjo"] = 7;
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
    localStorage.setItem("lpcf:pref:mile", "1");
    window.awardWrites = [];
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && key.startsWith("lpcf:mile:")) window.awardWrites.push([key, value]);
      return write.call(this, key, value);
    };
  });
  await page.goto(origin);
  await page.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
  await page.locator('input[type=password]').fill("x");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForFunction(() => !document.querySelector("#root").inert && !!document.querySelector(".sh-pace-title"));
  const title = page.locator(".sh-pace-title");
  const chart = page.locator(".mc-trail svg");
  const award = page.locator(".mc-award");
  const key = month => `lpcf:mile:sage-demo:${month}:${associate}`;
  const saved = month => page.evaluate(k => localStorage.getItem(k), key(month));
  const acknowledge = async (month, heading, units, mark) => {
    await award.waitFor();
    assert.equal(await award.locator("h2").textContent(), heading);
    assert.equal(await award.locator(".mc-award-tally b").textContent(), units);
    assert.equal(await saved(month), mark);
    const back = award.getByRole("button", { name: "Back to work" });
    await page.waitForFunction(() => document.activeElement?.matches(".mc-award-done"));
    await page.keyboard.press("Tab");
    assert.ok(await back.evaluate(button => document.activeElement === button));
    await back.click();
    await award.waitFor({ state: "detached" });
    await page.waitForFunction(() => !document.querySelector("#root").inert);
  };
  const expectUnavailable = async () => {
    assert.equal(await award.count(), 0);
    assert.equal(await chart.count(), 0);
    assert.equal(await title.locator("strong").count(), 0);
    assert.equal(await page.locator(".mc-units-none").innerText(), "No month row yet");
    await page.getByRole("button", { name: "Position", exact: true }).click();
    assert.match(await page.locator(".sh-position").innerText(), /No leaderboard position/);
    await page.getByRole("button", { name: "Pace", exact: true }).click();
  };
  const reloadBoard = async (mode, expectAward = false, observe = (_, run) => run()) => {
    boardMode = mode;
    const response = page.waitForResponse(res => new URL(res.url()).searchParams.get("key") === "eq.lpc:board:sage-demo:v1");
    await observe(`${mode}: reload page`, () => page.reload());
    const boardResponse = await observe(`${mode}: wait for board response`, () => response);
    await observe(`${mode}: finish board response`, () => boardResponse.finished());
    if (expectAward) return;
    await observe(`${mode}: wait for Home ready`, () =>
      page.waitForFunction(() => !document.querySelector("#root").inert && !!document.querySelector(".sh-pace-title")));
  };

  const waitTitle = expected => page.waitForFunction(t =>
    document.querySelector(".sh-pace-title")?.textContent === t, expected);
  const waitCount = expected => page.waitForFunction(value =>
    document.querySelector(".sh-pace .sh-current")?.textContent === value, expected);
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
  assert.equal(await saved(jan), null);
  assert.deepEqual(await page.evaluate(() => window.awardWrites), []);
  boardMode = "zero";
  await foreground();
  await waitTitle("January PaceGoal 23");
  await waitCount("0");
  assert.equal(reads, mounted + 1, "coalesce simultaneous foreground signals");
  assert.match(await chart.getAttribute("aria-label"), /Monthly sales: 0 sold/);
  await foreground();
  await page.clock.fastForward(121000);
  assert.equal(reads, mounted + 1, "a reported zero is current");

  await page.clock.setFixedTime(new Date("2027-01-01T04:59:00Z"));
  assert.equal(await saved(jan), "0");
  await reloadBoard("december", true);
  await acknowledge("2026-12", "Unit 15.", "19", "15");
  await page.clock.fastForward(61000);
  await waitTitle("December PaceGoal 23");
  await waitCount("19");
  await page.clock.setFixedTime(new Date("2027-01-01T05:00:00Z"));
  await page.clock.fastForward(61000);
  await waitTitle("January Pace");
  await expectUnavailable();

  assert.equal(await saved(jan), "0");
  boardMode = "goal";
  await foreground();
  await acknowledge(jan, "Goal made.", "7.5", "7");
  await waitTitle("January PaceGoal 7");
  await waitCount("7.5");
  await foreground();
  await page.clock.fastForward(121000);
  assert.deepEqual(await page.evaluate(k => window.awardWrites.filter(([name]) => name === k), key(jan)), [[key(jan), "7"]]);
  await reloadBoard("goal");
  await waitTitle("January PaceGoal 7");
  await waitCount("7.5");
  assert.equal(await award.count(), 0);
  assert.deepEqual(await page.evaluate(() => window.awardWrites), []);
  console.log(engine, "PASS enabled milestones, no stale key, valid December threshold and one January goal after recovery");

  for (const mode of ["other-store", "absent", "identical"]) {
    await reloadBoard(mode, false, stage);
    await stage(`${mode}: check unavailable board`, expectUnavailable);
  }
  boardMode = "fraction";
  await stage("half-credit: advance page clock", () => page.clock.fastForward(121000));
  await stage("half-credit: wait for Pace title and plotted count", async () => {
    await waitTitle("January Pace");
    await waitCount("0.5");
  });
  assert.equal(await award.count(), 0);
  assert.equal(await saved(jan), "7");
  await page.getByRole("button", { name: "Position", exact: true }).click();
  assert.equal(await page.locator(".sh-position strong").innerText(), "#2");
  console.log(engine, "PASS ET year rollover, store, identity, cadence, zero and half-credit");
  await stage("close browser context", () => context.close());
} finally {
  await stage("close browser", () => browser.close());
}
