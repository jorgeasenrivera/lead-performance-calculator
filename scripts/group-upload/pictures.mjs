#!/usr/bin/env node
/**
 * The group upload, pictured and used, in a real browser against the mock.
 * -------------------------------------------------------------------------
 *   VIEWS=before node scripts/group-upload/pictures.mjs    the screens as they are
 *   VIEWS=after  node scripts/group-upload/pictures.mjs    with manager-views.mjs applied
 *
 * "after" also uploads the two fictional files through the page, undoes them,
 * and drops three kinds of Video report on a store page, against the route's own code with a
 * store of rows in memory. People and stores here are made up.
 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium, webkit } from "playwright";
import { handle } from "../../api/group-upload.mjs";
import { storeKey } from "../../api/_store-keys.mjs";
import { video, appt, v, a } from "./fixture.mjs";

const after = process.env.VIEWS !== "before", tag = after ? "after" : "before";
const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const origin = process.env.FEEL_URL || "http://127.0.0.1:5596";
const OUT = process.env.PROBE_EVIDENCE_DIR || "group-upload-pictures";
const NOW = "2026-12-18T16:00:00Z", DAY = "2026-12-18";
mkdirSync(OUT, { recursive: true });

/* ---- the route, with rows in memory ---- */
const STORES = ["Lakeside Honda", "Northgate Mazda", "Palm Coast Hyundai", "Ridgeway Ford", "Sunset Audi", "Westfield Kia"];
const people = (i) => ["Pat Blue", "Sam Green", "Lee Gray"].map((n) => `${n} ${"ABCDEF"[i]}`);
function rows() {
  const db = new Map([["lpc:config:v2", { stores: STORES.map((name, i) => ({ id: "s" + i, name })) }]]);
  STORES.forEach((_, i) => db.set(storeKey("s" + i), { rev: 1, roster: i === 5 ? [] : people(i).map((name, n) => ({ id: "p" + n, name, roleId: "sales" })), months: {} }));
  return db;
}
const files = () => {
  const pile = (base, one, total) => ({ ...base, text: [...base.text.split("\r\n").slice(0, 2),
    ...STORES.slice(0, 5).filter((_, i) => i !== 3).flatMap((s, i) => [...people(STORES.indexOf(s)).map((p) => one(s, p)), total(s, i)])].join("\r\n") });
  const V = pile(video(DAY), (s, p) => v(s, p, [9, 5], [14, 4]), (s) => v(s, "Total", [25, 14], [38, 11], s === STORES[4] ? 0 : 6));
  V.text += "\r\n" + v(STORES[0], "Robin New", [2, 1], [1, 0]);
  const A = pile(appt(DAY), (s, p) => a(s, p, [6, 3]), (s) => a(s, "Total", [15, 8]));
  A.text = A.text.split("\r\n").filter((l) => !l.startsWith(STORES[4])).join("\r\n");
  return [V, A].map((f) => ({ name: f.name, mimeType: "text/csv", buffer: Buffer.from(f.text) }));
};

