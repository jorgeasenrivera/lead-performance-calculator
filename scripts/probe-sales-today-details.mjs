import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const { chromium, webkit } = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch(engine === webkit ? {} : {
  executablePath: process.env.FEEL_CHROME || undefined, args: ["--no-sandbox"],
});
const origin = process.env.FEEL_URL || "http://127.0.0.1:5590";
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+\/?$/);
const dir = process.env.PROBE_EVIDENCE_DIR;
if (dir) await mkdir(dir, { recursive: true });
const day = "2026-12-18";
const missing = "Not reported";
const fixtures = [
  { width: 320, height: 844, largest: true, motion: "os", row: {},
    goals: [undefined, 0], expected: [[missing, "No goal configured", missing], [missing, "No goal configured"], [missing, missing]] },
  { width: 390, height: 844, largest: false, motion: "normal",
    row: { calls: 0, video: 0, contacted: 0, tasks: 0, tasksPosted: 0 }, goals: [16, 5],
    expected: [["0", "16", "0"], ["0", "5"], ["0", "0"]] },
  { width: 393, height: 852, largest: true, motion: "app",
    row: { calls: 16, video: 6, contacted: 9, tasks: 8, tasksPosted: 10 }, goals: [16, 5],
    expected: [["16", "16", "9"], ["6", "5"], ["8", "10"]] },
];
try {
  for (const { width, height, largest, motion, row, goals, expected } of fixtures) {
    const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true,
      reducedMotion: "reduce", serviceWorkers: "block", timezoneId: "America/New_York" });
    try {
      let withdrawn = false;
      let replacement = null;
      let holdActivity = null;
      const activityKey = `lpc:board:sage-demo:act:${day}`;
      await context.route("**/rest/v1/app_data?**", async route => {
        if (route.request().method() !== "GET") return route.continue();
        const request = new URL(route.request().url());
        const isActivity = request.searchParams.get("key") === `eq.${activityKey}`;
        if (isActivity && withdrawn) return route.fulfill({ json: [] });
        const response = await route.fetch({ timeout: 8000 });
        const rows = await response.json().catch(() => null);
        if (!response.ok() || !Array.isArray(rows)) return route.fulfill({ response });
        if (isActivity && request.searchParams.get("select")?.includes("value") && holdActivity) await holdActivity;
        const json = rows.map(entry => {
          if (entry.key === "lpc:config:v2" && entry.value) return {
            ...entry, value: { ...entry.value, stores: entry.value.stores.map(store => store.id === "sage-demo"
              ? { ...store, activityStandards: { ...store.activityStandards, minCalls: goals[0], minVideos: goals[1] } }
              : store) },
          };
          if (entry.key === "lpc:board:sage-demo:v1" && entry.value) {
            const value = entry.value;
            const month = value.months?.[value.ym];
            const report = month?.stats?.["dev okonjo"];
            if (report && width !== 393) return { ...entry, value: {
              ...value,
              thresholds: width === 320 ? { ...value.thresholds, internet: {} } : value.thresholds,
              months: { ...value.months, [value.ym]: { ...month,
                stats: { ...month.stats, "dev okonjo": { ...report, internetPct: 0, internetUnits: width === 320 ? null : 0 } },
              } },
            } };
          }
          if (entry.key === `lpc:board:sage-demo:act:${day}` && entry.value) return {
            ...entry, value: { ...entry.value, "dev okonjo": { ...(replacement ?? row), uploadedAt: day + "T15:30:00Z" } },
          };
          return entry;
        });
        return route.fulfill({ response, json });
      });
      const page = await context.newPage();
      const started = performance.now();
      const reads = [];
      const observeRead = (request, status) => {
        const url = new URL(request.url());
        const key = url.searchParams.get("key") || "";
        const kind = url.pathname === "/auth/v1/token" ? "sign-in" :
          url.pathname === "/rest/v1/profiles" ? "profile" :
          url.pathname === "/rest/v1/floor_people" ? "floor-person" :
          url.pathname === "/rest/v1/app_data" ?
            key.includes(":act:") ? "activity" : key.includes(":board:") ? "board" :
            key.includes(":config:") ? "config" : "app-data" : null;
        if (!kind) return;
        reads.push({ kind, method: request.method(), status, atMs: Math.round(performance.now() - started) });
        if (reads.length > 40) reads.shift();
      };
      page.on("response", response => observeRead(response.request(), response.status()));
      page.on("requestfailed", request => observeRead(request, "failed"));
      await page.addInitScript(() => {
        const events = [];
        const identify = node => node instanceof Element
          ? { tag: node.tagName, role: node.getAttribute("role"), class: node.classList.value,
            label: node.getAttribute("aria-label"), inert: Boolean(node.closest("[inert]")) }
          : null;
        for (const type of ["focusin", "keydown", "click"]) {
          document.addEventListener(type, event => {
            if (type === "keydown" && event.key !== "Enter") return;
            events.push({ type, atMs: Math.round(performance.now()), target: identify(event.target),
              focused: identify(document.activeElement) });
            if (events.length > 28) events.shift();
          }, true);
        }
        window.salesTodayFailureSnapshot = () => {
          const describe = node => {
            const bounds = node.getBoundingClientRect();
            const style = getComputedStyle(node);
            return { ...identify(node), text: node.textContent.trim().slice(0, 100),
              bounds: [bounds.x, bounds.y, bounds.width, bounds.height],
              visibility: style.visibility, display: style.display };
          };
          return {
            path: location.pathname,
            arrival: document.documentElement.classList.contains("sage-flight-owned"),
            rootInert: Boolean(document.querySelector("#root[inert]")),
            signInVisible: Boolean(document.querySelector(".signin-over input")?.getClientRects().length),
            activeTab: document.querySelector('[role="tab"][aria-selected="true"]')?.getAttribute("aria-label"),
            focused: identify(document.activeElement),
            controls: Array.from(document.querySelectorAll(".sh-today button"), describe),
            dialogs: Array.from(document.querySelectorAll('dialog,[role="dialog"]'), node => ({
              ...describe(node), open: node.matches(":modal") || node.hasAttribute("open"),
              titledBy: (node.getAttribute("aria-labelledby") || "").split(/\s+/)
                .map(id => document.getElementById(id)?.textContent.trim()).filter(Boolean).join(" "),
            })),
            events,
          };
        };
      });
      const fixedTime = new Date(day + "T16:00:00Z");
      if (width === 393) await page.clock.install({ time: fixedTime });
      else await page.clock.setFixedTime(fixedTime);
      await page.addInitScript(({ largest, motion }) => {
        localStorage.setItem("lpc:last-view", "sage-demo");
        localStorage.setItem("lpcf:pref:open:sage-demo", "home");
        localStorage.setItem("lpcf:pref:mile", "0");
        localStorage.setItem("lpcf:pref:text", largest ? "1.3" : "1");
        if (motion === "app") localStorage.setItem("lpcf:pref:reduce-motion:00000000-0000-4000-8000-000000000001", "1");
      }, { largest, motion });
      await page.goto(origin);
      await page.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
      await page.locator('input[type=password]').fill("fictional");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      const home = page.getByRole("tab", { name: "Home", exact: true });
      await home.waitFor();
      if (await home.getAttribute("aria-selected") !== "true") await home.tap();
      if (motion !== "os") await page.emulateMedia({ reducedMotion: "no-preference" });
      for (const name of ["Close the round-up", "Back to work"]) {
        await page.addLocatorHandler(page.getByRole("button", { name, exact: true }), button => button.click());
      }
      await page.waitForFunction(expected =>
        Boolean(document.querySelector(".ar-stack[data-sales-motion-root]")) === expected, motion !== "normal");
      const visible = values => values.map(value => value === missing ? "—" : value);
      const expectedHome = [
        [visible(expected[0])[0], ...(goals[0] > 0 ? [goals[0]] : [])].join(" / "),
        [visible(expected[1])[0], ...(goals[1] > 0 ? [goals[1]] : [])].join(" / "),
        [visible(expected[2])[0], ...(row.tasksPosted > 0 ? [row.tasksPosted] : [])].join(" / "),
      ];
      await page.waitForFunction(counts => Array.from(document.querySelectorAll(".sh-today .sh-today-count"))
        .map(el => el.textContent).join("|") === counts.join("|"), expectedHome);
      for (const [index, name] of ["Calls", "Videos", "Tasks"].entries()) {
        const opener = page.getByRole("button", { name: new RegExp(`^${name}\\b`) });
        const dialog = page.getByRole("dialog", { name, exact: true });
        assert.equal(await opener.getAttribute("aria-haspopup"), "dialog");
        // Sample one real tap from scrolled Home, starting at the modal's open mutation.
        const trace = motion === "normal" && name === "Videos" && await opener.evaluateHandle(async button => {
          button.scrollIntoView({ block: "center", behavior: "instant" });
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          const home = button.closest(".sf-scroll");
          const state = { scroll: home.scrollTop, frames: [], opening: 0 };
          const observer = new MutationObserver(() => {
            const modal = home.querySelector(".sales-activity-dialog[open]");
            if (!modal) return;
            observer.disconnect();
            const card = modal.querySelector(".sales-activity-surface");
            function sample() {
              if (!modal.open || !modal.isConnected) return;
              const { top, bottom } = card.getBoundingClientRect();
              const style = getComputedStyle(modal);
              state.frames.push({ top, gap: bottom - innerHeight, fixed: style.position === "fixed" &&
                style.animationName === "none" && modal.scrollTop === 0 && home.scrollTop === state.scroll,
                opaque: style.opacity === "1" && getComputedStyle(card).opacity === "1" });
              if (!state.opening && card.style.transform === "translateY(0px)") state.opening = state.frames.length;
              requestAnimationFrame(sample);
            }
            sample();
          });
          observer.observe(home, { childList: true, subtree: true, attributes: true, attributeFilter: ["open"] });
          return state;
        });
        const activationStarted = performance.now();
        try {
          if (index === 0) {
            // Home can render under the sign-in landing before it accepts focus.
            await page.locator("#root:not([inert]) .sf-pane-home.on:not([inert]) .sh-today").waitFor();
            await opener.focus();
            assert.ok(await opener.evaluate(node => node.ownerDocument.activeElement === node),
              "Calls must hold keyboard focus before Enter");
            await page.keyboard.press("Enter");
          } else await opener.tap();
          await dialog.waitFor();
        } catch (error) {
          const details = await page.evaluate(() => window.salesTodayFailureSnapshot()).catch(() => null);
          const accessibility = await page.getByRole("dialog").ariaSnapshot({ timeout: 1000 }).catch(() => null);
          console.error("Today dialog diagnostics", JSON.stringify({
            name, engine: engine.name(), width, motion, activation: index === 0 ? "Enter" : "tap",
            elapsedMs: Math.round(performance.now() - activationStarted), reads, details, accessibility,
          }));
          if (dir) {
            await page.screenshot({ path: `${dir}/today-failure-${engine.name()}-${width}-${name.toLowerCase()}.png`,
              mask: [page.locator("input")], timeout: 2000 }).catch(() => {});
          }
          throw error;
        }
        const close = dialog.getByRole("button", { name: `Close ${name}` });
        await page.waitForFunction(label => document.activeElement?.getAttribute("aria-label") === label, `Close ${name}`);
        assert.deepEqual(await dialog.locator("dd").allTextContents(), expected[index]);
        assert.deepEqual(await dialog.locator("dt").allTextContents(), [
          ["Calls", "Goal", "Calls contacted"], ["Videos", "Goal"], ["Completed", "Posted"],
        ][index]);
        const surface = dialog.locator(".sales-activity-surface");
        const layout = await surface.evaluate(el => ({
          title: parseFloat(getComputedStyle(el.querySelector("h2")).fontSize),
          baseFont: parseFloat(getComputedStyle(el).fontSize),
          titleHeight: el.querySelector("h2").getBoundingClientRect().height,
          paper: getComputedStyle(el).backgroundColor,
          fits: el.scrollWidth <= el.clientWidth + 1,
          animations: el.getAnimations().length,
        }));
        assert.equal(layout.paper, "rgb(249, 245, 233)");
        assert.ok(Math.abs(layout.title - 1.5 * layout.baseFont) < 0.01, JSON.stringify(layout));
        assert.ok(layout.fits && Math.abs(layout.titleHeight - 21 * 1.15 * (largest ? 1.3 : 1)) < 1,
          JSON.stringify(layout));
        if (motion !== "normal") assert.equal(layout.animations, 0);
        if (motion === "normal") {
          // Capture the actual opening animation rather than depending on screenshot timing.
          await surface.evaluate(el => Promise.allSettled(el.getAnimations().map(a => a.finished)));
        }
        if (trace) await page.waitForFunction(state => state.opening > 0, trace);
        const state = dialog.locator(".sales-activity-status");
        if (name === "Tasks" || motion === "os") assert.equal(await state.count(), 0);
        else assert.equal(await state.textContent(), motion === "normal" ? "Below goal" : "Goal met");
        if (dir) await page.screenshot({ path: `${dir}/today-${engine.name()}-${width}-${name.toLowerCase()}.png` });
        if (index === 0) await page.keyboard.press("Escape");
        else if (index === 1) await page.locator(".sales-activity-scrim").click({ position: { x: 10, y: 10 } });
        else await close.tap();
        await dialog.waitFor({ state: "detached" });
        if (trace) {
          const { frames, opening, scroll } = await trace.jsonValue();
          await trace.dispose();
          assert.ok(scroll > 0 && await opener.evaluate(el => el.closest(".sf-scroll").scrollTop) === scroll);
          assert.ok(frames.every(f => f.fixed && f.opaque && f.gap >= -1), "Today floated, faded or scrolled");
          assert.ok(Math.abs(frames[opening - 1].gap) < 1, "Today must settle at the bottom");
          for (const path of [frames.slice(0, opening), frames.slice(opening).reverse()]) {
            assert.ok(path.length && path[0].top >= height, "Today must start and finish offscreen");
            assert.ok(path.some(f => f.top < height - 2 && f.gap > 2), "Missing intermediate Today frame");
            assert.ok(path.every((f, i) => !i || f.top <= path[i - 1].top + 1), "Today reversed direction");
          }
        }
        await opener.evaluate(el => {
          if (document.activeElement !== el) throw Error("Focus did not return to the Today row");
        });
      }
      const iconDots = await page.locator(".sh-today-icon > svg").evaluateAll(icons => icons.map(icon => ({
        box: icon.getAttribute("viewBox"),
        radii: [...new Set([...icon.querySelectorAll("circle")].map(dot => dot.getAttribute("r")))],
        count: icon.querySelectorAll("circle").length,
      })));
      assert.equal(iconDots.length, 3);
      assert.equal(iconDots[1].count, 21);
      assert.deepEqual(iconDots.map(({ box, radii }) => [box, radii]),
        Array.from({length:3}, () => ["0 0 18 18", ["1.23"]]));
      const ratesOpener = page.getByRole("button", { name: "Closing detail", exact: true });
      await ratesOpener.focus();
      await page.keyboard.press("Enter");
      const rates = page.getByRole("dialog", { name: "Closing rates", exact: true });
      const internet = rates.getByRole("button", { name: /Internet/ });
      const phone = rates.getByRole("button", { name: /Phone/ });
      const trend = rates.locator(".mc-clopen");
      const plot = trend.locator(".mc-cline-svg");
      assert.equal(await rates.getByText(/The line is your month so far\./).count(), 0);
      await plot.waitFor();
      assert.equal(await internet.getAttribute("aria-pressed"), "true");
      if (width !== 393) {
        assert.equal(await trend.locator(".mc-clbig > div").nth(1).locator("b").textContent(), width === 320 ? "·" : "0");
        assert.equal(await trend.locator(".mc-clbig > div").nth(2).locator("b").textContent(), "0%");
      }
      if (width === 320) {
        assert.equal(await trend.getByText("No goal configured.", { exact: true }).count(), 1);
        assert.equal(await plot.locator("linearGradient").count(), 0);
      }
      await plot.evaluate(node => { node.dataset.probeOriginal = "true"; });
      const firstLine = await plot.locator(".sh-closing-ink").getAttribute("d");
      await internet.tap();
      assert.equal(await internet.getAttribute("aria-pressed"), "true");
      await phone.tap();
      assert.equal(await phone.getAttribute("aria-pressed"), "true");
      assert.equal(await trend.getAttribute("aria-label"), "Phone closing trend");
      assert.equal(await plot.getAttribute("data-probe-original"), "true");
      const line = plot.locator(".sh-closing-ink");
      assert.notEqual(await line.getAttribute("d"), firstLine);
      assert.equal(await line.evaluate(node => getComputedStyle(node).animationName),
        motion === "normal" ? "sh-closing-ink" : "none");
      await phone.tap();
      assert.equal(await trend.count(), 1);
      assert.equal(await plot.getAttribute("data-probe-original"), "true");
      assert.ok(await rates.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
      if (dir) await page.screenshot({ path: `${dir}/closing-${engine.name()}-${width}.png` });
      await page.keyboard.press("Escape");
      await rates.waitFor({ state: "detached" });
      await ratesOpener.evaluate(el => {
        if (document.activeElement !== el) throw Error("Focus did not return to Closing Rates");
      });
      if (motion === "normal") {
        // Step the real spring mid-flight after the ordinary real-time checks.
        const videos = page.getByRole("button", { name: /^Videos\b/ });
        const scroll = await videos.evaluate(button => {
          button.scrollIntoView({ block: "center", behavior: "instant" });
          button.focus({ preventScroll: true });
          return button.closest(".sf-scroll").scrollTop;
        });
        await page.clock.install({ time: fixedTime });
        await page.clock.pauseAt(new Date(+fixedTime + 5000));
        await page.keyboard.press("Enter");
        const grip = page.locator(".sales-activity-grip");
        const top = () => grip.evaluate(el => el.getBoundingClientRect().top);
        for (const elapsed of [208, 80]) {
          await page.clock.runFor(elapsed);
          const start = await top(), y = start + 10;
          await page.mouse.move(130, y);
          await page.mouse.down();
          for (const delta of [1, -1]) {
            await page.mouse.move(130, y + delta);
            const moved = await top() - start;
            assert.ok(moved * delta > 0 && Math.abs(moved) <= 2, "Today jumped or stuck on regrab");
          }
          if (elapsed === 208) {
            // Inherited travel must not count toward the 96px dismissal threshold.
            await page.mouse.move(130, y + 65);
            await page.mouse.move(130, y + 60);
            await page.mouse.up();
          }
        }
        await page.keyboard.press("Escape");
        await page.clock.runFor(80);
        await page.mouse.up();
        await page.clock.runFor(1000);
        assert.equal(await grip.count(), 0, "Late pointer-up interrupted dismissal");
        assert.ok(await videos.evaluate((el, before) => document.activeElement === el &&
          el.closest(".sf-scroll").scrollTop === before, scroll));
      }
      if (width === 393) {
        const calls = page.getByRole("button", { name: /^Calls\b/ });
        await calls.focus();
        const node = await calls.elementHandle();
        const assertFocused = () => node.evaluate(el => {
          if (!el.isConnected || el.ownerDocument.activeElement !== el) throw Error("Refresh moved focus off Calls");
        });
        const expectCounts = counts => page.waitForFunction(values =>
          Array.from(document.querySelectorAll(".sh-today .sh-today-count")).map(el => el.textContent).join("|") ===
            values.join("|"), counts);
        const assertDetails = async counts => {
          for (const [name, count] of [["Calls", counts[0]], ["Videos", counts[1]], ["Tasks", counts[2]]]) {
            const opener = page.getByRole("button", { name: new RegExp(`^${name}\\b`) });
            await opener.press("Enter");
            const dialog = page.getByRole("dialog", { name, exact: true });
            await dialog.waitFor();
            assert.equal(await dialog.locator("dd").first().textContent(), count);
            await page.keyboard.press("Escape");
            await dialog.waitFor({ state: "detached" });
            assert.equal(await opener.evaluate(el => document.activeElement === el), true);
          }
        };
        withdrawn = true;
        await page.clock.fastForward(120001);
        await expectCounts(["— / 16", "— / 5", "—"]);
        await assertFocused();
        await assertDetails([missing, missing, missing]);
        await calls.focus();
        withdrawn = false;
        replacement = { calls: 0, video: 0, tasks: 0, tasksPosted: 0 };
        let release;
        holdActivity = new Promise(resolve => { release = resolve; });
        try {
          const requested = page.waitForRequest(request => {
            const url = new URL(request.url());
            return url.searchParams.get("key") === `eq.${activityKey}` &&
              url.searchParams.get("select")?.includes("value");
          });
          await page.clock.fastForward(120001);
          await requested;
          assert.deepEqual(await page.locator(".sh-today .sh-today-count").allTextContents(), ["— / 16", "— / 5", "—"]);
          await assertFocused();
        } finally {
          release();
          holdActivity = null;
        }
        await expectCounts(["0 / 16", "0 / 5", "0"]);
        await assertFocused();
        await assertDetails(["0", "0", "0"]);
        await page.clock.setSystemTime(new Date("2026-12-19T05:00:00Z"));
        await page.clock.fastForward(60001);
        await expectCounts(["— / 16", "— / 5", "—"]);
        await assertDetails([missing, missing, missing]);
        console.log(engine.name(), width, "PASS withdrawal, late zero, focus retention and business-date rollover");
      }
      console.log(engine.name(), width, motion, largest ? "Largest" : "Normal",
        "PASS Today sheets and persistent Closing Rates, real data states, motion and focus");
    } finally {
      await context.unrouteAll({ behavior: "wait" });
      await context.close();
    }
  }
} finally {
  await browser.close();
}
