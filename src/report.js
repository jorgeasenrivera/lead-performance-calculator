/* The page's reporter: what went wrong on this phone, sent to /api/client-error.
   -------------------------------------------------------------------------
   Installed once before React starts. It listens for uncaught errors and
   unhandled rejections, and the app calls report() itself for a screen that
   failed to render, a write the server refused, or a server answer of 500.

   It is deliberately small and careful: the same fault is sent once a minute
   at most, a page sends at most twenty reports in its life, nothing is sent
   in development (it goes to the console instead), and a failure to send is
   swallowed. A reporter that can itself throw would be the loudest bug in the
   app. The build stamp, the store, the person and the screen ride along so a
   row can be placed without asking anybody. */
/* global __APP_VERSION__ */
const ENDPOINT = "/api/client-error";
const MAX_PER_PAGE = 20;
const REPEAT_MS = 60000;
let ctx = {};
let sent = 0;
const lastAt = new Map();

/* Who and where, as the app learns it: { store, person, screen }. */
export function setReportContext(patch) { ctx = { ...ctx, ...patch }; }

function deviceId() {
  try { if (window.__lpcNative && window.__lpcNative.deviceId) return String(window.__lpcNative.deviceId); } catch (e) {}
  try {
    let id = localStorage.getItem("lpc:rid");
    if (!id) { id = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10); localStorage.setItem("lpc:rid", id); }
    return id;
  } catch (e) { return null; }
}
function token() {
  try { const s = JSON.parse(localStorage.getItem("lpc-auth") || "null"); return s && s.access_token ? s.access_token : null; } catch (e) { return null; }
}
const build = () => { try { return typeof __APP_VERSION__ !== "undefined" ? String(__APP_VERSION__) : null; } catch (e) { return null; } };

/* Noise that is not a fault of ours: a script from another origin the browser
   will not describe, and the layout observer's "loop completed" notice. */
function ignorable(message) {
  const m = String(message || "");
  return m === "Script error." || /ResizeObserver loop/.test(m) || m === "";
}

/* A dynamic import failing to fetch its module is always a stale hashed chunk
   a deploy has already retired, never a bug worth showing anybody: React's
   own lazy() caches the rejection, so a "Try again" only throws the same
   error again, and only a reload actually picks up the build that is live
   now. BoardBoundary reloads for itself when this surfaces inside a render;
   RoomBoundary did not until C107, and now reloads through here. This also
   catches what neither can, the same failure escaping
   as a bare window error or an unhandled rejection with no boundary above it
   (app_errors row a125a843d54a9ae2, kind "error", url "/", no board param,
   so nothing in the render tree ever got a chance to catch it). Vite's
   "Unable to preload CSS for /assets/Manager-<hash>.css" is the same retired
   file, only the stylesheet half (rows 49f045e6c49f1f19 and a24976df1b05cf75,
   screen perf). One reload,
   guarded by its own cooldown flag so a genuine repeat does not loop the
   page: see BoardBoundary's comment on why a flag alone is not enough. */
const STALE_CHUNK_RE = /dynamically imported module|importing a module script failed|unable to preload css/i;
const STALE_CHUNK_KEY = "lpcf:chunk-reloaded";
const STALE_CHUNK_COOLDOWN_MS = 60000;
function healStaleChunk(kind, message, extra) {
  /* A "render" is a boundary's catch, and two of them exist. BoardBoundary (the
     TV, screen "board") reloads for itself, with a cooldown that schedules its
     own retry, so it is left to do that. RoomBoundary (everything else) only
     drew the snag card, whose Try again asks for the same retired file: 7 of
     the 16 stale-chunk rows in the feed on 28 to 30 September were that card,
     a manager stuck until they closed the tab (C107). Those reload here. */
  if (kind !== "error" && kind !== "rejection" && !(kind === "render" && !(extra && extra.screen === "board"))) return;
  if (!STALE_CHUNK_RE.test(message)) return;
  try {
    const since = Date.now() - Number(sessionStorage.getItem(STALE_CHUNK_KEY) || 0);
    if (since < STALE_CHUNK_COOLDOWN_MS) return;
    sessionStorage.setItem(STALE_CHUNK_KEY, String(Date.now()));
    window.location.reload();
  } catch (e) {}
}

