import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, webkit } from "playwright";

const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch(engine === webkit ? {} : {
  executablePath: process.env.FEEL_CHROME || undefined, args: ["--no-sandbox", "--no-proxy-server"],
});
const origin = process.env.FEEL_URL || "http://127.0.0.1:5596";
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+\/?$/);
const unknown = { bhVideoPct: { videos: 0, of: 0 }, engagedVideoPct: { videos: 0, of: 1445 }, apptVideoDayPct: null };
const evidence = process.env.PROBE_EVIDENCE_DIR;
if (evidence) await mkdir(evidence, { recursive: true });
const totals = {
  apptVideoDayPct: { videos: 217, of: 403 },
  bhVideoPct: { videos: 412, of: 717 }, engagedVideoPct: { videos: 406, of: 1445 },
};
const covered = (values, month, day) => Object.fromEntries(Object.entries(values).map(([metric, pair]) =>
  [metric, pair && { ...pair, from: month + "-01", through: month + "-" + day }]));
const colors = { apptVideoDayPct: "#12A06E", bhVideoPct: "#12A06E", engagedVideoPct: "#E0A100" };
const fallback = { apptVideoDayPct: .4996, bhVideoPct: .5441, engagedVideoPct: .2832 };
const names = ["Video Day of Appt %", "BH Lead Personalized Video %", "Engaged Personalized Video %"];
try {
  for (const [width, scenario] of [[390, "known"], [1440, "known"], [320, "unknown"], [1440, "unknown"], [390, "mixed"], [1280, "mixed"], [1440, "mixed"], [390, "fallback"], [1440, "fallback"], [1280, "associate-rows"], [1440, "associate-rows"], [390, "associate-rows"]]) {
    const mobile = width < 600;
    const context = await browser.newContext({ viewport: { width, height: 900 }, isMobile: mobile, hasTouch: mobile,
      reducedMotion: "reduce", timezoneId: "America/New_York", serviceWorkers: "block" });
    try {
      await context.route("**/rest/v1/app_data?**", async route => {
        if (route.request().method() !== "GET") return route.continue();
        const response = await route.fetch();
        const body = await response.json();
        const tweak = row => {
          if (row?.key === "lpc:config:v2") {
            const requirements = Object.keys(totals).map(metric => ({ metric, min: 40 }));
            const standards = row.value.standards;
            return { ...row, value: { ...row.value, standards: { ...standards,
              "sage-demo": { ...standards["sage-demo"], sales: { tiers: [{ name: "Standard", requirements }] } },
            } } };
          }
          if (row?.key?.startsWith("lpc:store:sage-demo:") && row.value?.months) {
            const month = "2026-12";
            const previous = "2026-11";
            const snapshot = scenario === "known" ? totals : scenario === "fallback" ? {} : unknown;
            const original = row.value.months[month];
            if (scenario === "associate-rows") {
              const rows = {
                "Fictional Zero": { serviceUnits: 3, apptVideoDayPct: 0, bhVideoPct: 1, engagedVideoPct: 0 },
                "Fictional Partial": { serviceUnits: 0, apptVideoDayPct: .2, bhVideoPct: .25 },
                "Fictional Waiting": {},
                "Fictional Complete": { internetUnits: 2, opps: 8, internetPct: .25, apptVideoDayPct: .5, bhVideoPct: .5, engagedVideoPct: .5 },
              };
              const roster = Object.keys(rows).map((name, order) => ({ id: "fixture-" + order, roleId: "sales", name, order }));
              const stats = Object.fromEntries(Object.entries(rows).map(([name, fields]) => [name.toLowerCase(), fields]));
              const reportedVideo = ["fictional zero", "fictional partial", "fictional complete"];
              const names = { appointment: reportedVideo, video: reportedVideo,
                delivery: ["fictional complete", ...Array.from({ length: 68 }, (_, i) => "unmatched fixture " + i)] };
              const pendingPeople = { "unmatched fixture 0": { months: { [month]: { apptVideoDayPct: .99 } } } };
              return { ...row, value: { ...row.value, roster, pendingPeople,
                months: { ...row.value.months, [month]: { stats, names } } } };
            }
            const stats = Object.fromEntries(Object.entries(original?.stats || {}).map(([name, values]) =>
              [name, Object.fromEntries(Object.entries(values).filter(([key]) => !Object.hasOwn(totals, key)))]));
            if (scenario === "mixed" || scenario === "fallback") {
              for (const person of row.value.roster || []) {
                if (!person.roleId) continue;
                const name = person.name.trim().toLowerCase().replace(/\s+/g, " ");
                stats[name] = { ...stats[name], ...fallback };
              }
            }
            return { ...row, value: { ...row.value, months: { ...row.value.months,
              [month]: { ...original, stats, videoTotals: covered(snapshot, month, "17") },
              [previous]: { ...row.value.months[previous], videoTotals: covered(unknown, previous, "10") },
            } } };
          }
          return row;
        };
        await route.fulfill({ response, json: Array.isArray(body) ? body.map(tweak) : tweak(body) });
      });
      const page = await context.newPage();
      await page.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
      await page.addInitScript(() => {
        localStorage.setItem("lpc:last-view", "sage-demo");
        localStorage.setItem("lpc:roundup:sage-demo:2026-12-18", "1");
      });
      await page.goto(origin);
      await page.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
      await page.locator('input[type=password]').fill("fictional");
      for (const name of ["Close the round-up", "Back to work"]) await page.addLocatorHandler(
        page.getByRole("button", { name, exact: true }), button => button.click());
      await page.getByRole("button", { name: "Sign in", exact: true }).click();

      if (scenario === "associate-rows") {
        if (mobile) {
          const row = page.locator(".bp-row").filter({ hasText: "Fictional Zero" });
          assert.equal(await row.locator(".bp-un").textContent(), "3");
          await row.click();
          const detail = page.getByRole("dialog", { name: "Fictional Zero" });
          const video = detail.locator(".ac-rate-group").filter({ hasText: "Video rates" });
          await video.waitFor();
          assert.deepEqual(await video.locator("dd").allTextContents(), ["100.0%", "0.0%", "0.0%"]);
          assert.equal(await detail.locator(".ac-rate-group").filter({ hasText: "Closing rates" }).getByText("Not reported", { exact: true }).count(), 3);
        } else {
          const card = name => page.locator(".assoc-card").filter({ has: page.getByText(name, { exact: true }) });
          const zero = card("Fictional Zero");
          await zero.waitFor();
          assert.match(await zero.locator(".s2-rowfoot").textContent(), /Waiting on Delivery Summary/);
          assert.equal(await zero.getByLabel("3 sold", { exact: true }).count(), 1);
          const meters = row => row.locator(".mstrip svg text").allTextContents();
          assert.deepEqual((await meters(zero)).sort(), ["0%", "0%", "100%"]);
          assert.deepEqual((await meters(card("Fictional Partial"))).sort(), ["20%", "25%"]);
          assert.equal(await card("Fictional Waiting").locator(".mstrip").count(), 0);
          assert.equal(await card("Fictional Complete").locator(".s2-rowfoot").count(), 0);
          assert.equal(await card("Fictional Complete").locator(".mstrip").count(), 1);
          assert.equal(await page.getByText("unmatched fixture 0", { exact: true }).count(), 0);
        }
        console.log(engine.name(), width, "PASS saved video is visible independently of missing Delivery Summary");
        continue;
      }
      const dials = page.locator(mobile ? ".bp-dial" : ".s2-mark[aria-label]");
      try { await dials.first().waitFor(); } catch (error) {
        console.log(await dials.first().evaluate(node => {
          const ancestors = [];
          for (let item = node; item; item = item.parentElement) {
            const style = getComputedStyle(item);
            const box = item.getBoundingClientRect();
            ancestors.push([item.className, style.display, style.visibility, box.width, box.height]);
          }
          return ancestors;
        }, { timeout: 2000 }).catch(() => null));
        throw error;
      }
      const shown = await dials.evaluateAll((nodes, mobile) => nodes.map(node => ({
        label: node.getAttribute("aria-label"),
        source: node.querySelector(".video-rate-source")?.textContent,
        detail: node.querySelector(".bw-big")?.textContent,
        text: node.querySelector(mobile ? ".bp-ring span" : "svg text")?.textContent,
        color: mobile ? node.style.getPropertyValue("--c") : node.querySelector(".s2-dialrev")?.getAttribute("stroke"),
        arc: mobile ? Number(node.style.getPropertyValue("--v")) :
          Number(node.querySelector(".s2-dialrev")?.getAttribute("stroke-dasharray")?.split(" ")[0]),
      })), mobile);
      assert.equal(shown.length, 3, JSON.stringify(shown));
      for (const [i, key] of Object.keys(colors).entries()) {
        const shownRing = shown.find(ring => ring.label?.startsWith(names[i] + ","));
        assert.ok(shownRing, JSON.stringify(shown));
        const pair = scenario === "known" ? totals[key] : scenario !== "fallback" && key === "engagedVideoPct" ? unknown[key] : null;
        const useFallback = scenario === "mixed" || scenario === "fallback";
        const source = pair ? "Store report" : useFallback ? "Associate average" : "No report";
        const percent = pair ? 100 * pair.videos / pair.of : useFallback ? 100 * fallback[key] : null;
        assert.equal(shownRing.source, source === "Associate average" ? undefined : source);
        assert.ok(shownRing.label.endsWith(source));
        if (!mobile) assert.equal(shownRing.detail, percent === null ? source : Math.round(percent) + "% " + source);
        assert.equal(shownRing.text, percent === null ? "—" : Math.round(percent) + "%");
        assert.ok(Math.abs(shownRing.arc - (percent ?? 0)) < 0.01);
        assert.equal(shownRing.color, scenario === "known" ? colors[key] :
          percent === null ? "rgba(255,255,255,.55)" : percent >= 50 ? "#12A06E" : percent >= 40 ? "#1F8A6B" : percent >= 24 ? "#E0A100" : "#C8352B");
      }
      if (evidence) await dials.first().locator("..").screenshot({ path: `${evidence}/rings-${engine.name()}-${width}-${scenario}.png` });
      if (mobile) {
        await dials.first().click();
        await page.getByText(scenario === "known" ? "54% · Store report" : scenario === "mixed" || scenario === "fallback" ? "50% · Associate average" : "No report", { exact: true }).and(page.locator(".fr-st")).waitFor();
      }
      console.log(engine.name(), width, scenario, "PASS Manager rate labels, exact arcs and standard colors");
      if (!mobile && scenario === "unknown") {
        await page.locator("button.sage-page-import:visible").click();
        const month = page.locator("input.seed-month");
        await month.fill("2026-11");
        await page.getByText("Seeding a past month:", { exact: false }).first().waitFor();
        assert.equal(await month.inputValue(), "2026-11");
        const upload = page.locator(".dropzone.dz2 input[type=file]");
        await upload.waitFor({ state: "attached" });
        const target = request => request.method() === "PATCH" &&
          new URL(request.url()).searchParams.get("key") === "eq.lpc:store:sage-demo:v2";
        const saved = page.waitForResponse(response => target(response.request()));
        const file = (name, rows) => ({ name, mimeType: "text/csv", buffer: Buffer.from(rows.join("\n")) });
        const video = (range, count, engaged = 406, tail = []) => file(`manager-video-${range}.csv`, [
          "User,BH Lead,,,Engaged,,",
          "User,Opps,Personalized Video,Personalized Video %,Opps,Personalized Video,Personalized Video %",
          `Dev Okonjo,717,${count},0.57,1445,${engaged},0.28`,
          `Grand Total,717,${count},0.57,1445,${engaged},0.28`,
          ...tail,
        ]);
        await upload.setInputFiles([
          video("2026-11-01_to_2026-11-20", 300),
          video("2026-11-01_to_2026-11-29", 412),
          video("2026-11-01_to_2026-11-29", 1),
          video("2026-11-01_to_2026-11-28", 1),
          video("2026-11-11_to_2026-11-12", 1),
          video("2026-11-30_to_2026-11-01", 1),
          video("2026-12-01_to_2026-12-10", 1),
          video("undated", 1),
          // A malformed newer BH pair cannot clear the qualified pair.
          video("2026-11-01_to_2026-11-30", 2, 406, ['"Team subtotal']),
          video("2026-11-01_to_2026-11-30", "", 0),
          file("manager-appointment-2026-11-01_to_2026-11-29.csv", [
            "User,Appt Data,Appt Video", "User,Total Scheduled,Video Day of Appt",
            "Dev Okonjo,3,1", "Fictional Unlinked,400,216", "Grand Total,403,217",
          ]),
        ]);
        const response = await saved;
        assert.equal(response.ok(), true);
        assert.equal((await response.json()).length, 1, "the local store revision accepted the CAS");
        const value = response.request().postDataJSON().value;
        assert.deepEqual(value.months["2026-12"].videoTotals, covered(unknown, "2026-12", "17"));
        assert.deepEqual(value.months["2026-11"].videoTotals, {
          ...covered(totals, "2026-11", "29"),
          ...covered({ engagedVideoPct: { videos: 0, of: 1445 } }, "2026-11", "30"),
        });
        console.log(engine.name(), "PASS actual manual upload reached private store compare-and-swap");
      }
    } finally {
      await context.unrouteAll({ behavior: "wait" });
      await context.close();
    }
  }
} finally {
  await browser.close();
}
