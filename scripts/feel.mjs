#!/usr/bin/env node
/**
 * The feel check: how the phone answers a finger, measured.
 * -------------------------------------------------------------------------
 * "Apple smooth" is not a taste, it is a few numbers. A tap has to be drawn
 * in the same frame it lands in; a tab has to be the screen the phone already
 * had; the second tap inside a slow lot's round trip has to win, on the screen
 * and on the server; a control has to give under the finger and tick once; a
 * reduced-motion return sign-in has to land in about a second. Every one of those was
 * something a person had already felt go wrong on the floor before it was
 * measured here, so this keeps the numbers from drifting back.
 *
 * It drives the real app in a real browser against the local mock, with a
 * dealership's 400 ms added to every data request, and fails over the bar.
 *
 * Run it:
 *   .env.local          VITE_SUPABASE_URL=http://127.0.0.1:5433
 *                       VITE_SUPABASE_ANON_KEY=mock-anon-key
 *   npm run dev         the app, on http://127.0.0.1:5178 (or set FEEL_URL)
 *   npm run feel        starts the mock if port 5433 is quiet, signs in as the
 *                       demo associate, measures, prints the table, exits 1
 *                       if anything is over its bar
 *
 * Needs Playwright:  npm i -D playwright && npx playwright install chromium
 * or point FEEL_CHROME at a Chromium binary and FEEL_PLAYWRIGHT at a playwright
 * package directory. FEEL_LAG sets the added delay; FEEL_CPU=4 slows the page's
 * processor four times over, the shape of an old phone or a shared runner.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { lostBrowserWatch, watchMachine } from "./probe-kit.mjs";
import { watchFeelEvidence } from "./feel-evidence.mjs";
import { watchFeelReloads } from "./feel-navigation.mjs";
import { followAssessment, followDetail, groundStep } from "./feel-read.mjs";
import { verifyManagerPhoneSearch } from "./manager-phone-search.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const URL_APP = process.env.FEEL_URL || "http://127.0.0.1:5178/";
const MOCK = "http://127.0.0.1:5433";
const LAG = Number(process.env.FEEL_LAG || 400);
/* ---- which room is being measured ----
   Both rooms stay mounted once they have been opened, so after the phone line
   has been visited once there are two sets of these controls in the page and
   the hidden one comes FIRST in the markup. Unscoped, the taps below landed on
   a display:none button: nothing happened, the screen never moved, and the
   harness reported the app had lost a tap. It had not; the measurement had.
   Every room-level selector says which room it means. */
const ROOM = '.ar-room[data-room="floor"]';
/* And a room switch is not over when the tab has been tapped. Both rooms stay
   un-hidden for the whole of the wipe, 428 ms measured, so for that window
   ":not([hidden])" is two rooms rather than one and the line comes first in the
   markup. This is why the burst once traced as "Here at 25 ms": the recorder
   read the phone line's segment, which said Here, while the floor said Lunch.
   Naming the room fixed the selector; this waits for the room to be alone
   again before anything is measured in it. */
const roomSettled = (p) => p.waitForFunction(
  () => document.querySelectorAll(".ar-room:not([hidden])").length === 1
     && !document.querySelector(".ar-room.ar-in, .ar-room.ar-out"),
  null, { timeout: 15000 });
const STORE = "sage-demo";
const STORE_TZ = "America/New_York";                 // the app's dealership day
const day = () => new Intl.DateTimeFormat("en-CA", { timeZone: STORE_TZ }).format(new Date());

/* ---- the bar ---- */
/* Which engine, once, because the two engines get different bars below. */
const WEBKIT = String(process.env.FEEL_BROWSER || "").toLowerCase() === "webkit";
/* The bars were first set on 21 September from one day of runs, at "roughly
   four times the slower engine's median", with a note to re-set them once
   there were a few dozen runs to set them from. That table was wrong for
   WebKit by two to three times, and the re-set never happened, so for two days
   two WebKit bars sat inside WebKit's own normal range and failed on runs whose
   code could not have moved them (C85).

   Read back from 21 CI runs of the WebKit job, 21 and 22 September, each row
   the median of three on the page's own clock:

                      first table   median   75th   highest seen
     tap Lunch          11 ms         31      40       54
     tap Here           12 ms         14      16       33
     Floor to Phone     30 ms         57      62      128
     Phone to Floor     24 ms         39      42       44

   Chromium's first table was right, 9 to 21 ms, and its bars are left alone.

   The "four times the median" rule does not survive these numbers: it would
   put WebKit's tap bar at 124 ms and its tab bar at 228, loose enough to wave
   through a tap four times slower than it is now. So WebKit's bars are set just
   above the highest reading in that history instead, which is what "loose
   enough that the runner cannot turn it red for nothing" meant all along.

   What that costs, said plainly. For taps it costs little: 60 is still under
   double WebKit's median, so a tap that got twice as slow fails. For tabs it
   costs more: the runner's slow patches reach 128 on Floor to Phone, about
   twice its median, so at 140 a room cross that doubled in WebKit alone could
   hide in the same place. A regression that reaches both engines still fails
   in Chromium, whose bar is five times its median. The rows now print all
   three samples, which is what will let a later change tell a slow patch from
   a slow cross and tighten this, rather than guess. */
const BAR = {
  tab: WEBKIT ? 140 : 110,  // a tab is the screen the phone already had
  tap: WEBKIT ? 60 : 50,    // a tap is drawn in the frame it lands in
  chip: 100,         // a FlyBy sent is a chip at once
  returnSignIn: 900 + 3 * LAG, // signing in again the same day lands the short way: a few round trips, no jump
  press: 120,        // a control has given under the finger by then
  groundStep: 24,    // the ground blends a few points a frame and never steps
  follow: 2,         // the page moves what the thumb moves, frame for frame
  dropped: 1,        // and no frame is dropped while it does: one the person
                     // would feel, meaning long AND the page lost ground (C82)
};

/* ---- the mock, started here if nobody has ---- */
const up = async (u, ms = 1000) => { try { const c = new AbortController(); const t = setTimeout(() => c.abort(), ms); const r = await fetch(u, { signal: c.signal }); clearTimeout(t); return r.ok; } catch (e) { return false; } };
let mockProc = null;
async function ensureMock() {
  if (await up(MOCK + "/rest/v1/")) return;
  mockProc = spawn(process.execPath, [path.join(HERE, "mock-supabase.mjs")], { env: { ...process.env, SALESPERSON: "1" }, stdio: "ignore" });
  for (let i = 0; i < 30; i++) { await new Promise((z) => setTimeout(z, 200)); if (await up(MOCK + "/rest/v1/")) return; }
  throw new Error("the mock did not come up on 5433");
}

/* ---- the floor as the check needs it: this account on the line, two ahead ---- */
/* My own status on the day's row, written straight to the mock, so a step
   can stand where the screen it tests is drawn. */
async function setMine(status, table) {
  const j = async (u) => (await fetch(u)).json();
  const rows = await j(MOCK + "/rest/v1/floor_public?select=*");
  const cur = rows.find((r) => r.id === floor.id);
  const d = { ...(cur.data || {}) };
  d.line = (d.line || []).map((x) => (x.id === floor.me.id ? { ...x, status, statusAt: new Date().toISOString(), table } : x));
  await fetch(MOCK + "/rest/v1/floor_public", { method: "POST", headers: { "content-type": "application/json", prefer: "resolution=merge-duplicates" },
    body: JSON.stringify([{ ...cur, data: d, updated_at: new Date().toISOString() }]) });
}
/* My FlyBys on the server, by id, so a wait can tell the one just sent from
   the finished ones earlier runs leave on the row. */