export function report(kind, err, extra) {
  try {
    const message = err && err.message ? String(err.message) : String(err == null ? "unknown" : err);
    if (ignorable(message)) return;
    healStaleChunk(kind, message, extra);
    const key = kind + "|" + message.slice(0, 120);
    const now = Date.now();
    if (lastAt.has(key) && now - lastAt.get(key) < REPEAT_MS) return;
    if (sent >= MAX_PER_PAGE) return;
    lastAt.set(key, now); sent++;
    const body = {
      kind, message: message.slice(0, 500), stack: err && err.stack ? String(err.stack).slice(0, 4000) : null,
      url: (location.pathname + location.search).slice(0, 300), build: build(),
      store: ctx.store || null, person_id: ctx.person || null, device_id: deviceId(),
      ua: navigator.userAgent.slice(0, 300), screen: ctx.screen || null,
      extra: extra || null,
    };
    if (import.meta.env && import.meta.env.DEV) { console.warn("[report]", kind, message, extra || ""); return; }
    const t = token();
    const headers = { "Content-Type": "application/json" };
    if (t) headers.Authorization = "Bearer " + t;
    try { if (window.ReactNativeWebView) headers["x-sage-source"] = "shell"; } catch (e) {}
    fetch(ENDPOINT, { method: "POST", headers, body: JSON.stringify(body), keepalive: true }).catch(() => {});
  } catch (e) { /* never a second fault */ }
}

/* How fast the phone felt, measured on the phone: the web vitals, sent to
   /api/vitals with the same labels as an error. INP is the smoothness work
   as one number (the slowest tap on the page); LCP is how long the first
   screen took; CLS is whether anything jumped. A page sends at most a dozen,
   and a report that cannot be sent is dropped, never retried. */
const VITALS_ENDPOINT = "/api/vitals";
const MAX_VITALS = 12;
let vitalsSent = 0;
export function reportVital(m) {
  try {
    if (!m || typeof m.value !== "number" || vitalsSent >= MAX_VITALS) return;
    vitalsSent++;
    const a = m.attribution || {};
    const body = {
      name: m.name, value: Math.round(m.value * 1000) / 1000, rating: m.rating || null, nav: m.navigationType || null,
      target: a.interactionTarget || a.element || a.largestShiftTarget || null,
      interaction: a.interactionType || null,
      url: (location.pathname + location.search).slice(0, 300), build: build(),
      store: ctx.store || null, person_id: ctx.person || null, device_id: deviceId(),
      ua: navigator.userAgent.slice(0, 300), screen: ctx.screen || null,
      shell: (() => { try { return !!window.ReactNativeWebView; } catch (e) { return false; } })(),
    };
    if (import.meta.env && import.meta.env.DEV) { console.info("[vital]", m.name, body.value, m.rating || "", body.target || ""); return; }
    const json = JSON.stringify(body);
    /* Vitals land as the page goes away; a beacon survives that, a fetch may not. */
    if (navigator.sendBeacon && navigator.sendBeacon(VITALS_ENDPOINT, new Blob([json], { type: "application/json" }))) return;
    fetch(VITALS_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: json, keepalive: true }).catch(() => {});
  } catch (e) { /* never a fault */ }
}

export function installReporter() {
  if (typeof window === "undefined" || window.__sageReporter) return;
  window.__sageReporter = true;
  window.addEventListener("error", (e) => {
    if (e && e.target && e.target !== window && !(e.error)) return;   // a resource that failed to load, not code
    report("error", (e && e.error) || (e && e.message) || "error", e && e.filename ? { at: e.filename + ":" + e.lineno } : null);
  });
  window.addEventListener("unhandledrejection", (e) => { report("rejection", (e && e.reason) || "rejected"); });
}
