import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const { chromium, webkit } = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch(engine === webkit ? {} : {
  executablePath: process.env.FEEL_CHROME || undefined, args: ["--no-sandbox"],
});
const origin = process.env.FEEL_URL || "http://127.0.0.1:5590";
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+\/?$/);
const evidence = process.env.PROBE_EVIDENCE_DIR;
if (evidence) await mkdir(evidence, { recursive: true });

try {
  for (const [width, height] of [[320, 844], [390, 844], [393, 852]]) {
    const context = await browser.newContext({
      viewport: { width, height }, isMobile: true, hasTouch: true,
      reducedMotion: "reduce", serviceWorkers: "block", timezoneId: "America/New_York",
    });
    // Keep the fictional associate off the line. A real next-up would navigate
    // to Live Floor and interrupt the Home motion being measured here.
    await context.route("**/rest/v1/floor_public?**", async route => {
      if (route.request().method() !== "GET") return route.continue();
      const response = await route.fetch({ timeout: 8000 });
      const rows = await response.json().catch(() => null);
      if (!response.ok() || !Array.isArray(rows)) return route.fulfill({ response });
      const json = rows.map(row => {
        const self = row.data?.roster?.find(person => person.name === "Dev Okonjo");
        if (!self || !Array.isArray(row.data.line)) return row;
        return { ...row, data: { ...row.data, line: row.data.line.filter(person => person.id !== self.id) } };
      });
      return route.fulfill({ response, json });
    });
    const page = await context.newPage();
    await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await page.addInitScript(() => {
      localStorage.setItem("lpc:last-view", "sage-demo");
      localStorage.setItem("lpcf:pref:open:sage-demo", "home");
      localStorage.setItem("lpcf:pref:mile", "0");
      localStorage.setItem("lpcf:pref:text", "1.3");
    });
    await page.goto(origin);
    await page.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
    await page.locator('input[type=password]').fill("fictional");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    for (const name of ["Close the round-up", "Back to work"]) {
      await page.addLocatorHandler(page.getByRole("button", { name, exact: true }), button => button.press("Enter"));
    }
    const home = page.getByRole("tab", { name: "Home", exact: true });
    await home.waitFor();
    if (await home.getAttribute("aria-selected") !== "true") await home.tap();
    const chart = page.locator(".sh-pace .mc-trail svg");
    const title = page.locator(".sh-pace-title");
    await title.locator("strong").waitFor();
    // Wait for the fixture's first historical delivery before capturing the graph.
    await page.waitForFunction(() =>
      document.querySelector(".sh-pace .mc-trail .edge")?.getAttribute("d").includes("L40.3 76.3"));
    const graphPath = await chart.locator(".edge").getAttribute("d");
    await chart.evaluate(node => { node.dataset.probeOriginal = "true"; });
    const track = page.locator(".sh-hero-track");
    await page.waitForFunction(() => {
      const viewport = document.querySelector(".sh-hero-window");
      const bounds = viewport?.getBoundingClientRect();
      return bounds && !viewport.closest("[inert]") && bounds.left >= 0 && bounds.right <= innerWidth + 1;
    }).catch(async error => {
      const state = await track.evaluate(node => ({
        viewport: node.parentElement.getBoundingClientRect(),
        inert: node.closest("[inert]")?.className,
        tabs: [...document.querySelectorAll("[role=tab]")].map(tab => [tab.textContent, tab.getAttribute("aria-selected")]),
        dialogs: [...document.querySelectorAll("[role=dialog]")].map(dialog => dialog.getAttribute("aria-label")),
      }));
      throw new Error(JSON.stringify({ width, state }), { cause: error });
    });
    const pace = page.getByRole("button", { name: "Pace", exact: true });
    const position = page.getByRole("button", { name: "Position", exact: true });
    const opener = page.getByRole("button", { name: "View leaderboard", exact: true });
    assert.equal(await opener.count(), 0, "Offscreen position cannot receive focus");
    const panelWidth = await track.evaluate(node => {
      const viewport = node.parentElement.getBoundingClientRect();
      const panels = [...node.children].map(child => child.getBoundingClientRect());
      if (Math.abs(panels[0].width - viewport.width) >= 1 ||
          Math.abs(panels[1].width - viewport.width) >= 1 ||
          Math.abs(panels[1].left - panels[0].right) >= 1 ||
          viewport.left < 0 || viewport.right > innerWidth + 1) {
        throw Error(JSON.stringify({ message: "Hero panels do not tile their clipped viewport", viewport, panels, innerWidth }));
      }
      return parseFloat(getComputedStyle(node).width);
    });
    await position.tap();
    assert.equal(await position.getAttribute("aria-pressed"), "true");
    assert.equal(await track.getAttribute("data-still"), "true");
    assert.ok(Math.abs(await track.evaluate(node => new DOMMatrix(getComputedStyle(node).transform).m41) + panelWidth) < 1);
    if (evidence) await page.screenshot({ path: `${evidence}/hero-position-${engine.name()}-${width}.png` });
    await opener.focus();
    await page.keyboard.press("Enter");
    const leaderboard = page.getByRole("dialog", { name: "Leaderboard" });
    await leaderboard.waitFor();
    await leaderboard.getByRole("button", { name: "Back" }).click();
    await leaderboard.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.textContent.trim() === "View leaderboard");
    await pace.tap();

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.waitForFunction(() => !document.querySelector(".sh-hero-track").hasAttribute("data-still"));
    const results = await track.evaluate(async (node, panelWidth) => {
      const [pace, position] = document.querySelectorAll(".sh-mode button");
      const x = () => new DOMMatrix(getComputedStyle(node).transform).m41;
      const nextPaint = () => new Promise(resolve =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const motion = (button, end, reverse) => new Promise((resolve, reject) => {
        const samples = [x()];
        let firstFrame;
        let previousFrame;
        let longestFrame = 0;
        let reversal;
        const frame = time => {
          firstFrame ??= time;
          if (previousFrame != null) longestFrame = Math.max(longestFrame, time - previousFrame);
          previousFrame = time;
          const current = x();
          samples.push(current);
          if (reverse && reversal == null && current < -1 && current > -panelWidth + 1) {
            reversal = current;
            reverse.click();
          }
          const elapsed = time - firstFrame;
          if (samples.length > 2 && Math.abs(current - end) < .05 && (!reverse || reversal != null)) {
            return resolve({ samples, elapsed, longestFrame, reversal });
          }
          if (elapsed > 2500) return reject(new Error(JSON.stringify({ button: button.textContent,
            reversal, elapsed, samples, mode: node.dataset.mode, still: node.dataset.still })));
          requestAnimationFrame(frame);
        };
        button.click();
        requestAnimationFrame(frame);
      });
      // Let each independent tap start after the previous settled pose has
      // painted. The reversal itself still interrupts the moving track.
      await nextPaint();
      const forward = await motion(position, -panelWidth);
      await nextPaint();
      const back = await motion(pace, 0);
      await nextPaint();
      const interrupted = await motion(position, 0, pace);
      return { forward, back, interrupted };
    }, panelWidth);
    for (const [direction, end] of [["forward", -panelWidth], ["back", 0]]) {
      const { samples, elapsed, longestFrame } = results[direction];
      assert.ok(samples.some(x => x < -1 && x > -panelWidth + 1), direction);
      assert.ok(Math.abs(samples.at(-1) - end) < 1, direction);
      // The 250 ms travel is observed at display-frame boundaries.
      assert.ok(Math.abs(elapsed - 250) <= 2 * longestFrame,
        JSON.stringify({ direction, elapsed, longestFrame }));
    }
    assert.ok(results.interrupted.reversal < 0 && results.interrupted.reversal > -panelWidth);
    assert.ok(Math.abs(results.interrupted.samples.at(-1)) < 1);
    assert.equal(await chart.getAttribute("data-probe-original"), "true");
    assert.equal(await chart.locator(".edge").getAttribute("d"), graphPath);
    assert.equal(await track.locator("[inert][aria-hidden=true]").count(), 1);
    assert.equal(await opener.count(), 0);
    await page.getByRole("button", { name: "You and help", exact: true }).tap();
    const settings = page.getByRole("dialog", { name: "Settings" });
    await settings.getByRole("switch", { name: /Reduce Motion/i }).tap();
    await settings.getByRole("button", { name: "Close", exact: true }).tap();
    assert.equal(await track.getAttribute("data-still"), "true");
    await position.tap();
    await pace.tap();
    const coaching = page.getByRole("button", { name: "Coaching", exact: true });
    const icon = await coaching.locator(".sh-coaching-target").evaluate(node => {
      const bounds = node.getBoundingClientRect();
      const label = node.parentElement.getBoundingClientRect();
      return { width: node.offsetWidth, height: node.offsetHeight, left: bounds.left === label.left,
        mask: getComputedStyle(node).maskImage, decorative: node.getAttribute("aria-hidden") };
    });
    assert.deepEqual([icon.width, icon.height, icon.left, icon.decorative], [16, 16, true, "true"]);
    assert.match(icon.mask, /\/sage\/target\.png/);
    assert.ok(await page.evaluate(async () => {
      const asset = new Image();
      asset.src = "/sage/target.png";
      await asset.decode();
      return asset.naturalWidth === 112 && asset.naturalHeight === 112;
    }));
    if (evidence) await page.screenshot({ path: `${evidence}/hero-${engine.name()}-${width}.png` });
    console.log(engine.name(), width, JSON.stringify({ panelWidth,
      forwardFrames: results.forward.samples.length, returnFrames: results.back.samples.length,
      returnMs: results.back.elapsed, reversal: results.interrupted.reversal,
    }));
    await context.unrouteAll({ behavior: "wait" });
    await context.close();
  }
} finally {
  await browser.close();
}
