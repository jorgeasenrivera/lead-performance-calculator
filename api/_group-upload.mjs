/**
 * One upload for every store.
 * -------------------------------------------------------------------------
 * DriveCentric's custom reports put every store in one file: a Store column, a
 * User column, and for each store a row whose User is "Total". So the two
 * month-to-date reports managers used to pull store by store, Appointment and
 * Video, can come from one person once a day.
 *
 * This file only reads and plans. It cuts the group file into one piece per
 * store, in the same shape as the single-store export, so the reader and the
 * merge the emailed reports already use do the filing. A second copy of either
 * is the mistake this codebase has paid for most.
 *
 * ---- the Total row is the store's figure, not the sum of its people ----
 * A shared deal is credited to everybody on it, so a store's people add up to
 * more than the store had. The store's rings read the Total row; the people read
 * their own.
 *
 * Nothing here touches a network or a database.
 */
import { norm, toNum, detectReportType, matchStoreByName, parseReport } from "./_report-parsers.mjs";
import { isDeepStrictEqual } from "./_value-equality.mjs";

export const GROUP_KEY = "lpc:group-upload:v1";
export const groupUndoKey = (id) => `lpc:group-upload:${id}:undo`;
export const GROUP_TYPES = ["appointment", "video"];
export const GROUP_LABEL = { appointment: "Appointment", video: "Video" };
const KEEP = 20;   // uploads remembered; older ones are history the stores' own logs still hold

const validDay = (d) => {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(d || "")) return false;
  const t = new Date(d + "T00:00:00Z");
  return Number.isFinite(t.valueOf()) && t.toISOString().slice(0, 10) === d;
};
const lastDayOf = (month) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).toISOString().slice(0, 10);
export const monthBefore = (month) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);

/* The day the file was exported, which is the only date DriveCentric prints on
   it: "Custom-Video Report - Users 2027-01-02 (1).csv". */
export function exportDay(name) {
  const dates = String(name || "").match(/20\d{2}-\d{2}-\d{2}/g) || [];
  return dates.length === 1 && validDay(dates[0]) ? dates[0] : null;
}

/* A count is a whole number or the row is not the report we think it is. */
const count = (v) => {
  const s = String(v ?? "").trim().replaceAll(",", "");
  return /^\d+$/.test(s) ? Number(s) : null;
};

/* The column with this name inside this section. Both reports repeat a label
   under every section, so a label alone names the wrong column three times in
   four. */
function at(rows, section, label) {
  const band = rows[0].map((c) => norm(c)), head = rows[1].map((c) => norm(c));
  const start = band.indexOf(section);
  if (start < 0) return -1;
  const next = band.findIndex((c, i) => i > start && c);
  const i = head.indexOf(label, start);
  return i >= start && i < (next < 0 ? head.length : next) ? i : -1;
}

const PAIRS = {
  appointment: { apptVideoDayPct: ["appt data", "total scheduled", "appt video", "video day of appt"] },
  video: {
    bhVideoPct: ["bh lead", "opps", "bh lead", "personalized video"],
    engagedVideoPct: ["engaged", "opps", "engaged", "personalized video"],
  },
};

/**
 * Read one file. Returns { error } in words the person uploading can act on, or
 * { type, day, stores: [{ name, rows, totals, apptOpps }] }, rows being a
 * single-store export for that store.
 */
export function readGroupFile(rows, name) {
  const head = (rows?.[1] || []).map((c) => norm(c));
  const where = `${name}: `;
  if (head[0] !== "store" || head[1] !== "user") {
    const type = detectReportType(rows || [], name);
    if (head[0] === "store" && GROUP_TYPES.includes(type)) return { error: where + "this is the Store version. Sage needs the Users version, which already has the store totals in it." };
    if (GROUP_TYPES.includes(type)) return { error: where + "this report covers one store and doesn't say which. Pull the custom report with every store in it." };
    return { error: where + "this isn't the group Appointment or Video report." };
  }
  // The same rows without the Store column are a single-store export.
  const cut = (row) => row.slice(1);
  const top = [cut(rows[0]), cut(rows[1])];
  const type = detectReportType(top, name);
  if (!GROUP_TYPES.includes(type)) return { error: where + "this isn't the group Appointment or Video report." };
  const day = exportDay(name);
  if (!day) return { error: where + "the file name has no export date. Use the name DriveCentric gave it." };

  const cols = {};
  for (const [metric, [s1, l1, s2, l2]] of Object.entries(PAIRS[type])) {
    cols[metric] = [at(top, s2, l2), at(top, s1, l1)];
    if (cols[metric].some((i) => i < 0)) return { error: where + "a column Sage needs is missing. Was the report changed in DriveCentric?" };
  }
  const apptCol = type === "video" ? at(top, "appointment", "opps") : -1;

  const byStore = new Map();
  for (const row of rows.slice(2)) {
    const store = String(row[0] || "").trim(), user = String(row[1] || "").trim();
    if (!store || !user || norm(store) === "total") continue;
    if (!byStore.has(norm(store))) byStore.set(norm(store), { name: store, people: [], total: null, bad: "" });
    const s = byStore.get(norm(store));
    if (norm(user) === "total") { if (s.total) s.bad = "two Total rows"; s.total = cut(row); continue; }
    if (s.people.some((p) => norm(p[0]) === norm(user))) s.bad = `${user} is listed twice`;
    s.people.push(cut(row));
  }
  if (!byStore.size) return { error: where + "there are no stores in this file." };

  const stores = [];
  for (const s of byStore.values()) {
    if (!s.total && !s.bad) s.bad = "no Total row";
    const totals = {};
    if (!s.bad) for (const [metric, [videosAt, ofAt]] of Object.entries(cols)) {
      const videos = count(s.total[videosAt]), of = count(s.total[ofAt]);
      if (videos === null || of === null || videos > of) s.bad = "the Total row doesn't add up";
      else totals[metric] = { videos, of };
    }
    stores.push({ name: s.name, rows: [...top, ...s.people], people: s.people.length, totals,
      apptOpps: apptCol >= 0 && s.total ? count(s.total[apptCol]) : null, bad: s.bad });
  }
  return { type, day, name, stores };
}

