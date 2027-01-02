export const VIDEO_RATE_FIELDS = ["apptVideoDayPct", "bhVideoPct", "engagedVideoPct"];

const clean = value => String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
const validCount = value => Number.isSafeInteger(value) && value >= 0;

function readCount(value) {
  const text = String(value ?? "").trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) return null;
  const count = Number(text.replaceAll(",", ""));
  return validCount(count) ? count : null;
}

function sectionColumns(header, band, section, labels) {
  const start = band.indexOf(section);
  if (start < 0 || band.indexOf(section, start + 1) >= 0) return labels.map(() => -1);
  const next = band.findIndex((cell, index) => index > start && cell);
  const end = next < 0 ? header.length : next;
  return labels.map(label => column(header, label, start, end));
}

function column(header, label, start, end) {
  const index = header.indexOf(label, start);
  return index >= start && index < end && (header.indexOf(label, index + 1) < 0 ||
    header.indexOf(label, index + 1) >= end) ? index : -1;
}

const reportTotal = /^(?:grand |store |report |overall )?totals?$/;
const groupTotal = /^(?:team|group|department)\b|\bsubtotals?$|\btotals?$/;

function validDate(value) {
  if (typeof value !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

function monthToDate(from, through) {
  return validDate(from) && validDate(through) &&
    from.endsWith("-01") && from.slice(0, 7) === through.slice(0, 7) && from <= through;
}

// Only a single explicit range establishes coverage. A month or lone date
// says nothing about the first day actually included in the file.
export function videoFilenameRange(filename) {
  const range = /^[^\d/\\]*(20\d{2}-\d{2}-\d{2})(?:[-_ ]*to[-_ ]*|[-_ –—]+)(20\d{2}-\d{2}-\d{2})\.csv$/i;
  const match = range.exec(String(filename ?? ""));
  if (!match) return null;
  const [, from, through] = match;
  return validDate(from) && validDate(through) && from <= through ? { from, through } : null;
}

// DriveCentric names its Standard exports by the day they were pulled:
// "Standard-Video 2026-12-30 (1).csv". The month is the one being imported, the
// same as each person's rate from the same file.
const standardExport = /^standard[- ](?:video|appointment)[- _]+(20\d{2}-\d{2}-\d{2})(?:[ _]*\(\d+\))?\.csv$/i;

// Any other name needs a single explicit range, month to date.
export function videoFilenameCoverage(filename, month) {
  const exported = standardExport.exec(String(filename ?? "").trim())?.[1];
  if (exported) {
    const from = `${month}-01`;
    if (!validDate(from) || !validDate(exported) || exported < from) return null;
    const end = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).toISOString().slice(0, 10);
    return { from, through: exported < end ? exported : end, exported };
  }
  const range = videoFilenameRange(filename);
  return range && monthToDate(range.from, range.through) ? range : null;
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
  // The Standard exports print no total row, so the rows are the total. When a
  // file does print one, it has to agree.
  return detail.size && (!declared || (declared.videos === videos && declared.of === of)) ? { videos, of } : null;
}

// Each recognized file owns only its metrics. A null result does not establish counts.
export function videoTotalsOf(rows, type) {
  if (type !== "video" && type !== "appointment") return null;
  const header = (rows?.[1] || []).map(clean);
  const band = (rows?.[0] || []).map(clean);
  const records = rows?.slice(2) || [];
  if (type === "appointment") {
    const [ofAt] = sectionColumns(header, band, "appt data", ["total scheduled"]);
    const [videosAt] = sectionColumns(header, band, "appt video", ["video day of appt"]);
    return { apptVideoDayPct: total(records, header, videosAt, ofAt) };
  }
  return Object.fromEntries([["bhVideoPct", "bh lead"], ["engagedVideoPct", "engaged"]].map(([metric, section]) => {
    const [videosAt, ofAt] = sectionColumns(header, band, section, ["personalized video", "opps"]);
    return [metric, total(records, header, videosAt, ofAt)];
  }));
}

// A named range has no revision, so an identical one keeps the saved snapshot.
// A Standard export pulled the same day or later replaces it, because uploading
// again is how a manager corrects a file.
// The group upload's count is the store's own Total row, and a Standard export
// only has its people, who share deals and add up to more. So that one holds for
// the day it was exported, and a store's file moves it from the next day on.
export function videoCoverageUpdates(previous, rows, type, filename, month, today) {
  const coverage = videoFilenameCoverage(filename, month);
  if (!coverage || coverage.from.slice(0, 7) !== month || (coverage.exported ?? coverage.through) > today) return {};
  const updates = {};
  for (const [metric, pair] of Object.entries(videoTotalsOf(rows, type) || {})) {
    const saved = previous?.[metric];
    const current = monthToDate(saved?.from, saved?.through) && saved.from === coverage.from;
    if (!pair || (current && (coverage.exported
      ? saved.group >= coverage.exported || (saved.exported ?? saved.through) > coverage.exported
      : saved.through >= coverage.through))) continue;
    updates[metric] = { ...pair, ...coverage };
  }
  return updates;
}

// A Standard export carries no store name, and one store's file can be uploaded
// to another. Its people are then all held or excluded, so nobody here is stamped
// by it. Use its counts only when somebody at this store was updated since.
function landedHere(month, metric, pair) {
  if (!pair?.exported) return true;
  const stamp = metric === "apptVideoDayPct" ? "appointmentUpdated" : "videoUpdated";
  return Object.values(month?.stats || {}).some(person => person?.[stamp] >= pair.through);
}

export function videoRing(month, metric, goals, associateNames = [], monthKey) {
  const frequencies = new Map();
  for (const goal of goals) {
    if (Number.isFinite(goal) && goal > 0) frequencies.set(goal, (frequencies.get(goal) || 0) + 1);
  }
  const goal = [...frequencies].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? null;
  const pair = month?.videoTotals?.[metric];
  const weighted = monthToDate(pair?.from, pair?.through) && (!monthKey || pair.from.slice(0, 7) === monthKey) &&
    validCount(pair?.videos) && validCount(pair?.of) && pair.of > 0 && pair.videos <= pair.of &&
    landedHere(month, metric, pair);
  const reported = weighted ? [] : [...new Set(associateNames.map(clean).filter(Boolean))]
    .map(name => month?.stats?.[name]?.[metric])
    .filter(rate => Number.isFinite(rate) && rate >= 0 && rate <= 1);
  const rate = weighted ? pair.videos / pair.of :
    reported.length ? reported.reduce((sum, value) => sum + value, 0) / reported.length : null;
  const source = weighted ? "Store report" : rate === null ? "No report" : "Associate average";
  return { rate, source, goal, ratio: rate !== null && goal !== null ? rate / (goal / 100) : null };
}