async function myAssists() {
  const rows = await (await fetch(MOCK + "/rest/v1/floor_public?select=*")).json();
  const cur = rows.find((r) => r.id === floor.id);
  return ((cur && cur.data && cur.data.assists) || []).filter((a) => a.byId === floor.me.id);
}
/* Returns once a FlyBy that was not there before is on the server and marked
   done, which is the cancel having landed; throws rather than let the next
   step race it. */
async function cancelLanded(before, ms) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if ((await myAssists()).some((a) => !before.has(a.id) && a.doneAt)) return;
    await new Promise((z) => setTimeout(z, 100));
  }
  throw new Error(`the FlyBy's Never mind had not reached the server after ${ms} ms`);
}
async function prepFloor() {
  const j = async (u) => (await fetch(u)).json();
  const all = await j(MOCK + "/rest/v1/app_data?select=key,value");
  const doc = all.find((r) => r.key === `lpc:store:${STORE}:v2`);
  /* Both rooms on for the store, so the phone line is a tab the check can
     open. A fresh mock (the one CI starts) has the line off. */
  const cfg = all.find((r) => r.key === "lpc:config:v2");
  if (cfg && cfg.value && Array.isArray(cfg.value.stores)) {
    cfg.value.stores = cfg.value.stores.map((st) => ({ ...st, rooms: { ...(st.rooms || {}), floor: true, line: true } }));
    await fetch(MOCK + "/rest/v1/app_data", { method: "POST", headers: { "content-type": "application/json", prefer: "resolution=merge-duplicates" },
      body: JSON.stringify([{ key: cfg.key, value: cfg.value, updated_at: new Date().toISOString() }]) });
  }
  const link = (await j(MOCK + "/rest/v1/floor_people?select=*"))[0];
  if (!doc || !link) throw new Error("the mock is not in SALESPERSON=1 mode, or has no demo store");
  const short = (n) => { const [a, ...r] = String(n).trim().split(/\s+/); return r.length ? `${a} ${r[r.length - 1][0]}.` : a; };
  const R = (doc.value.roster || []).map((a) => ({ id: a.id, name: a.name, label: short(a.name) }));
  const me = R.find((r) => r.id === link.person_id);
  const rest = R.filter((r) => r.id !== me.id);
  const rows = await j(MOCK + "/rest/v1/floor_public?select=*");
  const date = day();
  const id = `${STORE}:${date}`;
  /* This measurement needs an open Phone Line, even on Sunday. The ordinary
     demo keeps Sunday closed and seeds the last trading day's line instead.
     Copy that fictional line into this run's day, here in feel only. Never
     replace a current row or borrow another store's or the Online room's row. */
  const phoneRows = await j(MOCK + "/rest/v1/queue_public?select=*");
  const phoneToday = phoneRows.find((r) => r.id === id);
  const phoneSeed = phoneToday || phoneRows.filter((r) => r.store === STORE
    && r.id === `${STORE}:${r.qdate}` && r.qdate < date)
    .sort((a, b) => b.qdate.localeCompare(a.qdate))[0];
  if (!phoneSeed || phoneSeed.store !== STORE || !phoneSeed.data?.token
    || !Array.isArray(phoneSeed.data?.line) || !phoneSeed.data.line.some((p) => p.id === me.id)) {
    throw new Error("the feel fixture has no Phone Line for its demo associate");
  }
  if (!phoneToday) {
    const opened = await fetch(MOCK + "/rest/v1/queue_public", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify([{ ...phoneSeed, id, store: STORE, qdate: date, updated_at: new Date().toISOString() }]) });
    if (!opened.ok) throw new Error(`the feel Phone Line fixture could not be prepared (${opened.status})`);
  }
  const cur = rows.find((r) => r.id === id) || rows[0] || { store: STORE, data: {} };
  const d = { ...(cur.data || {}) };
  const mins = (m) => new Date(Date.now() - m * 60000).toISOString();
  const at = (p, m) => ({ id: p.id, label: p.label, name: p.label, status: "waiting", statusAt: mins(m), joinedAt: mins(m + 40), movedAt: mins(Math.max(1, m - 3)), awayReason: null, table: null });
  d.roster = [...R, { id: "__lpc_test__", label: "Test", role: "Test", test: true }];
  d.line = [at(rest[0], 52), at(rest[1], 31), at(me, 18)];
  d.assists = []; d.checkouts = d.checkouts || []; d.history = d.history || [];
  await fetch(MOCK + "/rest/v1/floor_public", { method: "POST", headers: { "content-type": "application/json", prefer: "resolution=merge-duplicates" },
    body: JSON.stringify([{ ...cur, id, store: STORE, fdate: date, data: d, updated_at: new Date().toISOString() }]) });
  return { me, id };
}

/* ---- the browser ---- */
async function launch() {
  /* Playwright from this project, or from wherever FEEL_PLAYWRIGHT points (a
     package directory), so a machine with it installed elsewhere can run this. */
  let pw;
  try {
    const at = process.env.FEEL_PLAYWRIGHT;
    if (at) { const entry = fs.existsSync(path.join(at, "index.mjs")) ? path.join(at, "index.mjs") : at; pw = await import(pathToFileURL(entry).href); }
    else pw = await import("playwright");
  } catch (e) { console.error("feel: playwright is not installed. npm i -D playwright && npx playwright install chromium, or set FEEL_PLAYWRIGHT to its package directory"); process.exit(2); }
  /* WebKit when asked (FEEL_BROWSER=webkit), because WebKit is what the app's
     WebView is and Chromium at phone width is not the phone: the 18 September
     glitches that reached Jorge were the kind only a phone shows. CI runs both.
     WebKit has no executable fallback; Playwright's own is the only one. */
  if (WEBKIT) return pw.webkit.launch();
  const tries = [process.env.FEEL_CHROME, undefined];
  try { const root = process.env.PLAYWRIGHT_BROWSERS_PATH; if (root) for (const d of fs.readdirSync(root)) if (/^chromium-\d+$/.test(d)) tries.push(path.join(root, d, "chrome-linux", "chrome")); } catch (e) {}
  let last = null;
  for (const executablePath of tries.filter((t, i, a) => a.indexOf(t) === i)) {
    try { return await pw.chromium.launch(executablePath ? { executablePath } : {}); } catch (e) { last = e; }
  }
  throw last;
}

const ms = (t0) => Date.now() - t0;
let floor = null;
/* How many rows got measured before anything went wrong, so a run that died
   halfway can say so instead of leaving the reader to count the table. */
