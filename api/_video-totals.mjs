/* What the three video rings print.

   The rings printed the average of each person's progress to their own goal,
   capped at 100. It reads like a video rate and is not one: on 30 December
   Hyundai's reports added up to 54, 57 and 28 while the rings said 80, 91 and
   76. A big sender could not lift the figure and 28% against a 40% goal looked
   like most of the way there.

   The reports carry the counts behind every percentage. This adds them up when
   the file is imported, before anybody is matched to the roster, so the ring is
   the store's own rate and agrees with DriveCentric. */
const clean = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const count = (v) => {
  const n = parseFloat(String(v ?? "").replace(/[$,%]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
// A printed total would count the whole store a second time.
const isPerson = (row) => !!clean(row && row[0]) && !/^(grand |store )?totals?$/.test(clean(row[0]));

function add(rows, videosAt, ofAt) {
  if (videosAt < 0 || ofAt < 0) return null;
  let videos = 0, of = 0;
  for (const row of rows.slice(2)) {
    if (!isPerson(row)) continue;
    videos += count(row[videosAt]);
    of += count(row[ofAt]);
  }
  return { videos, of };
}

/* rows is the CSV as read: a band of section names, a header, then people.
   Returns { metric: { videos, of } } for a video or appointment file, and null
   for anything else, so an importer can call it on every file it reads. */
export function videoTotalsOf(rows, type) {
  const header = ((rows && rows[1]) || []).map(clean);
  const out = {};
  if (type === "appointment") {
    out.apptVideoDayPct = add(rows, header.indexOf("video day of appt"), header.indexOf("total scheduled"));
  } else if (type === "video") {
    // "Opps" and "Personalized Video" repeat once per section, so find the
    // section by its own name and read the first pair at or after it.
    const band = ((rows && rows[0]) || []).map(clean);
    for (const [metric, section] of [["bhVideoPct", "bh lead"], ["engagedVideoPct", "engaged"]]) {
      const from = band.indexOf(section);
      out[metric] = from < 0 ? null
        : add(rows, header.indexOf("personalized video", from), header.indexOf("opps", from));
    }
  }
  const found = Object.entries(out).filter(([, v]) => v);
  return found.length ? Object.fromEntries(found) : null;
}

/* people: one { got, min } per person graded on the metric. got is their rate
   as a fraction or null, min is their goal as a whole percent.
   rate:  the store's rate from the counts. A month imported before the counts
          were kept has none, and falls back to the average of the people.
   goal:  the goal most of them are held to; a tie takes the lower one.
   ratio: rate against goal, which picks the colour and nothing else. */
export function videoRing(M, metric, people) {
  const graded = (people || []).filter((p) => p && p.min > 0);
  if (!graded.length) return null;
  const t = M && M.videoTotals && M.videoTotals[metric];
  const rate = t && t.of > 0 ? t.videos / t.of
    : graded.reduce((n, p) => n + (p.got ?? 0), 0) / graded.length;
  const seen = new Map();
  for (const p of graded) seen.set(p.min, (seen.get(p.min) || 0) + 1);
  const goal = [...seen].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
  return { rate, goal, ratio: rate / (goal / 100) };
}