const groupSum = (file) => file.stores.reduce((n, s) => n + Object.values(s.totals).reduce((m, t) => m + t.of, 0), 0);

/**
 * What these files would do, store by store, before anything is written.
 *
 * `stores` is Sage's own list and `setUp(id)` says whether a store has anybody
 * on it yet. An empty store takes every name a report offers it, which is right
 * for a store's own first report and wrong for a group file, so those wait.
 *
 *   errors     nothing can be filed
 *   warnings   it can, once somebody has said so: these are the two ways a good
 *              file goes wrong, the wrong date range and last month's range
 */
export function planGroup(files, { stores, setUp, today, month, recent = [] }) {
  const errors = [], warnings = [];
  const read = [];
  for (const f of files) {
    if (f.error) { errors.push(f.error); continue; }
    if (read.some((r) => r.type === f.type)) errors.push(`There are two ${GROUP_LABEL[f.type]} files. Keep the newest one.`);
    else read.push(f);
  }
  const days = [...new Set(read.map((f) => f.day))];
  if (days.length > 1) errors.push("The two files were exported on different days. Pull both again.");
  const day = days[0] || null;
  if (day && day > today) errors.push("The export date is in the future.");

  const into = month || (day ? day.slice(0, 7) : null);
  // Last month can still be filed on the first days of a new one. Nothing older.
  if (day && into !== day.slice(0, 7) && into !== monthBefore(day.slice(0, 7))) errors.push("These files can only go into the month they were exported in, or the one before.");
  const through = day && into ? (into === day.slice(0, 7) ? day : lastDayOf(into)) : null;

  const standing = recent.filter((u) => !u.undone);
  for (const f of read) {
    const had = (u) => u.types?.[f.type];
    const last = standing.find((u) => u.month === into && had(u));
    if (last && last.exported > day) errors.push(`A newer ${GROUP_LABEL[f.type]} report from ${last.exported} is already in.`);
    const sum = groupSum(f);
    /* Month to date only grows. A total that fell means a shorter date range. */
    if (last && sum < had(last).sum * 0.95) warnings.push(`The ${GROUP_LABEL[f.type]} totals are lower than your last upload. Check that the report runs from the 1st.`);
    const prior = standing.find((u) => u.month === monthBefore(into || "2000-01") && had(u));
    if (prior && Number(day?.slice(8)) <= 5 && into === day.slice(0, 7) && sum > had(prior).sum * 0.5) warnings.push(`The ${GROUP_LABEL[f.type]} totals look like a full month. Check that the report isn't still on last month.`);
  }

  const out = new Map(), unknown = new Set();
  for (const f of read) for (const s of f.stores) {
    const hit = matchStoreByName(stores, s.name);
    /* Exact only. A near match is good enough to route one store's own email and
       not to hand one store's people to another inside a file of sixteen. */
    if (!hit || hit.quality !== "exact") { unknown.add(s.name); continue; }
    const id = hit.store.id;
    if (!out.has(id)) out.set(id, { id, name: hit.store.name, files: {}, apptOpps: null, problem: "" });
    const row = out.get(id);
    row.files[f.type] = s;
    if (s.apptOpps != null) row.apptOpps = s.apptOpps;
    if (s.bad) row.problem = `${GROUP_LABEL[f.type]}: ${s.bad}`;
  }
  const have = new Set(read.map((f) => f.type));
  const rows = (stores || []).map((st) => {
    const r = out.get(st.id);
    const up = setUp(st.id);
    if (!up) return { id: st.id, name: st.name, status: "setup", inFile: !!r };
    if (!r) return { id: st.id, name: st.name, status: "missing" };
    if (r.problem) return { ...r, status: "problem" };
    /* DriveCentric leaves a store out of the Appointment report until it has an
       appointment. The Video report says whether that is what happened. */
    const quiet = have.has("appointment") && !r.files.appointment && r.apptOpps === 0;
    const gone = [...have].filter((t) => !r.files[t] && !(t === "appointment" && quiet));
    return { ...r, status: gone.length ? "partial" : "ready", quiet, gone };
  });
  return { errors, warnings, day, month: into, through, types: Object.fromEntries(read.map((f) => [f.type, { name: f.name, sum: groupSum(f) }])),
    stores: rows, unknown: [...unknown] };
}

