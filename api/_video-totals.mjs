export const VIDEO_RATE_FIELDS = ["apptVideoDayPct", "bhVideoPct", "engagedVideoPct"];

const clean = value => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const validCount = value => Number.isSafeInteger(value) && value >= 0;

function readCount(value) {
  const text = String(value ?? "").trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) return null;
  const count = Number(text.replaceAll(",", ""));
  return validCount(count) ? count : null;
}

function column(header, label, start, end) {
  const index = header.indexOf(label, start);
  return index >= start && index < end && (header.indexOf(label, index + 1) < 0 ||
    header.indexOf(label, index + 1) >= end) ? index : -1;
}

function total(rows, header, videosAt, ofAt) {
  if (videosAt < 0 || ofAt < 0) return null;
  let videos = 0, of = 0, seen = false;
  for (const row of rows) {
    if (!row.some(value => clean(value))) continue;
    const name = clean(row[0]);
    if (header.every((cell, i) => clean(row[i]) === cell)) continue;
    if (/^(?:(?:grand|store|team|report|overall) )?(?:sub)?totals?$|\b(?:sub)?totals?$/.test(name)) continue;
    const videoCount = readCount(row[videosAt]);
    const opportunities = readCount(row[ofAt]);
    if (!name || videoCount === null || opportunities === null || videoCount > opportunities) return null;
    seen = true;
    videos += videoCount;
    of += opportunities;
    if (!validCount(videos) || !validCount(of)) return null;
  }
  return seen ? { videos, of } : null;
}

// Each recognized file owns only its metrics. A malformed correction clears
// that metric's exact rate instead of leaving a stale pair labeled current.
export function videoTotalsOf(rows, type) {
  if (type !== "video" && type !== "appointment") return null;
  const header = (rows?.[1] || []).map(clean);
  const band = (rows?.[0] || []).map(clean);
  const records = rows?.slice(2) || [];
  if (type === "appointment") {
    const appointments = band.indexOf("appt data");
    const videos = band.indexOf("appt video");
    const end = band.findIndex((cell, i) => i > videos && cell && cell !== "appt video");
    return { apptVideoDayPct: appointments >= 0 && videos > appointments
      ? total(records, header, column(header, "video day of appt", videos, end < 0 ? header.length : end),
        column(header, "total scheduled", appointments, videos))
      : null };
  }
  return Object.fromEntries([["bhVideoPct", "bh lead"], ["engagedVideoPct", "engaged"]].map(([metric, section]) => {
    const start = band.indexOf(section);
    const subsequent = band.findIndex((cell, i) => i > start && cell && cell !== section);
    const end = subsequent < 0 ? header.length : subsequent;
    const unique = start >= 0 && band.indexOf(section, end) < 0;
    return [metric, unique ? total(records, header,
      column(header, "personalized video", start, end),
      column(header, "opps", start, end)) : null];
  }));
}

export function videoRing(month, metric, goals) {
  const frequencies = new Map();
  for (const goal of goals) {
    if (Number.isFinite(goal) && goal > 0) frequencies.set(goal, (frequencies.get(goal) || 0) + 1);
  }
  const goal = [...frequencies].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
  const pair = month?.videoTotals?.[metric];
  const rate = validCount(pair?.videos) && validCount(pair?.of) && pair.of > 0 && pair.videos <= pair.of
    ? pair.videos / pair.of : null;
  return { rate, goal, ratio: rate !== null && goal !== null ? rate / (goal / 100) : null };
}