const browser = await engine.launch(engine === webkit ? {} : { args: ["--no-sandbox"] });
const errors = [];
async function open({ width, height, role }) {
  const mobile = width < 600, db = rows();
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile,
    reducedMotion: "reduce", timezoneId: "America/New_York", serviceWorkers: "block" });
  await ctx.route("**/rest/v1/profiles?**", async (route) => {
    const r = await route.fetch(), body = await r.json(), as = (p) => (p && p.role ? { ...p, role } : p);
    await route.fulfill({ response: r, json: Array.isArray(body) ? body.map(as) : as(body) });
  });
  await ctx.route("**/rest/v1/app_data?**", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const r = await route.fetch(), body = await r.json();
    /* Both reports landed yesterday morning and nothing yet today, which is
       what every morning looks like before anybody has uploaded. */
    const log = ["appointment", "video"].map((type) => ({ id: "y" + type, type, label: type === "video" ? "Video" : "Appointment", file: `Custom-${type === "video" ? "Video" : "Appt"} Report - Users 2026-12-17.csv`, t: "2026-12-17T13:12:00Z", by: "Group upload", snapT: null, day: null, count: 9, skipped: 0 }));
    log.push({ id: "yd", type: "delivery-summary", label: "Delivery Summary", file: "Delivery Summary.pdf", t: "2026-12-18T12:05:00Z", by: "Auto-import", snapT: null, day: null, count: 14, skipped: 0 });
    const as = (x) => (x?.key === "lpc:store:sage-demo:v2" ? { ...x, value: { ...x.value, importLog: log, months: { ...x.value.months,
      "2026-12": { ...x.value.months["2026-12"], imports: { "2026-12-17": { appointment: true, video: true, delivery: true }, [DAY]: { delivery: true } } } } } } : x);
    await route.fulfill({ response: r, json: Array.isArray(body) ? body.map(as) : as(body) });
  });
  const deps = { caller: async () => ({ admin: role === "admin", name: "Alex Reyner" }), get: async (k) => structuredClone(db.get(k) ?? null),
    put: async (k, x) => { db.set(k, structuredClone(x)); },
    swap: async (k, fn) => { const c = db.get(k); if (!c) return { ok: false, why: "no row" }; db.set(k, { ...fn(structuredClone(c)), rev: c.rev + 1 }); return { ok: true }; },
    board: async () => {}, today: () => DAY, now: () => NOW };
  await ctx.route("**/api/group-upload", async (route) => {
    const q = route.request(); let code = 200, out = null;
    await handle({ method: q.method(), headers: {}, body: q.postData() || "{}" }, { status(c) { code = c; return this; }, json(o) { out = o; } }, deps);
    await route.fulfill({ status: code, json: out });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.clock.setFixedTime(new Date(NOW));
  await page.addInitScript(([day, view]) => {
    localStorage.setItem("lpc:last-view", view);
    localStorage.setItem("lpc:roundup:sage-demo:" + day, "1");
  }, [DAY, "sage-demo"]);
  await page.goto(origin);
  await page.locator("input[type=email],input[autocomplete=username]").fill("demo@sageonline.app");
  await page.locator("input[type=password]").fill("fictional");
  for (const name of ["Close the round-up", "Back to work"]) await page.addLocatorHandler(page.getByRole("button", { name, exact: true }), (b) => b.click());
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const shot = async (name, full = false) => { await page.waitForTimeout(700); await page.screenshot({ path: `${OUT}/${tag}-${mobile ? "phone" : "desktop"}-${name}.jpg`, type: "jpeg", quality: 82, fullPage: full }); console.log("saved", tag, mobile ? "phone" : "desktop", name); };
  return { ctx, page, shot, db, mobile };
}

/* ---- a manager's store ---- */
async function manager(size) {
  const { ctx, page, shot, mobile } = await open({ ...size, role: "manager" });
  try {
    await page.locator(mobile ? ".bp-row" : ".s2-chip-acts").first().waitFor({ timeout: 40000 });
    await page.waitForTimeout(2500);
    await shot("first-visit");
    await page.getByRole("button", { name: "Dismiss", exact: true }).click();
    await shot("dashboard");
    if (mobile) {
      await page.getByRole("button", { name: "More", exact: true }).click();
      await shot("menu");
      await page.locator(".drawer-item").filter({ hasText: "Import" }).first().click();
    } else {
      await page.locator(".sage-page-toggle").click();
      await shot("pages-menu");
      await (after ? page.locator(".sage-pages-panel button").filter({ hasText: "Import" }) : page.locator(".sage-page-import")).click();
    }
    await page.locator(".import").waitFor();
    await shot("import", true);
    await page.locator(".import").screenshot({ path: `${OUT}/${tag}-${mobile ? "phone" : "desktop"}-import-only.png` });
    if (after) {
      /* The page is the backstop, so it still takes a store's own file, and
         turns away the group's and another store's. */
      const top = files()[0].buffer.toString().split("\r\n").slice(0, 2);
      const one = (names, n) => ({ name: `Standard-Video ${DAY} (${n}).csv`, mimeType: "text/csv",
        buffer: Buffer.from([...top, ...names.map((p) => v("x", p, [9, 5], [14, 4]))].map((l) => l.replace(/^[^,]*,/, "")).join("\r\n")) });
      await page.locator(".dropzone.dz2 input[type=file]").setInputFiles([one(["Marisol Vantry", "Dev Okonjo", "Priya Ramanan"], 1), one(people(0), 2), files()[0]]);
      await page.getByText("3 associates updated", { exact: false }).waitFor();
      await page.getByText("has every store in it", { exact: false }).waitFor();
      const other = page.getByText("looks like another store's report", { exact: false });
      await other.waitFor();
      await other.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await shot("import-other-store");
      console.log("PASS the Import page takes a store's own file and turns away the group's and another store's");
    }
  } catch (e) { console.error("showing:", await page.locator("select.view-select").inputValue({ timeout: 2000 }).catch(() => "no store picker")); await shot("FAILED").catch(() => {}); throw e; }
  finally { await ctx.unrouteAll({ behavior: "ignoreErrors" }); await ctx.close(); }
}

/* ---- the admin's upload page ---- */
async function admin(size) {
  const { ctx, page, shot, db } = await open({ ...size, role: "admin" });
  try {
    // The group has its own view; the app opens on the first store.
    /* Once it has: picked any earlier, the store that is still loading takes
       the view back when it arrives. */
    await page.locator(size.width < 600 ? ".bp-row" : ".s2-chip-acts").first().waitFor({ timeout: 40000 });
    await page.selectOption("select.view-select", "admin");
    await page.getByRole("button", { name: "Uploads", exact: true }).locator("visible=true").first().click({ timeout: 15000 });
    await page.getByText("Choose both files").waitFor();
    await shot("uploads");
    const [V, A] = files(), input = page.locator(".gu input[type=file]");
    await input.setInputFiles([A]);
    await page.getByText("Upload Appointment by itself").waitFor();
    assert.equal(db.has("lpc:group-upload:v1"), false, "one file waits for the other");
    await input.setInputFiles([V]);
    await page.getByRole("heading", { name: "4 stores updated today 11:00 AM" }).waitFor();
    await page.getByText("Ridgeway Ford").waitFor();
    await shot("uploads-done", true);
    assert.equal(db.get(storeKey("s0")).months["2026-12"].videoTotals.bhVideoPct.of, 25);
    await page.getByRole("button", { name: "Undo this upload" }).click();
    await shot("uploads-undo", true);
    await page.getByRole("button", { name: "Undo for every store" }).click();
    await page.getByText("Undone by Alex Reyner").waitFor();
    assert.equal(db.get(storeKey("s0")).months["2026-12"].videoTotals.bhVideoPct, undefined);
    await input.setInputFiles([{ ...V, name: "Custom-Video Report - Users.csv" }]);
    await page.getByText("the file name has no export date", { exact: false }).waitFor();
    await shot("uploads-wrong-file", true);
    console.log("PASS upload, undo and a wrong file, through the page");
  } catch (e) { console.error("showing:", await page.locator("select.view-select").inputValue({ timeout: 2000 }).catch(() => "no store picker")); await shot("FAILED").catch(() => {}); throw e; }
  finally { await ctx.unrouteAll({ behavior: "ignoreErrors" }); await ctx.close(); }
}

const desk = { width: 1440, height: 900 }, phone = { width: 390, height: 844 };
const done = await Promise.allSettled([manager(desk), manager(phone), ...(after ? [admin(desk), admin(phone)] : [])]);
await browser.close();
if (errors.length) console.error("page errors:", errors);
for (const d of done) if (d.status === "rejected") console.error(d.reason);
process.exit(errors.length || done.some((d) => d.status === "rejected") ? 1 : 0);
