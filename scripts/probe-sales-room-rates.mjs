import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const { chromium, webkit } = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const url = process.env.FEEL_URL || "http://127.0.0.1:5595/";
assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/?$/);
const mock = process.env.FEEL_MOCK || "http://127.0.0.1:5433";
assert.match(mock, /^http:\/\/127\.0\.0\.1:\d+$/);
const guestMotion = process.env.FEEL_GUEST_MOTION === "1";
const [{ person_id: id }] = await fetch(mock + "/rest/v1/floor_people").then(result => result.json());
assert.ok(id);
const evidence = process.env.PROBE_EVIDENCE_DIR;
if (evidence) await mkdir(evidence, { recursive: true });
const browser = await engine.launch(engine === webkit ? {} : {
  executablePath: process.env.FEEL_CHROME || undefined,
  args: ["--no-sandbox", "--no-proxy-server"],
});

async function login(page) {
  page.setDefaultTimeout(14000);
  await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
  await page.addInitScript(openOnFloor => {
    localStorage.setItem("lpc:last-view", "sage-demo");
    localStorage.setItem("lpcf:pref:mile", "0");
    if (openOnFloor) localStorage.setItem("lpcf:pref:open:sage-demo", "floor");
    localStorage.setItem("lpcf:pref:buzz", "1");
    window.claimFeedback = [];
    Object.defineProperty(navigator, "vibrate", { configurable: true, value: pattern => {
      window.claimFeedback.push(pattern);
      return true;
    } });
  }, guestMotion);
  await page.goto(url);
  await page.locator("input[type=email],input[autocomplete=username]").fill("demo@sageonline.app");
  await page.locator("input[type=password]").fill("x");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  for (const name of ["Close the round-up", "Back to work"]) {
    await page.addLocatorHandler(page.getByRole("button", { name, exact: true }), button => button.click());
  }
}

