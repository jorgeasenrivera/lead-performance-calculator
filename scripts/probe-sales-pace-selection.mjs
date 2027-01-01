import assert from "node:assert/strict";

const { chromium, webkit } = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch(engine === webkit ? {} : {
  ...(process.env.FEEL_CHROME ? { executablePath: process.env.FEEL_CHROME } : {}),
  args: ["--no-sandbox"],
});
const mock = "http://127.0.0.1:" + (process.env.PROPOSAL_MOCK_PORT || "5433");
const [link] = await fetch(mock + "/rest/v1/floor_people").then(response => response.json());
const [profile] = await fetch(mock + "/rest/v1/profiles").then(response => response.json());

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
            [month]: { stats: { "dev okonjo": { internetUnits: january ? 2 : 16, newUnits: january ? 1 : 10, usedUnits: january ? 1 : 6 } } },
          }, goals: width === 390 && !january ? { "dev okonjo": 20 } : {} } };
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
    const chart = page.getByRole("group", { name: /Monthly sales: 16 sold/ });
    const count = chart.locator(".sh-current");
    assert.equal(await count.textContent(), "16");
    const goal = page.locator(".sh-pace-title > span");
    if (width === 390) assert.equal(await goal.textContent(), "Goal 20");
    else assert.equal(await goal.count(), 0);
    assert.equal(await page.locator(".sh-pace .mc-legend").textContent(), "New 10Used 6");
    assert.doesNotMatch(await page.locator(".sh-pace .mc-legend").textContent(), /Total/);
    const countFits = await count.evaluate(node => {
      const text = node.getBBox();
      const box = node.previousElementSibling.getBBox();
      const view = node.ownerSVGElement.viewBox.baseVal;
      return parseFloat(getComputedStyle(node).fontSize) === 14 &&
        text.x >= box.x && text.x + text.width <= box.x + box.width &&
        text.y >= box.y && text.y + text.height <= box.y + box.height &&
        box.x >= view.x && box.x + box.width <= view.x + view.width &&
        box.y >= view.y && box.y + box.height <= view.y + view.height;
    });
    assert.ok(countFits, "the larger plotted count fits inside its label and chart");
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
    assert.equal(await page.locator(".sh-pace .sh-current").textContent(), "16");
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
      assert.equal(await page.locator(".sh-pace .sh-current").textContent(), "2");
      assert.equal(await readout.count(), 0);
      await slider.press("Home");
      assert.equal(await readout.locator("text").first().textContent(), "Jan 1 · No report");
      console.log(engine.name(), "Eastern rollover and fresh January selection PASS");
    }
    console.log(engine.name(), width, size, motion, session ? "trusted touch" : "trusted mouse", "PASS");
    await context.close();
  }
  await checkIdentity();
} finally {
  await browser.close();
}

