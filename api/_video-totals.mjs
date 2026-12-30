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

const reportTotal = /^(?:grand |store |report |overall )?totals?$/;
const groupTotal = /^(?:team|group|department)\b|\bsubtotals?$|\btotals?$/;

// Recognize explicit ISO dates or months, never treat the email receipt as a period.
export function videoFilenamePeriod(filename) {
  const months = new Set();
  for (const match of String(filename ?? "").matchAll(/(?<!\d)(20\d{2})-(\d{2})(?:-(\d{2}))?(?![-\d])/g)) {
    const [, year, month, day] = match;
    if (+month < 1 || +month > 12) return null;
    const date = day && new Date(Date.UTC(+year, +month - 1, +day));
    if (date && date.getUTCDate() !== +day) return null;
    months.add(`${year}-${month}`);
  }
  return months.size === 1 ? [...months][0] : null;
}

function total(rows, header, videosAt, ofAt) {
  if (videosAt < 0 || ofAt < 0) return null;
  let videos = 0, of = 0, declared = null;
  const detail = new Set();
  for (const row of rows) {
    if (!row.some(value => clean(value))) continue;
    const name = clean(row[0]);
    if (header.every((cell, i) => clean(row[i]) === cell)) continue;
    if (!reportTotal.test(name) && groupTotal.test(name)) continue;
    const videoCount = readCount(row[videosAt]);
    const opportunities = readCount(row[ofAt]);
    if (!name || videoCount === null || opportunities === null || videoCount > opportunities) return null;
    if (reportTotal.test(name)) {
      if (declared) return null;
      declared = { videos: videoCount, of: opportunities };
      continue;
    }
    if (detail.has(name)) return null;
    detail.add(name);
    videos += videoCount;
    of += opportunities;
    if (!validCount(videos) || !validCount(of)) return null;
  }
  return detail.size && declared?.videos === videos && declared.of === of ? declared : null;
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
