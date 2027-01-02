/**
 * When a store's Appointment and Video figures last moved, in the words a
 * manager reads them in.
 * -------------------------------------------------------------------------
 * These used to be a count of what the manager still owed today. One person
 * uploads for every store now, so the only thing left to say to a store is how
 * fresh its figures are. Nothing here is ever a warning: nobody reading it can
 * do anything about it.
 */
const TZ = "America/New_York";
const dayOf = (t) => new Date(t).toLocaleDateString("en-CA", { timeZone: TZ });
const clock = (t) => new Date(t).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });

/* The newest upload of this report that still stands for this month. An upload
   that was undone stays in the log, because the log is merged by adding, so the
   undo is its own line and this has to read both. */
export function lastUpload(data, type, now = new Date()) {
  const log = (data && data.importLog) || [];
  const undone = new Set(log.filter((u) => u.type === "group-undo").map((u) => u.group));
  const month = dayOf(now).slice(0, 7);
  /* A file that updated nobody was another store's, dropped here by mistake. It
     is in the log and it is not news. The group's own zero is: that is a store
     with no appointments yet. */
  return log.filter((u) => u && u.type === type && u.t && (u.group ? !undone.has(u.group) : u.count !== 0)
    && (u.month || dayOf(u.t).slice(0, 7)) === month)
    .reduce((a, b) => (!a || b.t > a.t ? b : a), null);
}

export function whenText(t, now = new Date()) {
  const day = dayOf(t), at = clock(t);
  if (day === dayOf(now)) return `today ${at}`;
  if (day === dayOf(new Date(now.getTime() - 86400000))) return `yesterday ${at}`;
  return `${new Date(t).toLocaleDateString("en-US", { timeZone: TZ, weekday: "short", month: "short", day: "numeric" })}, ${at}`;
}

/* One line for both reports, which land together. */
export function freshText(data, now = new Date()) {
  const a = lastUpload(data, "appointment", now), v = lastUpload(data, "video", now);
  if (!a && !v) return "No Appointment or Video figures yet this month";
  const same = a && v && Math.abs(new Date(a.t) - new Date(v.t)) < 15 * 60000;
  if (same) return `Appointment and Video updated ${whenText(a.t > v.t ? a.t : v.t, now)}`;
  return [a && `Appointment updated ${whenText(a.t, now)}`, v && `Video updated ${whenText(v.t, now)}`].filter(Boolean).join(" · ");
}

/* The hero has room for a few words and not for two dates: the newest of the two. */
export function freshShort(data, now = new Date()) {
  const t = ["appointment", "video"].map((k) => lastUpload(data, k, now)?.t).filter(Boolean).sort().pop();
  return t ? `Updated ${whenText(t, now)}` : "Import";
}

/* Whole days since the older of the two moved, or null. The round-up mentions it
   once it is old enough to change how the figures read. */
export function staleDays(data, now = new Date()) {
  const t = ["appointment", "video"].map((k) => lastUpload(data, k, now)?.t || null);
  if (t.some((x) => !x)) return null;
  const old = dayOf(t.sort()[0]);
  return Math.round((Date.parse(dayOf(now)) - Date.parse(old)) / 86400000);
}