async function checkIdentity() {
  const context = await browser.newContext({
    viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, reducedMotion: "reduce",
    serviceWorkers: "block", timezoneId: "America/New_York",
  });
  const nextRoster = "fixture-next-roster";
  const nextAccount = "00000000-0000-4000-8000-000000000099";
  let current = { account: link.user_id, roster: link.person_id, units: 1 };
  let release;
  let requestHeld;
  let responseFinished;
  const finished = new Promise(resolve => { responseFinished = resolve; });
  const held = new Promise(resolve => { requestHeld = resolve; });
  const delayed = new Promise(resolve => { release = resolve; });
  await context.route("**/auth/v1/token?**", async route => {
    const turn = current;
    const response = await route.fetch();
    const json = await response.json();
    return route.fulfill({ response, json: { ...json, user: { ...json.user, id: turn.account } } });
  });
  await context.route("**/rest/v1/profiles?**", route =>
    route.fulfill({ json: [{ ...profile, id: current.account }] }));
  await context.route("**/rest/v1/floor_people?**", route =>
    route.fulfill({ json: [{ ...link, user_id: current.account, person_id: current.roster }] }));
  await context.route("**/rest/v1/app_data?**", async route => {
    if (route.request().method() !== "GET") return route.continue();
    const turn = current;
    const response = await route.fetch();
    const rows = await response.json();
    if (!response.ok() || !Array.isArray(rows)) return route.fulfill({ response });
    const withLink = list => list?.map(person => person.id === link.person_id
      ? { ...person, id: turn.roster } : person);
    const data = rows.map(row => {
      if (row.key === "lpc:board:sage-demo:v1" && row.value) {
        return { ...row, value: { ...row.value,
          roster: withLink(row.value.roster), people: withLink(row.value.people),
          ym: "2026-12", months: { "2026-12": { stats: { "dev okonjo": { internetUnits: 16 } } } },
        } };
      }
      if (row.key !== "lpc:board:sage-demo:act:2026-12-01" || !row.value) return row;
      return { ...row, value: { ...row.value, "dev okonjo": { units: turn.units } } };
    });
    if (turn.hold && data.some(row => row.key.endsWith(":act:2026-12-01") && row.value)) {
      requestHeld();
      await delayed;
      try {
        await route.fulfill({ response, json: data });
      } catch (error) {
        if (!/aborted|closed|cancelled|canceled|interception|Invalid InterceptionId/i.test(error.message)) throw error;
      } finally {
        responseFinished();
      }
      return;
    }
    return route.fulfill({ response, json: data });
  });
  await context.route("**/rest/v1/floor_public?**", async route => {
    if (!current.duplicate || route.request().method() !== "GET") return route.continue();
    const query = new URL(route.request().url()).searchParams;
    if (query.get("id") !== "eq.sage-demo:2026-12-18") return route.continue();
    const updated_at = "2026-12-18T16:00:00Z";
    const data = { updatedAt: updated_at, line: [], assists: [], checkouts: [], history: [], roster: [
      { id: current.roster, name: "Dev Okonjo" }, { id: "ambiguous-peer", name: " DEV   OKONJO " },
    ] };
    return route.fulfill({ json: [query.get("select") === "updated_at" ? { updated_at } : { data, updated_at }] });
  });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
  await page.addInitScript(() => localStorage.setItem("lpc:last-view", "sage-demo"));
  await page.goto(url);
  const slider = page.getByRole("slider", { name: "Pace report day" });
  for (const name of ["Close the round-up", "Back to work"]) {
    await page.addLocatorHandler(page.getByRole("button", { name, exact: true }), button => button.press("Enter"));
  }
  const signIn = async () => {
    await page.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
    await page.locator('input[type=password]').fill("x");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await slider.waitFor();
    await page.waitForFunction(() => !document.querySelector("[data-sales-pace-scrub]")?.closest("[inert]"));
    await slider.press("Home");
  };
  const signOut = async () => {
    await page.evaluate(async () => {
      const { supabase } = await import("/src/LeadPerformanceCalculator.jsx");
      await supabase.auth.signOut({ scope: "local" });
    });
    await page.getByRole("button", { name: "Sign in", exact: true }).waitFor();
  };
  const expect = value => page.waitForFunction(expected =>
    document.querySelector("[data-sales-pace-scrub]")?.getAttribute("aria-valuetext") === expected, value);
  try {
    await signIn();
    await expect("Dec 1, 1 sold");
    assert.ok(await page.evaluate(() => JSON.parse(localStorage.getItem("lpcf:days:sage-demo:dev okonjo"))
      ["lpc:board:sage-demo:act:2026-12-01"]?.r?.units === 1));
    await signOut();
    current = { account: link.user_id, roster: nextRoster, units: 9, hold: true };
    await signIn();
    await Promise.race([held, page.waitForTimeout(10000).then(() => { throw Error("Scoped daily request not issued"); })]);
    await expect("Dec 1, Loading report");
    await signOut();
    current = { account: nextAccount, roster: nextRoster, units: .5 };
    await signIn();
    await expect("Dec 1, 0.5 sold");
    release();
    await finished;
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await expect("Dec 1, 0.5 sold");
    await signOut();
    current = { account: nextAccount, roster: nextRoster, units: .5, duplicate: true };
    await signIn();
    await expect("Dec 1, Report unavailable");
    assert.equal(await page.locator(".sh-pace .sh-current").textContent(), "16");
    await page.getByRole("button", { name: /Coaching/i }).click();
    await page.getByRole("dialog", { name: /Coaching/i }).waitFor();
    console.log(engine.name(), "equal-stamp roster and account switch, delayed response, duplicate name, Coaching PASS");
  } finally {
    release();
    await context.close();
  }
}