const silent = (row) => row.slice(1).every((v) => !toNum(v));

/* A store can still upload its own report by hand. `since` is a day or a moment:
   which of the two reports the store has put in itself after it. */
export function ownUploads(data, since) {
  const day = since.length === 10;
  const at = (t) => (day ? new Date(t).toLocaleDateString("en-CA", { timeZone: "America/New_York" }) : t);
  return GROUP_TYPES.filter((type) => (data.importLog || []).some((u) => u.type === type && !u.group && u.count !== 0 && u.t && at(u.t) > since));
}

/* One store's share, ready for the merge the emailed reports go through.

   A name the store doesn't know and that carries no figures is left out rather
   than held: every held name is a question for a manager, and a row of zeros is
   not a question. */
export function storeEntries(row, data, types) {
  const known = new Set([...(data.roster || []).map((a) => norm(a.name)), ...(data.departed || []).map((d) => norm(d && d.name)),
    ...Object.keys(data.aliases || {})]);
  return GROUP_TYPES.filter((t) => types[t] && (row.files?.[t] || (t === "appointment" && row.quiet))).map((type) => {
    const s = row.files[type];
    const rows = s ? [s.rows[0], s.rows[1], ...s.rows.slice(2).filter((r) => known.has(norm(r[0])) || !silent(r))] : [[], []];
    return { rows, type, fileName: types[type].name, cleanCsv: false };
  });
}

/* ---- undoing it ----
   An upload overwrites month-to-date figures at a dozen stores, and the store's
   own restore point would rewind everything else that landed since. So what
   changed is written down, leaf by leaf, and an undo puts back only the leaves
   that still say what this upload made them say. */
const plain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
// Bookkeeping the merge rewrites beside every figure; it follows the person's row.
const FOLLOW = new Set(["displayName", "prevPct", "prevUnits", "pctDay", "pctHistory"]);
function leaves(a, b, path, out) {
  if (isDeepStrictEqual(a, b)) return;
  const inStats = path[2] === "stats" && path.length === 4;
  const whole = path[2] === "videoTotals" && path.length === 4;   // one observation, never half of one
  if (!whole && plain(b) && Object.keys(b).length && (a === undefined || plain(a))) {
    for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b)])) if (!(inStats && FOLLOW.has(k))) leaves(a?.[k], b[k], [...path, k], out);
    return;
  }
  out.push({ path, ...(a === undefined ? {} : { before: a }), after: b });
}
export function changesBetween(before, after, month) {
  const out = [];
  for (const k of ["stats", "names", "imports", "videoTotals"]) leaves(before.months?.[month]?.[k], after.months?.[month]?.[k], ["months", month, k], out);
  leaves(before.pendingPeople, after.pendingPeople, ["pendingPeople"], out);
  return out.filter((c) => c.after !== undefined);
}
/* Which report a change came from, so that an undo can leave alone a report the
   store has since uploaded itself. Half its figures match the group's, and going
   by value alone would rewind those and not the rest. */
export function withTypes(changes, entries) {
  const owns = new Map(entries.map(({ rows, type }) => [type, new Set([`${type}Updated`, ...Object.values(parseReport(rows, type)).flatMap((rec) => Object.keys(rec))])]));
  return changes.map((c) => {
    const [, , kind, a, b] = c.path;
    const type = kind === "names" ? a : kind === "imports" ? b : kind === "stats" ? [...owns].find(([, f]) => f.has(b))?.[0] : undefined;
    return owns.has(type) ? { ...c, type } : c;
  });
}
export function undoChanges(data, changes, leave = []) {
  const next = globalThis.structuredClone(data);
  let put = 0, kept = 0;
  for (const { path, after, type, ...was } of changes) {
    if (leave.includes(type)) { kept++; continue; }
    let box = next;
    for (const k of path.slice(0, -1)) box = plain(box) ? box[k] : undefined;
    const last = path[path.length - 1];
    if (!plain(box) || !isDeepStrictEqual(box[last], after)) { kept++; continue; }
    if ("before" in was) box[last] = was.before; else delete box[last];
    put++;
  }
  // A branch this upload grew and that is bare again goes with it.
  for (const { path } of changes) for (let n = path.length - 1; n > (path[0] === "pendingPeople" ? 1 : 3); n--) {
    let box = next;
    for (const k of path.slice(0, n - 1)) box = plain(box) ? box[k] : undefined;
    const k = path[n - 1];
    if (plain(box) && plain(box[k]) && Object.keys(box[k]).every((x) => path[2] === "stats" && n === 4 && FOLLOW.has(x))) delete box[k];
  }
  return { next, put, kept };
}

/* What the page lists: newest first, and only so many. */
export const withUpload = (row, upload) => ({ uploads: [upload, ...((row && row.uploads) || []).filter((u) => u.id !== upload.id)].slice(0, KEEP) });