try {
  for (const width of (guestMotion ? [393] : [320, 390])) {
    const options = { viewport: { width, height: 844 }, isMobile: true, hasTouch: true,
      serviceWorkers: "block", reducedMotion: guestMotion ? "no-preference" : "reduce", timezoneId: "America/New_York" };
    for (const outcome of ["saved", "refused", "contested", "scope-saved", "scope-cas-lost"]) {
      const context = await browser.newContext(options);
      let row, writes = 0, staleReads = 0, signedOut = false, releaseResponse;
      const responseGate = new Promise(resolve => { releaseResponse = resolve; });
      await context.route("**/rest/v1/floor_public?**", async route => {
        if (route.request().method() === "PATCH") {
          writes++;
          if (outcome === "refused") return route.fulfill({ status: 503, json: { message: "Fictional refusal" } });
          if (outcome === "contested") {
            const other = { id: "other", label: "Other associate", status: "waiting" };
            row = { ...row, updated_at: "2026-12-18T16:01:00Z", data: { ...row.data, line: [other, ...row.data.line] } };
            return route.fulfill({ json: [] });
          }
          await responseGate;
          if (outcome === "scope-cas-lost" && writes === 1) {
            row = { ...row, updated_at: "2026-12-18T16:01:00Z" };
            return route.fulfill({ json: [] });
          }
          row = { ...row, ...route.request().postDataJSON() };
          return route.fulfill({ json: [{ id: row.id }] });
        }
        assert.equal(route.request().method(), "GET");
        if (signedOut) staleReads++;
        if (!row) {
          const response = await route.fetch();
          const body = await response.json();
          const seed = Array.isArray(body) ? body[0] : body;
          if (!seed?.data) return route.fulfill({ response, json: body });
          row = { ...seed, data: { ...seed.data, line: [{
            id, label: "Dev Okonjo", name: "Dev Okonjo", status: "waiting",
            joinedAt: "2026-12-18T14:01:00Z", statusAt: "2026-12-18T14:01:00Z",
          }], assists: [] } };
        }
        const singular = route.request().headers().accept?.includes("vnd.pgrst.object");
        return route.fulfill({ json: singular ? row : [row] });
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await login(page);
      const floorTab = page.getByRole("tab", { name: "Live Floor" });
      if (await floorTab.getAttribute("aria-selected") !== "true") await floorTab.click();
      await floorTab.and(page.locator('[aria-selected="true"]')).waitFor();
      const take = page.getByRole("button", { name: "Grab the next up", exact: true });
      assert.equal(await page.locator(".sf-uptake:visible").count(), 0);
      const dialog = page.getByRole("dialog", { name: "Grab the next up?" });
      const cue = page.getByRole("status").filter({hasText:"Guest accepted."});
      if (guestMotion) await page.evaluate(() => {
        const animate = Element.prototype.animate;
        window.guestMotionTrace = [];
        Element.prototype.animate = function (frames, options) {
          const animation = animate.call(this, frames, options);
          if (this.matches(".service-traveler,.service-trace path,.service-status,[data-guest-heading]")) {
            window.guestMotionTrace.push({ selector:this.getAttribute("class") || this.tagName, options, frames, animation });
          }
          return animation;
        };
      });
      if (guestMotion) await take.click();
      else await take.press("Enter");
      await dialog.waitFor();
      const box = await dialog.boundingBox();
      assert(box.x >= 0 && box.x + box.width <= width && Math.abs(box.y + box.height / 2 - 422) < 3);
      if (evidence && outcome === "saved") await page.screenshot({ path: `${evidence}/guest-${engine.name()}-${width}.png` });
      await dialog.getByRole("button", { name: "Go back" }).press("Escape");
      await dialog.waitFor({ state: "hidden" });
      assert.equal(writes, 0);
      assert.equal(await cue.count(), 0);
      await take.press("Enter");
      const write = page.waitForRequest(request => request.method() === "PATCH" && request.url().includes("/floor_public?"));
      const confirm = dialog.getByRole("button", { name: "Grab the next up", exact: true });
      if (outcome === "saved") {
        await confirm.evaluate(button => { button.click(); button.click(); });
      } else {
        await confirm.press("Enter");
      }
      await write;
      if (outcome.startsWith("scope-")) {
        // Sign out inside the same document while the versioned write is held.
        await page.evaluate(async () => {
          const { supabase } = await import("/src/LeadPerformanceCalculator.jsx");
          await supabase.auth.signOut({ scope: "local" });
        });
        await page.getByRole("button", { name: "Sign in", exact: true }).waitFor();
        signedOut = true;
        await page.evaluate(() => { window.claimFeedback = []; });
        const settled = page.waitForResponse(response =>
          response.request().method() === "PATCH" && response.url().includes("/floor_public?"));
        releaseResponse();
        await settled;
        await page.waitForTimeout(500);
        assert.equal(await cue.count(), 0);
        assert.equal(await page.getByText(/Couldn’t confirm the guest|The line changed/).count(), 0);
        assert.deepEqual(await page.evaluate(() => window.claimFeedback), []);
        assert.equal(staleReads, 0, "a retired scope cannot retry its CAS or refetch");
        assert.equal(row.data.line[0].status, outcome === "scope-saved" ? "customer" : "waiting");
      } else if (outcome === "saved") {
        if (guestMotion) assert.deepEqual(await page.evaluate(() => window.guestMotionTrace), []);
        assert.equal(await cue.count(), 0);
        releaseResponse();
        await cue.waitFor({ state: "attached" });
        assert.equal(row.data.line[0].status, "customer");
        assert.equal(await cue.getAttribute("role"), "status");
        if (guestMotion) {
          await page.waitForFunction(() => window.guestMotionTrace.some(animation => animation.options.duration === 230));
          const trace = await page.evaluate(() => window.guestMotionTrace
            .filter(({ animation }) => animation.playState !== "idle")
            .map(({ animation, ...entry }) => entry));
          assert.deepEqual(trace.map(animation => animation.options.duration), [535, 555, 230]);
          assert.deepEqual(trace[0].frames.map(frame => frame.offset), [0, .24, .65, 1]);
          assert.equal(trace[2].selector, "service-status guest-visual");
          assert.deepEqual(trace[2].frames.map(frame => frame.transform), ["scale(.982)", "scale(1.022)", "scale(1)"]);
          const status = page.locator(".service-status.guest-visual[data-arrived=true]");
          assert.equal(await status.locator(".guest-meeting .service-person").count(), 1);
          assert.equal(await status.locator(".guest-meeting .guest-avatar").count(), 1);
          assert.equal(await status.locator("[data-guest-heading]:focus").count(), 1);
          assert.equal(await status.locator("[data-guest-heading][data-arrived]").count(), 0);
          assert.equal(await status.locator(".guest-handshake").evaluate(node => getComputedStyle(node).animationName), "guest-hello-mark");
          await page.emulateMedia({ reducedMotion: "reduce" });
          await status.waitFor({ state: "detached" });
          assert.equal(await cue.count(), 1);
          assert.equal(await page.locator(".service-flight:visible").count(), 0);
          console.log(engine.name(), width, "confirmed guest motion", JSON.stringify(trace));
        } else assert.equal(await page.locator(".service-flight:visible").count(), 0);
        await page.getByRole("button", { name: "Guest left", exact: true }).waitFor();
      } else {
        await page.getByRole("alert").filter({ hasText: outcome === "contested" ? /line changed/ : /confirm the guest/ }).waitFor();
        assert.equal(await cue.count(), 0);
        assert(row.data.line.every(person => person.status === "waiting"));
      }
      assert.equal(writes, 1);
      assert.deepEqual(errors, []);
      await context.unrouteAll({ behavior: "wait" });
      await context.close();
      console.log(engine.name(), width, "guest", outcome, "passed");
    }

    const graphs = [];
    for (const [scenario, goal] of [["crossing", 5], ["unknown", null], ["zero", 0], ["exact", 5]]) {
      const context = await browser.newContext(options);
      await context.route("**/rest/v1/floor_public?**", async route => {
        const response = await route.fetch(), body = await response.json().catch(() => null);
        const withoutGuest = row => row?.data?.line ? { ...row, data: {
          ...row.data, line: row.data.line.filter(person => person.id !== id),
        } } : row;
        return body ? route.fulfill({ response, json: Array.isArray(body) ? body.map(withoutGuest) : withoutGuest(body) }) : route.fulfill({ response });
      });
      await context.route("**/rest/v1/app_data?**", async route => {
        const response = await route.fetch(), body = await response.json().catch(() => null);
        const patch = row => {
          if (row?.value?.thresholds && row.value.storeId === "sage-demo") {
            return { ...row, value: { ...row.value, thresholds: { ...row.value.thresholds, internet: goal === null ? {} : { green: goal } } } };
          }
          const person = row?.value?.["dev okonjo"];
          if ((scenario === "zero" || scenario === "exact") && row?.key?.includes(":act:") && person?.mtd) {
            return { ...row, value: { ...row.value, "dev okonjo": { ...person, mtd: {
              ...person.mtd, iu: scenario === "zero" ? 0 : 1, il: 20,
            } } } };
          }
          return row;
        };
        return body ? route.fulfill({ response, json: Array.isArray(body) ? body.map(patch) : patch(body) }) : route.fulfill({ response });
      });
      const page = await context.newPage();
      await login(page);
      const home = page.getByRole("tab", { name: "Home", exact: true });
      await home.waitFor();
      if (await home.getAttribute("aria-selected") !== "true") await home.click();
      await page.getByRole("button", { name: "Closing detail" }).click();
      const closing = page.getByRole("dialog", { name: "Closing rates" });
      await closing.getByRole("button", { name: /Internet/ }).press("Enter");
      const chart = closing.locator(".mc-cline");
      await chart.waitFor();
      if (goal === null) {
        assert.equal(await chart.locator("linearGradient").count(), 0);
        assert.equal(await chart.getByText("No goal configured.", { exact: true }).count(), 1);
        assert.equal(await chart.locator(".mc-cline-p").evaluate(el => getComputedStyle(el).stroke), "rgb(100, 116, 105)");
      } else {
        const colors = await chart.locator("stop").evaluateAll(stops => stops.map(stop => stop.getAttribute("stop-color")));
        assert.deepEqual(colors, ["#205B43", "#205B43", "#A43D35", "#A43D35"]);
        assert.equal(await chart.locator("stop").nth(1).getAttribute("offset"), await chart.locator("stop").nth(2).getAttribute("offset"));
        assert.equal(await chart.getByText(new RegExp(`the ${goal}% goal`)).count(), 1);
        const geometry = await chart.evaluate(el => {
          const goalY = Number(el.querySelector(".mc-cline-thr").getAttribute("y1"));
          const points = [...el.querySelector(".mc-cline-p").getAttribute("d").matchAll(/[ML] [\d.]+ ([\d.]+)/g)]
            .map(point => Number(point[1]));
          const greenBoundary = Number(el.querySelectorAll("stop")[1].getAttribute("offset")) * el.querySelector("svg").viewBox.baseVal.height;
          return { goalY, greenBoundary, points };
        });
        if (scenario === "crossing") {
          assert(geometry.points.some(y => y < geometry.goalY) && geometry.points.some(y => y > geometry.goalY));
        } else {
          assert.equal(await chart.getByText(`At the ${goal}% goal.`, { exact: true }).count(), 1);
          assert.equal(await chart.locator(".mc-cline-foot").getByText(`${goal}%`, { exact: true }).count(), 1);
          assert(geometry.points.every(y => Math.abs(y - geometry.goalY) < 0.05));
          assert(geometry.greenBoundary > geometry.goalY);
        }
      }
      const path = await chart.locator(".mc-cline-p").getAttribute("d");
      assert.match(path, /^M .*L /);
      if (scenario === "crossing" || scenario === "unknown") graphs.push(path);
      if (evidence) await page.screenshot({ path: `${evidence}/trend-${engine.name()}-${width}-${scenario}.png` });
      await context.unrouteAll({ behavior: "wait" });
      await context.close();
      console.log(engine.name(), width, "trend", scenario, "goal", goal, "passed");
    }
    assert.equal(graphs[0], graphs[1], "goal inputs must not change fictional series geometry when both fit the existing scale");
  }
} finally {
  await browser.close();
}
