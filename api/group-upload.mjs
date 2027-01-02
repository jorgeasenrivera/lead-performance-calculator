/**
 * Vercel serverless function: /api/group-upload
 * -------------------------------------------------------------------------
 * The Appointment and Video reports for every store, from one person, at once.
 *
 * GET                                           what has been uploaded lately
 * POST { action: "file", files: [{ name, text }], month?, confirm? }
 *   → 200 filed, with a line per store
 *   → 200 { plan } nothing written: `plan.errors` stop it, `plan.warnings`
 *     need confirm. An answer rather than a failure, because the files were read
 * POST { action: "undo", id }                   take the newest upload back out
 *
 * Group admins only, read from their own profile on the server. It writes with
 * the service role because it touches every store, which is why it takes two
 * report types and nothing else.
 *
 * Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import Papa from "papaparse";
import { supabaseUrl, serviceKey, envGap } from "./_env.mjs";
import { serverFault } from "./_report.mjs";
import { storeKey } from "./_store-keys.mjs";
import { filing } from "./ingest.mjs";
import { GROUP_KEY, GROUP_LABEL, groupUndoKey, readGroupFile, planGroup, storeEntries, ownUploads, changesBetween, undoChanges, withTypes, withUpload } from "./_group-upload.mjs";

const MAX_FILE = 2 * 1024 * 1024;
const CONFIG = "lpc:config:v2";
const line = (type, by, file, at) => ({ id: randomUUID().slice(0, 8), t: at, type, label: type === "group-undo" ? "Group upload undone" : GROUP_LABEL[type],
  file, count: 0, skipped: 0, by, snapT: null, day: null });

/* A few stores at a time: one after another is slow enough to lose the
   person, and all at once is a dozen rewrites of the biggest rows we have. */
async function each(list, fn, wide = 4) {
  const out = new Array(list.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(wide, list.length) }, async () => { while (i < list.length) { const n = i++; out[n] = await fn(list[n]); } }));
  return out;
}