let measured = 0;
let lost = null;
let machine = null;
const say = (m) => { if (process.env.FEEL_DEBUG) process.stderr.write("feel: " + m + "\n"); };
async function main() {
  await ensureMock(); say("mock up");
  floor = await prepFloor(); say("floor prepared for " + floor.id);
  const b = await launch(); say("browser up");
  lost = lostBrowserWatch(b);
  /* Sampled from here, because the reading that matters is the one just
     before the browser goes, and a dead browser has already given its
     memory back by the time anybody asks. */
  machine = watchMachine();
  try { await run(b); await verifyManagerPhoneSearch(b, URL_APP); }
  /* Asked here, not in the handler below: the close in the finally fires the
     same disconnect, so a watch read after it calls every failure a lost
     browser. */
  catch (e) { if (e && typeof e === "object") e.lostBrowser = lost.why(e); throw e; }
  finally { await b.close().catch(() => {}); }
}
async function run(b) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  if (LAG) await ctx.route(/127\.0\.0\.1:5433/, async (r) => { await new Promise((z) => setTimeout(z, LAG)); await r.continue(); });
  const p = await ctx.newPage();
  const settleBeforeReload = watchFeelReloads(p);
  /* FEEL_CPU=4 slows the page's processor four times over, which is roughly a
     three-year-old phone on a hot afternoon, and the shape of a shared CI
     runner. The bars are meant to hold there too. */
  const cpu = Number(process.env.FEEL_CPU || 1);
  if (cpu > 1) { try { const c = await ctx.newCDPSession(p); await c.send("Emulation.setCPUThrottlingRate", { rate: cpu }); } catch (e) { say("no CPU throttle: " + e.message); } }
  if (lost) lost.watchPage(p);
  const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));
  const captureFailure = watchFeelEvidence(p, { directory: process.env.FEEL_EVIDENCE_DIR,
    fixture: process.env.FEEL_FICTIONAL_FIXTURE === "1", url: URL_APP });
  try {
  await p.addInitScript(([s]) => {
    try { localStorage.setItem(`lpcf:room:${s}`, "floor"); localStorage.setItem(`lpcf:pref:open:${s}`, "floor"); } catch (e) {}
    window.__vib = []; navigator.vibrate = (v) => { window.__vib.push(v); return true; };
  }, [STORE]);
  const rows = [];
  /* Most rows are a time. The swipe's are pixels and a count of frames, the
     ground's a colour step, and a unit that lies is worse than none. */
  const unit = (name) => /px off/.test(name) ? "px" : /frames dropped|change between/.test(name) ? "  " : "ms";
  /* A median of three hides the three. When one goes over, the question is
     whether all three were slow, which is the app, or one or two were, which
     is the runner, and only the samples answer it (C85). */
  const line = (r) => `  ${r.ok ? "ok  " : "OVER"} ${r.name.padEnd(46)} ${r.bar ? String(r.value).padStart(5) + " " + unit(r.name) + "  bar " + r.bar : ""}${r.xs ? "   [" + r.xs.join(", ") + "]" : ""}`;
  const row = (name, value, bar, ok = value <= bar, xs = null) => {
    if (value === -1) { const r = { name, value: null, bar: null, ok: true }; rows.push(r); console.log(`  --   ${name}: the screen already looked like this, so nothing was timed`); return; } const r = { name, value, bar, ok, xs }; rows.push(r); measured++; console.log(line(r)); };
  const row3 = (name, xs, bar) => row(name, mid(xs), bar, mid(xs) <= bar, xs);
  console.log(`feel · ${WEBKIT ? "webkit" : "chromium"} · ${LAG} ms on every data request · ${URL_APP}`);

  const signIn = async (full = true) => {
    await p.evaluate(() => {
      window.__loginPhases = [];
      window.__loginPhaseListener = (e) => window.__loginPhases.push(e.detail);
      document.addEventListener("sage-jump-phase", window.__loginPhaseListener);
    });
    await p.fill('input[type="email"], input[autocomplete="username"]', "demo@sageonline.app").catch(() => {});
    await p.fill('input[type="password"]', "x");
    const t0 = Date.now(); await p.click('button:has-text("Sign in")');
    try {
      await p.waitForSelector(".ar-bar", { timeout: 40000 });
    } catch (e) {
      /* C102: twice this has never landed, on two branches, and passed on the
         next run. A timeout alone says nothing, so say what the page was doing
         at the moment the wait gave up, then fail exactly as before. */
      const at = await p.evaluate(() => {
        const vis = (el) => { if (!el) return "absent"; const cs = getComputedStyle(el), r = el.getBoundingClientRect();
          return cs.visibility === "hidden" || cs.display === "none" || cs.opacity === "0" ? `hidden (${cs.visibility}, ${cs.display}, ${cs.opacity})` : `shown ${Math.round(r.width)}x${Math.round(r.height)}`; };
        const html = document.documentElement;
        return {
          phases: window.__loginPhases || [],
          html: html.className,
          signIn: vis(document.querySelector(".signin-over")),
          bar: `${document.querySelectorAll(".ar-bar").length} in the page`,
          rootInert: !!document.getElementById("root")?.inert,
          stall: !!document.querySelector(".boot-stall, .boot-slow"),
          url: location.pathname + location.search + location.hash,
          text: (document.body.textContent || "").replace(/\s+/g, " ").trim().slice(0, 160),
        };
      }).catch((err) => ({ unreadable: String(err).slice(0, 120) }));
      console.log(`feel: the ${full ? "full" : "reduced-motion"} sign-in did not land in 40 s. At that moment: ${JSON.stringify(at)}`);
      throw e;
    }
    // Visible is not interactive while the finishing scan owns the screen.
    // Include that wait in the same speed bar, never tap through an inert root.
    await p.waitForFunction(() => !document.getElementById("root")?.inert
      && !document.documentElement.classList.contains("sage-flight-lock"), null, { timeout: 10000 });
    const elapsed = ms(t0);
    const phases = await p.evaluate(() => {
      document.removeEventListener("sage-jump-phase", window.__loginPhaseListener);
      return window.__loginPhases;
    });
    if (phases.includes("burst") !== full) throw new Error(`sign-in used the wrong arrival: expected ${full ? "full" : "reduced motion"}, saw ${phases.join(", ")}`);
    return elapsed;
  };
  await p.goto(URL_APP, { waitUntil: "domcontentloaded" }); await p.waitForTimeout(2400); say("page loaded");
  const first = await signIn();
  console.log(`  full sign-in to the floor  ${first} ms  (the jump; by design)`);
  await p.waitForTimeout(1500); await p.evaluate(() => document.querySelector(".mc-flash-b")?.click()); await p.waitForTimeout(600);

  /* tabs: the other room is already mounted. Home and the floor are two panes
     of one page since C29, both built, so the tap is measured to the floor's
     pane taking the frame rather than to its content appearing, which is
     already there. */

  /* ---- timed on the page's own clock ----------------------------------------
     A tap used to be timed with a stopwatch out here: start, ask Playwright to
     click, wait for the screen to change, stop. Two of those steps are the
     driver's, not the phone's. Playwright's click first waits for the element
     to be STABLE, meaning unmoved across consecutive animation frames, and on
     a screen whose frames run long that check costs two frames before the
     click is even sent. Measured in WebKit on the CI runner, 19 September:
     the same tap read 116 to 196 ms through the driver and 15 to 38 ms
     dispatched in the page, on the same build, because WebKit was taking 80
     to 110 ms a frame and the stability check was paying for two of them.
     That is what made the WebKit job unable to block: its tap row was
     measuring the harness.
     So the clock starts inside the page, on the click event, and stops on the
     first frame at which the screen has changed. That is the thing a person
     actually feels, and it is the same measurement in both engines.
     `force` skips the actionability checks; the click itself is still a real
     one, sent through the browser. */
  let t;                              // the stopwatch the rows below still use
  const clickFelt = async (sel, ready) => {
    const triggerIdx = "triggerIdx" in ready ? ready.triggerIdx : ready.idx;
    const target = triggerIdx == null ? p.locator(sel) : p.locator(sel).nth(triggerIdx);
    await target.evaluate((el, r) => {
      window.__felt = { t0: null, done: null };
      const seen = () => {
        if (r.kind === "classOn") { const b = document.querySelectorAll(r.sel)[r.idx]; return !!b && /(^| )on( |$)/.test(b.className); }
        const q = document.querySelector(r.sel);
        if (!q) return false;
        if (r.kind === "exists") return true;
        const box = q.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && q.closest("[hidden]") == null;
      };
      /* If the screen already looks the way the row is waiting for, the row
         is measuring nothing and a small number would be a lie. Say so
         instead. */
      window.__felt.pre = seen();
      el.addEventListener("click", () => {
        window.__felt.t0 = performance.now();
        const isConfirmation = el.classList.contains("v108-floor-confirm-go");
        let observer;
        if (isConfirmation) {
          const elapsed = () => Math.round(performance.now() - window.__felt.t0);
          window.__felt.phase = { firstFrame: null, stateChanged: null };
          observer = new MutationObserver(() => {
            if (seen() && window.__felt.phase.stateChanged === null) window.__felt.phase.stateChanged = elapsed();
          });
          const room = document.querySelector('.ar-room[data-room="floor"]');
          if (room) observer.observe(room, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
        }
        const tick = () => {
          const now = performance.now();
          if (isConfirmation && window.__felt.phase.firstFrame === null) window.__felt.phase.firstFrame = Math.round(now - window.__felt.t0);
          if (seen()) { window.__felt.done = now; observer?.disconnect(); return; }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }, { once: true, capture: true });
    }, ready);
    await target.click({ force: true });
    await p.waitForFunction(() => window.__felt && window.__felt.done != null, null, { timeout: 30000 });
    const sample = await p.evaluate(() => ({
      elapsed: window.__felt.pre ? -1 : Math.round(window.__felt.done - window.__felt.t0),
      phase: window.__felt.phase,
    }));
    if (sample.phase) console.log("  confirmation phases (ms from click): " + JSON.stringify({...sample.phase, painted:sample.elapsed}));
    return sample.elapsed;
  };
  /* Which of the segment's buttons carries a word, so the click and the
     waiting both name the same one. */
  /* Three of each, and the middle one is the row. A row that waits for a
     paint is quantised to the length of a frame, and WebKit's frames after a
     tap run 50 to 140 ms on a shared runner, so one sample is a coin toss: the
     cross back to the floor read 210 ms on its first run here and 61 to 68 on
     the same build an hour earlier. The median of three costs four seconds and
     makes the bar mean something. */
  const mid = (xs) => xs.slice().sort((a, c) => a - c)[1];
  const segIdx = (label) => p.evaluate(([s, l]) => [...document.querySelectorAll(s)].findIndex((x) => x.textContent.includes(l)), [ROOM + " .sf-seg-btn", label]);

  const paneOn = (which) => p.waitForFunction((w) => !!document.querySelector(`.ar-room[data-room="floor"] .sf-pane-${w}.on`), which, { timeout: 30000 });
  /* The Home to Floor row is gone, and it is worth saying why rather than
     quietly dropping it. Since C29 those two are panes of ONE page on one
     scroller, and the harness opens the app already on the floor's pane, so
     the floor pane was on before the tap: the row's own wait was satisfied
     the moment it started. On the page's clock it reads nothing at all, which
     means its old 31 to 51 ms was the driver's click machinery from end to
     end. Measuring it honestly means driving the panes' scroller from out
     here, and that hung WebKit for a full 30 second timeout on the first
     attempt, because a smooth scroll started by a synthetic tap does not
     settle there. The pair already has a row that measures it properly: the
     swipe, thumb on the glass, which is skipped in WebKit for want of an
     input channel and says so. */
  await p.locator('.ar-tab[aria-label="Live Floor"]').click({ force: true });
  await paneOn("floor");
  await roomSettled(p);
  await p.waitForTimeout(800);
  const segOn = (label) => p.waitForFunction((l) => { const b = [...document.querySelectorAll('.ar-room[data-room="floor"] .sf-seg-btn')].find((x) => x.textContent.includes(l)); return b && /\bon\b/.test(b.className); }, label, { timeout: 15000 });
  const lunchI = await segIdx("Lunch"), hereI = await segIdx("Here");
  const lunch = [], here = [];
  for (let k = 0; k < 3; k++) {
    await p.locator(ROOM + " .sf-seg-btn").nth(lunchI).click();
    await p.locator("dialog.v108-floor-action-confirm[open] .v108-floor-confirm-go").waitFor();
    lunch.push(await clickFelt("dialog.v108-floor-action-confirm[open] .v108-floor-confirm-go", { kind: "classOn", sel: ROOM + " .sf-seg-btn", idx: lunchI, triggerIdx: null }));
    await segOn("Lunch"); await p.waitForTimeout(700);
    here.push(await clickFelt(ROOM + " .sf-seg-btn", { kind: "classOn", sel: ROOM + " .sf-seg-btn", idx: hereI }));
    await segOn("Here"); await p.waitForTimeout(700);
  }
  row3("confirm Lunch to shown", lunch, BAR.tap);
  row3("tap Here to shown", here, BAR.tap);

  /* the swipe: the page under the thumb, and no frame dropped. Home and Live
     Floor are two pages of the floor page's own scroller (C74), so the thumb
     has to be a real one: Chromium's input pipeline through the debugging
     channel, which makes the browser scroll as a phone would. WebKit has no
     such channel, so there the row is not run and says so. A thumb from Home
     toward the floor, 260 px in steps of 10, a frame or so apart; on every
     frame the thumb's travel and the page's are read together. Native
     scrolling eats the first few pixels (the slop, 15 in Chromium) and then
     follows one to one, so once the page is moving the gap between thumb and
     page should be the slop and nothing else. The gap is read on the last
     frame before each step of the thumb, because the step itself reaches the
     browser a frame after this script wrote it down, and reading mid-step
     charged that lag to the page: a first draft of this row said 10 for a
     scroller that was following exactly. The row is the spread of sustained
     gaps, not a single compositor sample. */
  let cdp = null;
  try { cdp = await ctx.newCDPSession(p); } catch (e) { cdp = null; }
  if (cdp) {
    await p.locator('.ar-tab[aria-label="Home"]').click(); await paneOn("home"); await p.waitForTimeout(900);
    const tp = (x) => ({ x, y: 420, radiusX: 4, radiusY: 4, force: 1, id: 1 });
    await p.evaluate(() => { window.__sw = { frames: [], track: [] }; const el = document.querySelector('.ar-room[data-room="floor"] .q-page.sf'); let last = 0;
      const tick = (t) => { if (last) window.__sw.frames.push(t - last); last = t; window.__sw.track.push([window.__thumb || 0, el.scrollLeft]); if (window.__swipeOn !== false) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [tp(300)] });
    for (let k = 1; k <= 26; k++) {
      const x = 300 - k * 10;
      await p.evaluate(([x]) => { window.__thumb = 300 - x; }, [x]);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [tp(x)] });
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(r)));
    }
    await p.waitForTimeout(120);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await p.waitForTimeout(600);
    const sw = await p.evaluate(() => { window.__swipeOn = false; return window.__sw; });
    const gaps = [], at = [];
    let first = -1, lastMove = -1;
    for (let i = 1; i < sw.track.length; i++) { const [t0, s0] = sw.track[i - 1], [t1, s1] = sw.track[i]; if (first < 0 && s0 > 0) first = i - 1; if (t1 !== t0) { lastMove = i; if (first >= 0) { gaps.push(t0 - s0); at.push([i - 1, t0, s0, sw.frames[i - 1] || 0]); } } }
    const rawFollow = gaps.length ? Math.max(...gaps) - Math.min(...gaps) : 999;
    const assessment = followAssessment(at);
    const follow = assessment.spread;
    row("swipe: the page under the thumb, px off between frames", Math.round(follow), BAR.follow);
    /* C86. The next CI miss was a single 25 px gap that returned to 15 px on
       the following reading. A blank native scroller, without this app, then
       produced the same 10 px raw spread in seven of twelve identical CDP
       swipes. So a solitary scrollLeft sample is not evidence that Sage fell
       behind. The 2 px bar still applies to gaps held for two readings. Raw
       misses remain visible here for later comparison, not silently erased. */
    const detail = followDetail(at);
    if (detail) console.log("       " + detail);
    if (rawFollow > follow) console.log(`       raw one-sample spread ${Math.round(rawFollow)} px; sustained ${Math.round(follow)} px (${assessment.reason})`);
    else if (assessment.reason !== "stable readings") console.log(`       follow assessment: ${assessment.reason}`);
    say("follow readings [frame, thumb, page, ms]: " + JSON.stringify(at));
    /* Where it ended: 260 less the slop is past the middle of 393, so the
       snap lands on the floor. Any other answer is the scroller not
       following. The frames counted are the ones while the thumb moved: the
       snap after it is the browser's own animation and is not this row.

       A dropped frame is one the PERSON would feel, which is not the same as
       a long one. This row used to count every frame over 25 ms, and on a
       shared CI runner that is the runner: it failed on main again and again,
       on commits that changed no JavaScript at all, and every time the frames
       it named were exactly 33 ms, one skipped vsync, with the page exactly
       the slop behind the thumb. The page had not lost an inch. The scroller
       is driven by the compositor, so a long frame on the main thread still
       arrives with the page where the thumb is, and nothing was felt.
       So a frame counts only when it is long AND the page fell behind while
       it lasted: the gap to the thumb opened more than a pixel beyond the
       slop. That is C82, 21 September, and it is the same measurement the
       follow row makes, applied per frame rather than over the whole swipe. */
    const from = first < 0 ? 0 : first;
    const moved = sw.frames.slice(from, lastMove < 0 ? undefined : lastMove);
    /* The gap for each of those frames, read the way the follow row reads it:
       on the settled frame BEFORE the thumb steps. Reading it at the end of
       the frame instead charges the harness's own lag to the page, which is
       the fault the comment above this block already records, and which this
       row walked straight back into on its first draft: it counted two frames
       on a scroller whose follow spread was 0. */
    const gapAt = moved.map((g, i) => { const t = sw.track[from + i] || []; return (t[0] || 0) - (t[1] || 0); });
    /* And only the frames the thumb moved through, which is the same subset
       the follow row uses. A frame where the thumb held still is the page
       catching up, its gap is smaller, and letting it set the floor makes
       every other frame look behind: that is the second way this row found to
       count a scroller that was following exactly. */
    const stepped = moved.map((g, i) => { const a = sw.track[from + i] || [], b = sw.track[from + i + 1] || []; return b[0] !== a[0]; });
    const walk = gapAt.filter((g, i) => stepped[i]);
    const slop = walk.length ? Math.min(...walk) : 0;
    const felt = moved.map((g, i) => [g, i]).filter(([g, i]) => g > 25 && stepped[i] && gapAt[i] - slop > 1);
    row("swipe: frames dropped while the thumb moved", felt.length, BAR.dropped);
    /* Which frames, and how long: a runner that drops the same three every
       run is saying where the cost is, and the number alone cannot. And the
       long frames that cost the page nothing are worth a line too, because
       "none of them lost ground" is the sentence that stops somebody
       re-running a green check looking for a fault. */
    if (felt.length) console.log("       dropped: " + felt.map(([g, i]) => { const t = sw.track[from + i + 1] || []; return `frame ${i} (${Math.round(g)} ms, thumb ${t[0]}, page ${Math.round(t[1] || 0)}, ${Math.round(gapAt[i] - slop)} px behind)`; }).join(", "));
    const longOnes = moved.filter((g) => g > 25).length;
    if (longOnes > felt.length) console.log(`       ${longOnes - felt.length} long frame(s) the page rode out at the slop, ${slop} px, which is the runner and not the phone`);
    await paneOn("floor"); await p.waitForTimeout(800);
    await p.locator('.ar-tab[aria-label="Home"]').click(); await paneOn("home"); await p.waitForTimeout(800);
  } else {
    console.log("  --   swipe: not run in WebKit (no input channel to move a real thumb)");
    /* The swipe block ends on Home, and the ground row below taps Live Floor
       from there. WebKit skips the swipe, so it reached the ground row already
       on the floor: no travel, no paint, and the row read 0 for that reason
       (C108: the diagnostic showed the page at scrollLeft 390, the floor,
       before the tap). Go Home here too, so both engines tap from Home. */
    await p.locator('.ar-tab[aria-label="Home"]').click(); await paneOn("home"); await p.waitForTimeout(800);
  }
  // Home and Floor share the forest. Sample the real Phone opacity during the
  // Floor-to-Phone blend, using the layers' computed base colors for the
  // same per-frame channel-delta bar. Count style paints independently.
  await p.locator('.ar-tab[aria-label="Live Floor"]').click();
  await paneOn("floor");
  // The selected label can change before its horizontally scrolling pane
  // settles. Let the scroller finish painting before taking over with a drag.
  await p.waitForFunction(() => {
    const floor = document.querySelector('.ar-room[data-room="floor"] .sf-panes');
    return floor && !floor.classList.contains("sf-ramp")
      && Math.abs(floor.scrollLeft - floor.clientWidth) <= 1;
  });
  const washPaint = (fraction = null) => p.waitForFunction(expected => {
    const wash = document.querySelector(".sales-room-phone-wash");
    if (!wash) return null;
    const opacity = Number(getComputedStyle(wash).opacity);
    if (expected !== null) {
      const held = Math.abs(opacity - expected) < 0.02;
      const stayedHeld = held && wash.closest(".ar-stack")?.classList.contains("ar-dragging")
        && window.__feelHeldWash === expected;
      window.__feelHeldWash = held ? expected : null;
      if (!stayedHeld) return null;
    }
    const forest = wash.parentElement;
    const box = wash.getBoundingClientRect();
    return {
      opacity,
      timeMs: Math.round(performance.now()),
      layerWidths: [forest.getBoundingClientRect().width, box.width],
      layersVisible: [forest,wash].every(layer => {
        const style = getComputedStyle(layer);
        return style.visibility === "visible" && style.display !== "none"
          && style.backgroundImage.includes("forest-grain.webp") && style.backgroundImage.includes("linear-gradient");
      }) && box.width >= innerWidth - 1 && box.height >= innerHeight - 1,
    };
  }, fraction, { timeout: 5000 }).then(async handle => {
    try { return await handle.jsonValue(); }
    finally { await handle.dispose(); }
  });
  const forestPaint = await washPaint();
  // Hold two real paint positions so slow frame sampling cannot miss the blend.
  // The timed tab pass below still measures the existing per-frame bar.
  const stack = p.locator(".ar-stack");
  const viewportWidth = await p.evaluate(() => innerWidth);
  const dragStart = Math.round(viewportWidth * 0.8);
  await roomSettled(p);
  await p.waitForFunction(() => {
    const stack = document.querySelector(".ar-stack");
    const selected = document.querySelector('.ar-tab[aria-selected="true"]');
    return stack && !stack.classList.contains("x") && selected?.getAttribute("aria-label") === "Live Floor";
  });
  const drag = (type, x) => stack.evaluate((stack, {type,x}) => {
    const y = 170;
    if (type === "touchstart") {
      window.__feelHeldWash = null;
      window.__feelGroundTarget = document.elementFromPoint(x, y);
      window.__feelGroundTrace = [];
    }
    const target = window.__feelGroundTarget;
    if (!target || !stack.contains(target) || !target.closest('.ar-room[data-room="floor"]')) {
      throw new Error(`Floor touch target unavailable: ${target?.className || target?.tagName}`);
    }
    const overflow = [];
    for (let el = target; el; el = el.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(el).overflowX) && el.scrollWidth > el.clientWidth + 1) {
        overflow.push(el.getAttribute("class"));
      }
    }
    const read = stage => ({
      stage, at: Math.round(performance.now()), type,
      target: target.tagName, targetClass: target.getAttribute("class"),
      stack: stack.className, dragOffset: stack.style.getPropertyValue("--ar-drag"),
      selected: document.querySelector('.ar-tab[aria-selected="true"]')?.getAttribute("aria-label"),
      activeRooms: [...stack.querySelectorAll(".ar-room:not([hidden])")].map(el => el.dataset.room),
      indicator: document.querySelector(".ar-ind")?.style.transform,
      opacity: getComputedStyle(stack.querySelector(".sales-room-phone-wash")).opacity,
      overflow,
    });
    const event = new Event(type, { bubbles: true });
    const touch = { identifier: 0, target, clientX: x, clientY: y };
    Object.defineProperties(event, {
      touches: { value: type === "touchcancel" ? [] : [touch] },
      changedTouches: { value: [touch] },
    });
    const trace = window.__feelGroundTrace;
    target.addEventListener(type, () => trace.push(read("target")), {once:true});
    stack.addEventListener(type, () => trace.push(read("stack")), {once:true});
    target.dispatchEvent(event);
    // Keep the original touched element as the target for the held sequence.
    // A browser does not retarget a touch as its finger crosses the room.
    requestAnimationFrame(() => trace.push(read("frame")));
  }, {type,x});
  await drag("touchstart", dragStart);
  const heldPaints = [];
  for (const fraction of [0.25, 0.5]) {
    const distance = Math.round(viewportWidth * fraction);
    await drag("touchmove", dragStart - distance);
    try {
      heldPaints.push(await washPaint(distance / viewportWidth));
    } catch (error) {
      console.log("  ground held wash did not reach its expected opacity", JSON.stringify({
        fraction, forestPaint, heldPaints, observed: await washPaint(),
        trace: await p.evaluate(() => window.__feelGroundTrace),
      }));
      throw error;
    }
  }
  await drag("touchcancel", dragStart);
  await roomSettled(p);
  await p.waitForFunction(() => Number(getComputedStyle(document.querySelector(".sales-room-phone-wash")).opacity) === 0);
  // Start timing on the actual tap, not while the driver is still moving to
  // the button. A late tap can otherwise leave only the canceled drag in scope.
  await p.locator('.ar-tab[aria-label*="Phone"]').evaluate(button => {
    button.addEventListener("click", () => {
      window.__gnd = [];
      const ground = document.querySelector(".sales-room-ground");
      const wash = ground.querySelector(".sales-room-phone-wash");
      const rgb = el => getComputedStyle(el).backgroundColor.match(/[\d.]+/g).slice(0,3).map(Number);
      const forest = rgb(ground), phone = rgb(wash);
      const t0 = performance.now();
      const seen = { n: 0, at: t0 };
      const observer = new MutationObserver(() => { seen.n++; seen.at = performance.now(); });
      observer.observe(ground, { attributes: true, attributeFilter: ["style"] });
      const tick = () => {
        const at = performance.now() - t0;
        const opacity = Number(getComputedStyle(wash).opacity);
        const blended = forest.map((value,index) => Math.round(value + (phone[index] - value) * opacity));
        window.__gnd.push([at, ...blended, seen.n, seen.at, opacity]);
        if (at < 700) requestAnimationFrame(tick);
        else observer.disconnect();
      };
      requestAnimationFrame(tick);
    }, { capture: true, once: true });
  });
  await p.locator('.ar-tab[aria-label*="Phone"]').click();
  await p.waitForSelector(".ar-room[data-room=line] .v108-phone-line, .ar-room[data-room=line] .sfl-title, .ar-room[data-room=line] .mcf-home", { timeout: 30000 });
  await p.waitForTimeout(900);
  const phonePaint = await washPaint();
  await p.locator('.ar-tab[aria-label="Live Floor"]').click();
  await paneOn("floor");
  await p.waitForFunction(() => Number(getComputedStyle(document.querySelector(".sales-room-phone-wash")).opacity) === 0);
  const returnPaint = await washPaint();
  const gnd = await p.evaluate(() => window.__gnd || []);
  const progressing = forestPaint.opacity < heldPaints[0].opacity && heldPaints[0].opacity < heldPaints[1].opacity && heldPaints[1].opacity < phonePaint.opacity;
  const endpoints = forestPaint.opacity === 0 && phonePaint.opacity === 1 && returnPaint.opacity === 0;
  const visibleLayers = [forestPaint,...heldPaints,phonePaint,returnPaint].every(paint => paint.layersVisible);
  console.log("  ground wash measurements", JSON.stringify({
    forestPaint, heldPaints, phonePaint, returnPaint,
    timed: gnd.map(([at,,,,paints,,opacity]) => [Math.round(at), opacity, paints]),
  }));
  row("ground: missing wash progression, endpoints or visual layers", progressing && endpoints && visibleLayers ? 0 : 1, 0);
  /* Per frame of the blend, not per read: a loaded runner drops frames, and two
     samples 150 ms apart span a fifth of the blend, which read as a step on
     WebKit's first run of this row (46 against 24). A real step is a big change
     in one frame of the blend however long the read took; and a read that came
     a frame late against the app's paint is not one (C88). */
  /* Blind is not green: if the paint count never moved, every sample is skipped
     and the row would read 0. A tab's travel paints the ground on most frames of
     about 300 ms, so fewer than five paints means the count is not working. */
  const paints = gnd.length ? gnd[gnd.length - 1][4] - gnd[0][4] : 0;
  if (paints < 5 && WEBKIT) {
    /* Not measurable in WebKit on the runner, and not the app's fault (C108).
       Read in CI on 30 September: the page travels Home to the floor and the
       ground canvas is drawn on (72 draw calls in the window), but the runner's
       WebKit gives the page about 3 animation frames a second idle and about 13
       while it travels. A blend that moves a few points a frame cannot be read
       from 9 frames; the row would be reading the runner's frame rate. This row
       had read 0 and passed there since it was written, a measurement that
       never happened reported as a pass (found by C88's paint count). Said
       plainly rather than passed or failed, as the swipe row says it cannot
       run. (The paint counter also reads 0 there although the canvas is drawn
       on; not explained, and moot while the frames are this few.) */
    console.log(`  --   ground: not measured in WebKit: the runner gave ${gnd.length} frame(s) in the 700 ms watched (about 13 a second on a tab's travel), too few to read a blend of a few points a frame`);
  } else {
    const stepMax = paints >= 5 ? groundStep(gnd) : 999;
    if (paints < 5) console.log(`       the app painted the ground ${paints} time(s) while it was watched: the row is blind, so it fails rather than reads 0 (C88)`);
    row("ground: biggest change between two frames of the blend", stepMax, BAR.groundStep);
  }
  const toPhone = [], toFloor = [];
  for (let k = 0; k < 3; k++) {
    toPhone.push(await clickFelt('.ar-tab[aria-label*="Phone"]', { kind: "visible", sel: ".ar-room[data-room=line] .v108-phone-line .service-status h2" }));
    await p.waitForSelector(".ar-room[data-room=line] .v108-phone-line, .ar-room[data-room=line] .sfl-title, .ar-room[data-room=line] .mcf-home", { timeout: 30000 }); await p.waitForTimeout(900);
    toFloor.push(await clickFelt('.ar-tab[aria-label="Live Floor"]', { kind: "visible", sel: ROOM + " .sf-seg-btn" }));
    await p.waitForSelector(ROOM + " .sf-seg-btn", { timeout: 30000 }); await p.waitForTimeout(900);
  }
  row3("Floor to Phone tab", toPhone, BAR.tab);
  row3("Phone to Floor tab", toFloor, BAR.tab);
  await roomSettled(p);
  await p.waitForTimeout(800);

  /* two taps inside one round trip: the screen shows the second and stays, the
     server ends on it.

     Both halves used to be measured from out here, and both were wrong on a
     busy machine. The screen was sampled by asking the page forty times a
     second over the debugging channel — the one thing under load that cannot
     answer forty times a second — so on a loaded runner it returned two
     samples in three seconds and reported a tap it had simply not looked for.
     And the server was read on a fixed clock, 3.2 s after the taps, while a
     write here is a read AND a save: at a dealership's lag that is 1.8 s each
     and the second one had not landed yet. The check then called a slow
     server a lost tap. Twice in an afternoon it failed one runner and passed
     another on the same commit, which is the most expensive kind of check
     there is.

     Now the screen records itself, in the page, on its own frames, and the
     server is read until it stops moving. Neither change softens the bar:
     the trace must still show the second tap arriving and staying, and the
     server must still end on it. */
  const t0 = Date.now();
  await p.evaluate(() => {
    const on = () => { const b = [...document.querySelectorAll('.ar-room[data-room="floor"] .sf-seg-btn')].find((x) => /\bon\b/.test(x.className)); return b ? b.textContent.trim() : null; };
    window.__seg = [{ t: 0, v: on() }];
    const t = performance.now();
    const tick = () => {
      const v = on();
      if (v !== window.__seg[window.__seg.length - 1].v) window.__seg.push({ t: Math.round(performance.now() - t), v });
      window.__segRaf = requestAnimationFrame(tick);
    };
    window.__segRaf = requestAnimationFrame(tick);
  });
  await p.locator(ROOM + ' .sf-seg-btn:has-text("Lunch")').click({ force: true });
  await p.locator("dialog.v108-floor-action-confirm[open] .v108-floor-confirm-go").click(); await p.waitForTimeout(120);
  await p.locator(ROOM + ' .sf-seg-btn:has-text("Here")').click({ force: true });
  await p.waitForTimeout(1600);
  await p.evaluate(() => cancelAnimationFrame(window.__segRaf));
  const frames = await p.evaluate(() => window.__seg);
  const trace = frames.map((x) => x.v);
  /* Read until the row has been STILL for longer than one write takes.
     "Two reads the same" was not enough and it cost a day of chasing a bug
     that was never there. A write is a read and then a save, so at a
     dealership's lag each link of the chain is about 2 x LAG, and between two
     chained writes the row sits unchanged for that whole time. Two polls half
     a second apart both land in that gap, agree with each other, and the check
     calls a server mid-chain a finished one. At 900 ms of lag that happened on
     every single run: the screen was right, both taps were written in the
     right order, the row ended on the right status, and the check still said
     the floor had lost a tap.

     So stillness is measured against what a write actually costs. Nothing is
     settled until the row has not moved for 2 x LAG plus a margin. */
  const readMine = async () => {
    const d = (await (await fetch(`${MOCK}/rest/v1/floor_public?id=eq.${floor.id}&select=data`)).json())[0]?.data;
    return { d, st: ((d && d.line) || []).find((x) => x.id === floor.me.id)?.status || null };
  };
  const STILL = 2 * LAG + 600;                 // longer than one read-and-save
  let last = await readMine(), unchangedSince = Date.now();
  while (Date.now() - unchangedSince < STILL && Date.now() - t0 < 25000) {
    await p.waitForTimeout(300);
    const now = await readMine();
    if (now.st !== last.st) unchangedSince = Date.now();
    last = now;
  }
  const server = last.d;
  const mine = ((server && server.line) || []).find((x) => x.id === floor.me.id);
  const burstOk = trace[trace.length - 1] === "Here" && trace.indexOf("Lunch") >= 0 && trace.indexOf("Lunch") < trace.lastIndexOf("Here") && mine && mine.status === "waiting";
  row("two taps in one round trip: " + trace.join(" > ") + ", server " + (mine ? mine.status : "?"), burstOk ? 0 : 1, 0, burstOk);
  if (!burstOk) {
    /* Which side lost the tap: the row's history says what the server was
       asked, in order; the samples say what the screen showed, with times. */
    const hist = ((server && server.history) || []).slice(-4).map((h) => `${h.action}@${String(h.t).slice(11, 23)}`).join(", ");
    console.log("       server history: " + (hist || "(none)"));
    console.log("       screen frames:  " + frames.map((x) => `${x.v}@${x.t}ms`).join(", "));
    console.log("       burst took:     " + (Date.now() - t0) + " ms to settle");
    const errsNow = await p.evaluate(() => (window.__lpcErrs || []).slice(-3));
    if (errsNow.length) console.log("       page errors: " + errsNow.join(" | "));
  }

  /* FlyBy and T.O. are drawn only with a customer (18 September, B4), so the
     row puts me with one first, and back in line after, because the press
     below taps the segment, which is drawn only in line (B1). */
  await setMine("customer", 3); await p.getByRole("button",{name:"Flyby",exact:true}).waitFor({timeout:15000});
  const beforeTO = new Set((await myAssists()).map((a) => a.id));
  await p.getByRole("button",{name:"T.O.",exact:true}).click();
  await p.getByRole("button", { name: "Request T.O.", exact: true }).click();
  const toReceipt = p.locator('.fba-receipt[data-assist-kind="to"][data-assist-state="sent"]');
  await toReceipt.getByRole("status").filter({ hasText: "T.O. requested" }).waitFor();
  const toSurface = await toReceipt.evaluate(el => getComputedStyle(el).backgroundColor);
  await toReceipt.getByRole("button", { name: "Never mind", exact: true }).click();
  const toCancel = p.getByRole("dialog", { name: "Cancel T.O. request?" });
  await toCancel.getByRole("button", { name: "Keep request", exact: true }).press("Escape");
  await toReceipt.waitFor();
  await toReceipt.getByRole("button", { name: "Never mind", exact: true }).click();
  await toCancel.getByRole("button", { name: "Cancel request", exact: true }).click();
  await toReceipt.waitFor({ state: "detached" });
  await cancelLanded(beforeTO, 8 * LAG + 5000);

  /* a FlyBy sent is a chip at once, and taken back at once */
  await p.getByRole("button",{name:"Flyby",exact:true}).click(); await p.getByRole("dialog",{name:"Ask for a Flyby",exact:true}).waitFor();
  const before = new Set((await myAssists()).map((a) => a.id));
  await p.locator('.fba-go:has-text("Request Flyby")').click(); t = Date.now(); await p.waitForSelector(".fba-chip", { timeout: 5000 }); row("FlyBy sent to chip", ms(t), BAR.chip);
  const flyReceipt = p.locator('.fba-receipt[data-assist-kind="fly"][data-assist-state="sent"]');
  await flyReceipt.getByRole("status").filter({ hasText: "FlyBy requested" }).waitFor();
  const flySurface = await flyReceipt.evaluate(el => getComputedStyle(el).backgroundColor);
  if (toSurface === flySurface) throw new Error("FlyBy and T.O. pending receipts must use distinct colors");
  await p.waitForTimeout(300);
  await p.locator(".fba-x").click();
  const flyCancel = p.getByRole("dialog", { name: "Cancel FlyBy request?" });
  await flyCancel.getByRole("button", { name: "Keep request", exact: true }).click();
  await p.waitForSelector(".fba-chip");
  await p.locator(".fba-x").click();
  await flyCancel.getByRole("button", { name: "Cancel request", exact: true }).click();
  t = Date.now(); await p.waitForSelector(".fba-chip", { state: "detached", timeout: 5000 });
  row("Confirm cancel to chip gone", ms(t), BAR.chip);
  /* The chip goes at once, but the send and the cancel are still on their way
     to the server as two read-then-writes, the last landing about four LAGs
     after the send. setMine has no lag, so written now it lands between one of
     those reads and its write, the page writes "customer" back over it, and the
     button stays for good. That was C87: the server itself read "customer"
     when the wait gave up. So wait for the cancel to be on the server, which is
     the page's last write here, and only then change the status. */
  await cancelLanded(before, 8 * LAG + 5000);
  await setMine("waiting", null); await p.getByRole("button",{name:"Flyby",exact:true}).waitFor({state:"detached",timeout:15000});
  await p.waitForTimeout(600);

  /* the press: held, the segment has given by the bar; let go, it is back; one
     tick at touch-down and nothing on the click. The segment already chosen,
     so the click changes nothing and no pattern plays for a change of state. */
  /* The burst's own echo buzzes when the server's answer lands, and at a
     dealership's lag that can be seconds after the taps. Zeroing the log
     before the phone has finished feeling the last tap put somebody else's
     buzz in this measurement. Wait for quiet first. */
  await p.evaluate(() => new Promise((done) => {
    let n = (window.__vib || []).length, still = 0;
    const t = setInterval(() => {
      const m = window.__vib.length;
      if (m === n) { if (++still >= 3) { clearInterval(t); done(); } } else { n = m; still = 0; }
    }, 200);
    setTimeout(() => { clearInterval(t); done(); }, 6000);
  }));
  /* The press is driven as pointer events dispatched in the page, with the
     pointer type a finger has, rather than through Chromium's debugging
     channel: that channel does not exist in WebKit, and the first WebKit run
     (18 September) died here. The app's press lives on window-level pointer
     listeners, so this reaches exactly the code a finger reaches; what it
     does not exercise is the browser's own hit-testing, which is not what
     the two rows below measure. */
  const seg = (label) => `[...document.querySelectorAll('.ar-room[data-room="floor"] .sf-seg-btn')].find((b) => b.textContent.includes("${label}"))`;
  const box = await p.evaluate(`(() => { const r = ${seg("Here")}.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  const finger = (type) => p.evaluate(([type, at]) => {
    const el = document.elementFromPoint(at.x, at.y) || document.body;
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerType: "touch", pointerId: 1, isPrimary: true, button: 0, clientX: at.x, clientY: at.y }));
    return true;
  }, [type, box]);
  await p.evaluate(() => { window.__vib.length = 0; });
  await finger("pointerdown");
  await p.waitForTimeout(BAR.press);
  const held = await p.evaluate(`getComputedStyle(${seg("Here")}).scale`);
  await finger("pointerup");
  await p.waitForTimeout(500);
  const back = await p.evaluate(`getComputedStyle(${seg("Here")}).scale`);
  const vib = await p.evaluate(() => window.__vib);
  const heldOk = held !== "none" && Number(held) <= 0.97, backOk = back === "none" || Number(back) === 1;
  row(`press: held scale ${held}, released ${back}`, heldOk && backOk ? 0 : 1, 0, heldOk && backOk);
  const tickOk = vib.length === 1 && vib[0] === 6;
  row(`press: one tick at touch-down (${JSON.stringify(vib)})`, tickOk ? 0 : 1, 0, tickOk);

  /* X5: repeat sign-in deliberately plays the whole arrival. Seed an older
     version's daily mark so this catches reintroducing the shortcut. */
  await settleBeforeReload();
  await p.evaluate(() => {
    localStorage.setItem("lpc:jump:day", new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date()));
    for (const k of Object.keys(localStorage)) if (k === "lpc-auth" || /^sb-.*-auth-token$/.test(k)) localStorage.removeItem(k);
  });
  await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(2400);
  console.log(`  repeat full sign-in to the floor  ${await signIn()} ms  (the jump; by design)`);

  /* Keep the speed bar for the short path that still exists, not for the
     full animation Jorge explicitly asked to replay. */
  await settleBeforeReload();
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (k === "lpc-auth" || /^sb-.*-auth-token$/.test(k)) localStorage.removeItem(k); });
  await p.reload({ waitUntil: "domcontentloaded" }); await p.waitForTimeout(2400);
  row("reduced-motion return sign-in to floor", await signIn(false), BAR.returnSignIn);

  const bad = rows.filter((r) => !r.ok);
  if (bad.length || errs.length) { console.log(`feel: ${bad.length} over the bar${errs.length ? ", and page errors" : ""}`); process.exitCode = 1; }
  else console.log("feel: all under the bar");
  if (bad.length || errs.length) await captureFailure?.(new Error(`feel: ${bad.length} over the bar, ${errs.length} page errors`));
  /* Printed on every run, not only a bad one. A crash is only readable
     against what a run normally costs, and the only place that number can
     come from is the runs that did not crash. C83. */
  const m = machine && machine.line();
  if (m) console.log("feel: the machine: " + m);
  } catch (error) {
    await captureFailure?.(error);
    throw error;
  } finally {
    // A sign-in timeout used to skip the only page-error report.
    if (errs.length) console.log("  page errors: " + errs.join(" | "));
  }
}
main().catch((e) => {
  const why = e && e.lostBrowser;
  if (!why) { console.error("feel:", e && e.message ? e.message : e); process.exitCode = 1; return; }
  /* Exit 3 rather than 1, and the job stays red either way. The number is for
     the workflow, which says which of the two happened on the pull request;
     the sentences are for whoever opens the log at seven in the morning. */
  console.log(`  --   ${measured} row(s) measured before the browser went; the rest never ran`);
  console.log(`feel: the browser was lost, ${why}. Nothing here says the phone got worse, because nothing here measured it.`);
  /* After the sentence, not before it: what happened first, then what the
     machine looked like when it did. */
  const m = machine && machine.line();
  if (m) console.log("feel: the machine when it went: " + m);
  console.log("feel: that is C83. Run it again, and if it keeps happening say so with the evidence rather than loosening the check.");
  process.exitCode = 3;
}).finally(() => { if (mockProc) mockProc.kill(); });
