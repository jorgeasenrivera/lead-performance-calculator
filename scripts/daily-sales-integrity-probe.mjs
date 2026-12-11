import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { normalizeActivityPair, normalizePhoneActivityPair } from "./daily-sales-integrity-copy.mjs";
import { collectActivitySnapshot } from "./daily-sales-integrity-snapshot.mjs";

const BEFORE = process.env.DAILY_BEFORE_URL || "http://127.0.0.1:49216/";
const AFTER = process.env.DAILY_AFTER_URL || "http://127.0.0.1:49215/";
const OUT = "daily-integrity-evidence";
const UNAVAILABLE = "Daily totals unavailable";
const mockRows = (store) => [20, 21].map((day, i) => ({
  key: `lpc:store:${store}:digest:2026-09-${day}`,
  value: { d: `2026-09-${day}`, ev: 7, v: { cleared: i + 1 }, u: 10 + 11 * i,
    nu: 6 + 7 * i, uu: 4 + 4 * i,
    ch: { internet: { u: 4 + i, l: 20 }, phone: { u: 2 + i, l: 12 }, showroom: { u: 4 + i, l: 15 } } },
}));
const capture = async (page, name) => {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true, animations: "disabled" });
  await page.screenshot({ path: `${OUT}/${name}-review.png`, fullPage: false, animations: "disabled" });
};
const closeRecap = async (page) => {
  const close = page.getByRole("button", { name: "Close the round-up", exact: true });
  if (await close.isVisible()) await close.click();
};
const waitForReads = async (reads, count) => {
  const deadline = Date.now() + 15000;
  while (reads.length < count && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
  assert.ok(reads.length >= count, "the actual component must retry its failed digest request");
};
const monthly = (page, phone) => page.locator(phone ? ".bp-num .dotnum" : ".s2-big .dotnum").first().getAttribute("aria-label");
const readySurface = async (page, selector) => {
  await page.locator(`main[data-fixture-ready="true"] ${selector}`).first().waitFor({state: 'visible'});
};
const activitySnapshot = async (page, phone = false) => {
  await readySurface(page, phone ? '.co-page' : '.checkout.da-page .s2-head .s2-idtx');
  const snapshot = await page.locator('main').evaluate(collectActivitySnapshot, phone);
  if (phone) snapshot.roster = await page.locator('.co-page').evaluate(surface =>
    ['.co-gon', '.co-gany'].map(selector => [...surface.querySelectorAll(selector + ' .co-row')].map(row => {
      const name = row.querySelector('.co-ar-name, .co-nm').firstChild.textContent.trim();
      const compact = row.classList.contains('co-ar-person');
      const scores = compact ? [...row.querySelectorAll('.co-ar-score > [aria-hidden=true]')] :
        [...row.querySelectorAll('.co-figs .co-f > b')].slice(0, 2);
      const flag = row.querySelector('.co-ar-rocked, .co-frq');
      return {
        name, tasks: row.querySelector('.tdial-n').textContent.trim(),
        scores: scores.map(score => score.textContent.trim().replace(/^–.*$/, '–')),
        qualified: flag.getAttribute('aria-pressed') ?? String(flag.classList.contains('co-yes')),
      };
    }))
  );
  return snapshot;
};
function verifyPreservedPhoneActivity(before, after) {
  const details = ['.co-big', '.co-std', '.co-wk', '.co-loseline'];
  for (const section of details) assert.ok(before.sections[section] && after.sections[section], section + ' remains visible when expanded');
  const team = snapshot => "\n" + details.map(section => snapshot.sections[section]).join("\n") + "\n";
  const [oldTeam, currentTeam] = normalizePhoneActivityPair(team(before), team(after));
  assert.equal(currentTeam, oldTeam, 'team details preserve the same metrics and labels');
  assert.deepEqual(after.roster, before.roster, 'on and in-anyway shelves retain the exact names, task values, calls, videos and RockEd states');
  for (const section of ['.co-goff', '.co-legend'])
    assert.equal(after.sections[section], before.sections[section], section + ' retains names, metrics, controls and associations');
  for (const section of ['.co-day', '.co-upd'])
    assert.equal(after.sections[section].toUpperCase(), before.sections[section].toUpperCase(), section + ' retains selected date and freshness');
  assert.deepEqual(before.tools, ['Daily report', 'Schedule', 'Upload']);
  assert.deepEqual(after.tools, ['Schedule', 'Upload'], 'only the duplicate report tile is removed');
}

async function verifyCompactRows(page) {
  const row = page.locator('.co-ar-person').filter({ hasText: 'Coby Alderidge' });
  const details = row.locator('details');
  const summary = details.locator('summary');
  const rock = row.getByRole('button', { name: 'RockEd qualified for Coby Alderidge' });
  assert.equal(await row.count(), 1);
  assert.equal(await details.evaluate(node => node.open), false, 'associates start collapsed');
  assert.equal(await summary.locator('button, [tabindex]').count(), 0, 'no nested interactive controls');
  assert.equal(await rock.count(), 1, 'RockEd remains a separate direct action');
  await summary.focus();
  await page.keyboard.press('Enter');
  await details.locator('.co-ar-body').waitFor({ state: 'visible' });
  await details.getByRole('button', { name: 'Mark off', exact: true }).waitFor({ state: 'visible' });
  await details.getByRole('button', { name: 'Full activity', exact: true }).click();
  const full = page.locator('.fr-pop.co-sheet, .fr-pop:has(.co-sheet)').filter({ hasText: 'Coby Alderidge' });
  await full.getByRole('button', { name: 'Coach', exact: true }).waitFor({ state: 'visible' });
  await page.keyboard.press('Escape');
  await full.waitFor({ state: 'hidden' });
  await summary.click();
  assert.equal(await details.evaluate(node => node.open), false);
  const blank = page.locator('.co-ar-person').filter({ hasText: 'Alex Reyner' });
  assert.deepEqual(await blank.locator('.co-ar-score .co-daily-sr').allTextContents(),
    ['Calls: not reported.', 'Videos: not reported.']);
  await capture(page, 'compact-associate-rows-390');
  for (const scale of [100, 200]) {
    await page.setViewportSize({ width: 320, height: 780 });
    await page.evaluate(percent => { document.documentElement.style.fontSize = percent + '%'; }, scale);
    const fit = await summary.evaluate(node => {
      const key = element => element.getBoundingClientRect();
      const bounds = key(node);
      const childFit = [...node.children].every(child => key(child).right <= bounds.right + 1 && child.scrollWidth <= child.clientWidth + 1);
      return bounds.left >= 0 && bounds.right <= innerWidth && childFit;
    });
    assert.ok(fit, 'compact associate row fits a 320px viewport at ' + scale + '%');
    await capture(page, 'compact-associate-rows-320-' + scale);
  }
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await page.setViewportSize({ width: 390, height: 844 });
}

async function verifySelectedDateReport(page) {
  const report = page.getByRole('button', {name: 'Open the daily report', exact: true});
  assert.equal(await report.count(), 1, 'one report action in the production-style header');
  assert.equal(await page.locator('.co-page').getByRole('button', {name: 'Daily report', exact: true}).count(), 0);
  await page.getByRole('button', {name: /^Report date:/}).click();
  const prior = page.locator('.co-dlist .co-dr .co-dn').filter({hasText: 'Sep 21'});
  await prior.click();
  await report.click();
  const modal = page.getByRole('dialog', {name: 'Daily report', exact: true});
  await modal.waitFor({state:'visible'});
  assert.equal(await modal.locator('time').getAttribute('datetime'), '2026-09-21');
  await modal.getByRole('button', {name:'Copy report',exact:true}).waitFor({state:'visible'});
  await modal.getByRole('button', {name:'Save image',exact:true}).waitFor({state:'visible'});
  await modal.getByRole('button', {name:'Close',exact:true}).click();
  await modal.waitFor({state:'hidden'});
}

const noFalseClaims = async (page) => {
  const text = await page.locator("body").innerText();
  assert.ok(!/New sold yesterday|Used sold yesterday|Best day so far|PRIVATE_DIAGNOSTIC/.test(text), "no unsupported count or private flag is visible");
  assert.equal(await page.locator(".ru2-chart, .bp-lg svg, .bp-up, .bp-down, .s2-hd").count(), 0, "no legacy trend chart or delta remains");
};

async function fixture(browser, url, mode = "legacy", { holdA = false } = {}) {
  assert.equal(new URL(url).hostname, "127.0.0.1", "probe is restricted to the local fictional build");
  const context = await browser.newContext({ viewport: { width: 1280, height: 1000 }, reducedMotion: "reduce", serviceWorkers: "block" });
  let releaseA;
  const held = new Promise((resolve) => { releaseA = resolve; });
  const reads = [], mutations = [], errors = [];
  let failures = 0;
  await context.route("http://127.0.0.1:5433/**", async (route) => {
    const request = route.request(), url = new URL(request.url());
    const key = url.searchParams.get("key") || "";
    if (request.method() !== "GET") {
      const body = request.postData() || "";
      if (body.includes(":digest:")) mutations.push(body);
      // Even the before build cannot mutate a database in this probe.
      return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
    }
    if (key.includes(":digest:")) {
      const store = key.includes("store-b") ? "store-b" : "store-a";
      reads.push(store);
      if (holdA && store === "store-a") await held;
      if (mode === "failure" && failures++ === 0)
        return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ message: "PRIVATE_DIAGNOSTIC" }) });
      const rows = mode === "empty" ? [] : mode === "rejected" ? mockRows("other-store") : mockRows(store);
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(rows) });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.setFixedTime(new Date("2026-09-22T16:00:00Z"));
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.locator(".s2-big .dotnum").first().waitFor({ state: "visible", timeout: 30000 });
  await page.getByRole("dialog", { name: "Your round-up", exact: true }).waitFor({ state: "visible" });
  if (url === AFTER) {
    assert.equal(await page.locator('html.manager-signal').count(), 1, 'real AppShell owns the Signal material');
    assert.equal(await page.locator('.sg-schedule').count(), 1);
    assert.equal(await page.locator('.sg-schedule').evaluate(node => getComputedStyle(node).position), 'relative', 'the real Signal stylesheet is active');
  }
  return { context, page, reads, mutations, errors, releaseA };
}