export async function handle(req, res, deps) {
  const who = await deps.caller(req);
  if (!who) return res.status(401).json({ error: "Sign in first." });
  if (!who.admin) return res.status(403).json({ error: "Only a group admin can upload for every store." });
  const { get, put, swap, board, today, now = () => new Date().toISOString(), id = randomUUID } = deps;
  const row = (await get(GROUP_KEY)) || { uploads: [] };
  if (req.method === "GET") return res.status(200).json({ uploads: row.uploads });
  if (req.method !== "POST") return res.status(405).json({ error: "GET or POST" });
  let body;
  try { body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {}); } catch (e) { return res.status(400).json({ error: "That request was not readable." }); }
  const by = `Group upload · ${who.name}`;

  if (body.action === "undo") {
    /* Newest first and one at a time. An older one sits under figures a later
       upload already replaced, so there is nothing of it left to take out. */
    const last = row.uploads.find((u) => !u.undone);
    if (!last || last.id !== body.id) return res.status(409).json({ error: "Only the newest upload can be undone." });
    const saved = await get(groupUndoKey(last.id));
    if (!saved) return res.status(409).json({ error: "There is no record of what this upload changed, so it can't be undone. Upload the right files instead." });
    const done = await each(Object.entries(saved.stores), async ([sid, changes]) => {
      let put_ = 0, kept = 0, after = null;
      try {
        const r = await swap(storeKey(sid), (cur) => {
          const u = undoChanges(cur, changes, ownUploads(cur, last.at));
          put_ = u.put; kept = u.kept; after = u.next;
          after.importLog = [{ ...line("group-undo", by, last.files.join(", "), now()), group: last.id }, ...(after.importLog || [])].slice(0, 200);
          return after;
        });
        if (!r.ok) return { id: sid, ok: false, why: r.why };
      } catch (e) { return { id: sid, ok: false, why: String(e.message || e) }; }
      if (last.month === today().slice(0, 7)) await board(sid, after).catch((e) => console.error("group-upload: board", sid, e));
      return { id: sid, ok: true, put: put_, kept };
    });
    const failed = done.filter((d) => !d.ok);
    // Half undone stays on the list, so it can be tried again.
    if (!failed.length) await put(GROUP_KEY, withUploadUndone(row, last.id, { at: now(), by: who.name }));
    return res.status(failed.length ? 502 : 200).json({ ok: !failed.length, stores: done,
      ...(failed.length ? { error: `${failed.length} of ${done.length} stores could not be put back. Try again.` } : {}) });
  }

  if (body.action !== "file") return res.status(400).json({ error: "Nothing to do." });
  const files = Array.isArray(body.files) ? body.files : [];
  if (!files.length || files.length > 4) return res.status(400).json({ error: "Choose the Appointment and Video files." });
  if (files.some((f) => typeof f?.text !== "string" || typeof f?.name !== "string" || f.text.length > MAX_FILE)) return res.status(400).json({ error: "One of those files could not be read." });
  const month = /^20\d{2}-(0[1-9]|1[0-2])$/.test(body.month || "") ? body.month : null;

  const cfg = await get(CONFIG);
  const stores = (cfg?.stores || []).filter((s) => s && s.id && s.name);
  const people = new Map(await each(stores, async (s) => [s.id, ((await get(storeKey(s.id)))?.roster || []).length], 6));
  const read = files.map((f) => {
    const { data, errors } = Papa.parse(f.text.replace(/^\ufeff/, ""), { skipEmptyLines: true });
    return errors.length ? { error: `${f.name}: the file is damaged. Export it again.` } : readGroupFile(data, f.name);
  });
  const plan = planGroup(read, { stores, setUp: (sid) => people.get(sid) > 0, today: today(), month, recent: row.uploads });
  if (plan.errors.length || (plan.warnings.length && body.confirm !== true)) return res.status(200).json({ ok: false, plan: brief(plan) });

  const at = now(), uploadId = id();
  const undo = {};
  const day = plan.through;
  const lines = await each(plan.stores, async (s) => {
    if (s.status !== "ready" && s.status !== "partial") return { id: s.id, name: s.name, status: s.status };
    let changes = [], results = [], held = [], newer = [], after = null;
    try {
      const r = await swap(storeKey(s.id), (cur) => {
        /* A store that uploaded its own after this file was exported has the
           newer figures. An export from yesterday must not take them back. */
        newer = plan.month === plan.day.slice(0, 7) ? ownUploads(cur, plan.day) : [];
        const entries = storeEntries(s, cur, plan.types).filter((e) => !newer.includes(e.type));
        const out = filing.applyToStore(cur, entries, by, day);
        after = out.next; results = out.results;
        /* The store's own rate is the Total row. The people are theirs. */
        const M = after.months[plan.month];
        for (const [type, f] of Object.entries(s.files)) if (!newer.includes(type)) for (const [metric, t] of Object.entries(f.totals)) if (t.of > 0) {
          M.videoTotals = { ...M.videoTotals, [metric]: { ...t, from: plan.month + "-01", through: day, group: plan.day } };
        }
        // Its undo lives here, not in the store's one restore point.
        after.importLog = (after.importLog || []).map((e, i) => (i < entries.length ? { ...e, label: GROUP_LABEL[e.type] || e.label, snapT: null, group: uploadId, month: plan.month } : e));
        const before = new Set(Object.keys(cur.pendingPeople || {}));
        held = Object.entries(after.pendingPeople || {}).filter(([k]) => !before.has(k)).map(([, v]) => v.name);
        changes = withTypes(changesBetween(cur, after, plan.month), entries);
        return after;
      });
      if (!r.ok) return { id: s.id, name: s.name, status: "failed", why: r.why };
    } catch (e) {
      console.error("group-upload:", s.id, e);
      return { id: s.id, name: s.name, status: "failed", why: String(e.message || e) };
    }
    undo[s.id] = changes;
    /* The TV's row is only ever the running month. */
    if (plan.month === today().slice(0, 7)) await board(s.id, after).catch((e) => console.error("group-upload: board", s.id, e));
    const n = (type) => results.find((x) => x.type === type)?.count ?? null;
    return { id: s.id, name: s.name, status: s.status, quiet: s.quiet, gone: s.gone, newer, appointment: n("appointment"), video: n("video"), held };
  });
  /* The stores are already filed by here. Losing the undo record costs the undo
     and nothing else, and the list still has to say the upload happened. */
  let undoable = true;
  try { await put(groupUndoKey(uploadId), { id: uploadId, stores: undo }); } catch (e) { undoable = false; console.error("group-upload: undo record", e); }
  const upload = { id: uploadId, at, by: who.name, month: plan.month, exported: plan.day, through: day, types: plan.types,
    files: Object.values(plan.types).map((t) => t.name), stores: lines, unknown: plan.unknown, undoable };
  await put(GROUP_KEY, withUpload(row, upload));
  return res.status(200).json({ ok: !lines.some((l) => l.status === "failed"), upload });
}

const withUploadUndone = (row, id, undone) => ({ uploads: row.uploads.map((u) => (u.id === id ? { ...u, undone } : u)) });
/* The plan without the rows, which the browser sent and doesn't need back. */
const brief = (p) => ({ errors: p.errors, warnings: p.warnings, month: p.month, day: p.day, unknown: p.unknown,
  stores: p.stores.map((s) => ({ id: s.id, name: s.name, status: s.status, problem: s.problem || undefined })) });

async function caller(req) {
  const auth = String((req.headers && req.headers.authorization) || "");
  const jwt = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!jwt) return null;
  const db = createClient(supabaseUrl(), serviceKey(), { auth: { persistSession: false } });
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data?.user) return null;
  const { data: prof } = await db.from("profiles").select("role, active, name").eq("id", data.user.id).maybeSingle();
  return { admin: !!prof && prof.active === true && prof.role === "admin", name: (prof && prof.name) || "Admin" };
}

export default async function handler(req, res) {
  const gap = envGap();
  if (gap) return res.status(500).json({ error: gap });
  try {
    return await handle(req, res, { caller, get: filing.sbGet, put: filing.sbPut, swap: filing.sbSwap, board: filing.refreshBoardRow, today: filing.todayET });
  } catch (e) {
    console.error("group-upload:", e);
    await serverFault("group-upload", e);
    return res.status(500).json({ error: "The upload could not finish. Check the stores before trying again." });
  }
}