export async function verifyDailySalesIntegrity(browser) {
  await mkdir(OUT, { recursive: true });
  let active;
  const result = { screens: [], preservation: {}, reads: {}, mutations: 0 };
  try {
    const before = active = await fixture(browser, BEFORE);
    await before.page.getByText("New sold yesterday", { exact: true }).waitFor({ state: "visible" });
    result.beforeDigestMutations = before.mutations.length;
    assert.ok(result.beforeDigestMutations > 0, "the unmodified before build must exercise the obsolete writer");
    await capture(before.page, "before-recap");
    await closeRecap(before.page);
    result.preservation.beforeMonth = await monthly(before.page, false);
    await before.page.locator(".s2-mcal").hover();
    await capture(before.page, "before-calendar-desktop");
    await before.page.locator(".s2-splitwrap").hover();
    await before.page.locator(".s2-salewin:visible").first().waitFor({ state: "visible" });
    assert.ok((await before.page.locator(".s2-salewin:visible .s2-sw-grid b").allTextContents()).some((n) => /^\d/.test(n)), "before must reproduce the desktop sold-by-day count");
    await capture(before.page, "before-stock-days-desktop");
    await before.page.setViewportSize({ width: 390, height: 844 });
    await before.page.locator(".bp-l2").click();
    await before.page.locator(".bp-swg").waitFor({ state: "visible" });
    assert.ok((await before.page.locator(".bp-swg b").allTextContents()).some((n) => /^\d/.test(n)), "before fixture must reproduce a daily claim");
    await capture(before.page, "before-calendar-phone");
    await before.page.getByRole("button", { name: "Close", exact: true }).click();
    await before.page.locator("#activity").click();
    result.preservation.beforePhoneSnapshot = await activitySnapshot(before.page, true);
    result.preservation.beforePhoneActivity = result.preservation.beforePhoneSnapshot.text;
    result.preservation.beforeDailyNumbers = result.preservation.beforePhoneSnapshot.numbers;
    await before.page.setViewportSize({ width: 1280, height: 1000 });
    result.preservation.beforeActivity = await activitySnapshot(before.page);
    assert.ok(result.preservation.beforeDailyNumbers.length >= 2 && result.preservation.beforeDailyNumbers.some((n) => Number(n) > 0), "Daily Activity fixture must contain real nonzero calls and videos");
    await before.context.close();

    const after = active = await fixture(browser, AFTER);
    await after.page.locator('[data-daily-unavailable="recap"]').waitFor({ state: "visible" });
    await noFalseClaims(after.page);
    await capture(after.page, "after-recap");
    await closeRecap(after.page);
    result.preservation.afterMonth = await monthly(after.page, false);
    assert.equal(result.preservation.afterMonth, "61");
    assert.equal(result.preservation.afterMonth, result.preservation.beforeMonth);

    for (const width of [390, 700, 701, 1280]) {
      await after.page.setViewportSize({ width, height: width <= 700 ? 844 : 1000 });
      await readySurface(after.page, width <= 700 ? '.bp-l2' : '.sg-schedule');
      await closeRecap(after.page);
      if (width <= 700) {
        await after.page.locator(".bp-l2").click();
        await after.page.locator('[data-daily-unavailable="phone-calendar"]').waitFor({ state: "visible" });
        assert.ok((await after.page.locator(".bp-swg b").allTextContents()).every((n) => n === "·"), "unknown days cannot display zeroes or inferred counts");
        await after.page.getByText("Pace: 21 of 30 selling days elapsed", { exact: true }).waitFor({ state: "visible" });
        await capture(after.page, `after-calendar-${width}`);
        await after.page.keyboard.press("Escape");
        await after.page.locator(".fr-pop").waitFor({ state: "hidden" });
        await after.page.locator(".bp-r1").click();
        await after.page.locator('[data-daily-unavailable="phone-best-day"]').waitFor({ state: "visible" });
        await noFalseClaims(after.page);
        await after.page.getByRole("button", { name: "Close", exact: true }).click();
        await after.page.locator(".bp-t5").first().click();
        await after.page.getByText(/Daily history unavailable/).waitFor({ state: "visible" });
        await noFalseClaims(after.page);
        await after.page.getByRole("button", { name: "Close", exact: true }).click();
        const hasMobileHero = await after.page.locator('.bp-hero.bp-phone-performance').count() === 1;
        assert.equal(await monthly(after.page, true), hasMobileHero ? "61 units delivered" : "61");
      } else {
        // Signal joins calendar and roster behind the actual schedule control,
        // including compact desktop. Keep the unavailable-day assertion.
        {
          const schedule = after.page.getByRole('button', { name: "Today's schedule and month details", exact: true });
          await schedule.click();
          assert.equal(await schedule.getAttribute('aria-expanded'), 'true');
          await after.page.locator('[data-daily-unavailable="desktop-day-detail"]').waitFor({ state: "visible" });
          await after.page.locator(".sg-schedule .s2-mc-grid i:not(.e)").first().click();
          await after.page.locator(".sg-schedule-month .s2-detail").filter({ hasText: UNAVAILABLE }).waitFor({ state: "visible" });
          assert.equal((await after.page.locator(".sg-schedule-month").innerText()).split(UNAVAILABLE).length - 1, 1, "one quiet unavailable line in the calendar");
          await capture(after.page, `after-calendar-${width}`);
          await schedule.press('Escape');
          await after.page.locator('.sg-schedule-details').waitFor({ state: 'hidden' });
        }
        await after.page.locator(".s2-splitwrap").hover();
        await after.page.locator(".s2-salewin:visible").first().waitFor({ state: "visible" });
        assert.ok((await after.page.locator(".s2-salewin:visible .s2-sw-grid b").allTextContents()).every((n) => n === "·"));
        await capture(after.page, `after-stock-days-${width}`);
        await noFalseClaims(after.page);
        await after.page.locator(".s2-ru").click();
        await after.page.locator('[data-daily-unavailable="recap"]').waitFor({ state: "visible" });
        await noFalseClaims(after.page);
        await after.page.keyboard.press("Escape");
      }
      result.screens.push(width);
    }
    for (const role of ["manager", "admin"]) {
      await after.page.getByLabel("Fictional viewer role").selectOption(role);
      await readySurface(after.page, '.s2-ru');
      await after.page.locator(".s2-ru").click();
      await after.page.locator('[data-daily-unavailable="recap"]').waitFor({ state: "visible" });
      await noFalseClaims(after.page);
      await closeRecap(after.page);
    }
    await after.page.setViewportSize({ width: 390, height: 844 });
    await after.page.locator("#activity").click();
    const details = after.page.locator('.co-daily-detail');
    await details.locator('summary').waitFor({state:'visible'});
    assert.equal(await details.evaluate(node => node.open), false, 'Team details starts closed');
    const totals = after.page.locator('.co-daily-totals');
    assert.deepEqual(await totals.locator('dt').allTextContents(), ['Calls', 'Videos', 'Appts set']);
    assert.deepEqual(await totals.locator('dd').allTextContents(), ['153', '25', '15'], 'summary shows observed fixture totals');
    await details.locator('summary').click();
    assert.equal(await details.evaluate(node => node.open), true);
    result.preservation.afterPhoneSnapshot = await activitySnapshot(after.page, true);
    result.preservation.afterPhoneActivity = result.preservation.afterPhoneSnapshot.text;
    verifyPreservedPhoneActivity(result.preservation.beforePhoneSnapshot, result.preservation.afterPhoneSnapshot);
    result.preservation.afterDailyNumbers = result.preservation.afterPhoneSnapshot.numbers;
    await after.page.setViewportSize({ width: 1280, height: 1000 });
    result.preservation.afterActivity = await activitySnapshot(after.page);
    assert.deepEqual(result.preservation.afterDailyNumbers, result.preservation.beforeDailyNumbers, "working daily calls and video counts remain exact");
    const [beforeActivity, afterActivity] = normalizeActivityPair(result.preservation.beforeActivity, result.preservation.afterActivity);
    assert.equal(afterActivity, beforeActivity, "Daily Activity names, figures, associations and controls remain exact outside approved presentation substitutions");
    await after.page.setViewportSize({ width: 390, height: 844 });
    await readySurface(after.page, '.co-daily-summary');
    await verifyCompactRows(after.page);
    await verifySelectedDateReport(after.page);
    assert.deepEqual(after.mutations, [], "opening, resizing and reopening do not write digests");
    assert.deepEqual(after.errors, []);
    await after.context.close();

    for (const mode of ["empty", "rejected", "failure"]) {
      const f = active = await fixture(browser, AFTER, mode);
      await f.page.locator('[data-daily-unavailable="recap"]').waitFor({ state: "visible" });
      // Routed responses are not guaranteed to enter the browser's Resource
      // Timing buffer. Count the real intercepted requests instead.
      if (mode === "failure") await waitForReads(f.reads, 2);
      await noFalseClaims(f.page);
      assert.deepEqual(f.mutations, []); assert.deepEqual(f.errors, []);
      result.reads[mode] = f.reads.length;
      if (mode === "failure") assert.ok(f.reads.length >= 2, "failed reads are retried in the actual component");
      await f.context.close();
    }

    const race = active = await fixture(browser, AFTER, "legacy", { holdA: true });
    await closeRecap(race.page);
    await race.page.locator("#store-b").click();
    await race.page.locator('main[data-fixture-store="store-b"]').waitFor({ state: "visible" });
    assert.equal(await monthly(race.page, false), "83");
    race.releaseA();
    await race.page.locator(".s2-ru").click();
    await race.page.locator('[data-daily-unavailable="recap"]').waitFor({ state: "visible" });
    await noFalseClaims(race.page); await closeRecap(race.page);
    await race.page.locator("#store-a").click();
    assert.equal(await monthly(race.page, false), "61");
    const reads = race.reads.length;
    await race.page.locator("#mismatch").click();
    await race.page.locator(".s2-ru").click();
    await noFalseClaims(race.page); await closeRecap(race.page);
    assert.equal(race.reads.length, reads, "mismatched data cannot initiate another digest read");
    await race.page.locator("#resolve").click();
    assert.equal(await monthly(race.page, false), "83");
    assert.deepEqual(race.mutations, []); assert.deepEqual(race.errors, []);
    result.mutations = after.mutations.length + race.mutations.length;
    await capture(race.page, "after-store-switch");
    await race.context.close();
    await writeFile(`${OUT}/result.json`, JSON.stringify(result, null, 2));
    console.log("Daily integrity: real Manager views, privacy, retry, store switch and preservation passed");
  } catch (error) {
    if (active?.page && !active.page.isClosed()) await active.page.screenshot({ path: `${OUT}/failure.png`, fullPage: true, animations: "disabled" }).catch(() => {});
    const screen = active && await active.page.evaluate(() => ({width: innerWidth, text: document.body.innerText,
      fixture: {...document.querySelector('main')?.dataset},
      surfaces: ['.co-page', '.checkout.da-page', '.bp-l2', '.sg-schedule', '.s2-ru', '[role="dialog"]'].map(selector => ({selector,
        nodes: [...document.querySelectorAll(selector)].map(node => ({text: node.innerText, rect: node.getBoundingClientRect().toJSON(), visible: !!node.getClientRects().length}))})),
    })).catch(() => null);
    await writeFile(`${OUT}/failure.json`, JSON.stringify({message: error.message, result, screen,
      reads: active?.reads, mutations: active?.mutations.length, errors: active?.errors}, null, 2));
    console.error("Daily integrity failure:", error, active && { reads: active.reads, mutations: active.mutations.length, errors: active.errors,
      screen: await active.page.evaluate(() => ({ width: innerWidth, text: document.body.innerText.slice(0, 1400) })).catch(() => null) });
    throw error;
  } finally { if (active) await active.context.close().catch(() => {}); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const module = process.env.FEEL_PLAYWRIGHT ? pathToFileURL(path.join(process.env.FEEL_PLAYWRIGHT, "index.mjs")).href : "playwright";
  const pw = await import(module);
  const browser = await pw[process.env.FEEL_BROWSER || "chromium"].launch({ headless: true });
  try { await verifyDailySalesIntegrity(browser); } finally { await browser.close(); }
}
