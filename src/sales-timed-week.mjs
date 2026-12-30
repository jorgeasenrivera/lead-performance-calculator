const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 86400000;
const statuses = new Set(["off", "vacation", "unavailable", "closed"]);
const dateKey = date => date.toISOString().slice(0, 10);

// Calendar dates are already store-local. UTC here is for date arithmetic only.
export function timedWeekDates(selectedDay) {
  if (typeof selectedDay !== "string" || !DATE.test(selectedDay)) return [];
  const date = new Date(selectedDay + "T12:00:00Z");
  if (!Number.isFinite(+date) || dateKey(date) !== selectedDay) return [];
  const sunday = +date - date.getUTCDay() * DAY;
  return Array.from({length: 7}, (_, index) => dateKey(new Date(sunday + index * DAY)));
}

function cleanDay(row) {
  if (statuses.has(row?.status) && Array.isArray(row.intervals) && !row.intervals.length)
    return {status: row.status, times: []};
  if (row?.status !== "working" || !Array.isArray(row.intervals) || !row.intervals.length)
    return {status: "missing", times: []};
  const times = [];
  for (const pair of row.intervals) {
    if (!Array.isArray(pair) || pair.length !== 2 ||
        !Number.isInteger(pair[0]) || !Number.isInteger(pair[1]) ||
        pair[0] < (times.at(-1)?.[1] ?? 0) || pair[1] <= pair[0] || pair[1] > 1440)
      return {status: "missing", times: []};
    times.push([pair[0], pair[1]]);
  }
  return {status: "working", times};
}

// Render already-authorized, own published rows only. No data fetch, store-hours
// inference, legacy off map, score, or Scheduler editing belongs in this view.
export function timedWeekModel(selectedDay, publishedDays) {
  const dates = timedWeekDates(selectedDay);
  const allowed = new Set(dates), rows = new Map(), duplicate = new Set();
  for (const row of Array.isArray(publishedDays) ? publishedDays : []) {
    if (!allowed.has(row?.date)) continue;
    if (rows.has(row.date)) duplicate.add(row.date);
    else rows.set(row.date, row);
  }
  const days = dates.map(date => ({date, ...cleanDay(duplicate.has(date) ? null : rows.get(date))}));
  let first = 420, last = 1320;
  for (const day of days) for (const [start,end] of day.times) {
    first = Math.min(first, Math.floor(start/60)*60);
    last = Math.max(last, Math.ceil(end/60)*60);
  }
  return {days, first, last};
}

export function shiftTime(minute) {
  return `${Math.floor(minute/60)%12||12}:${String(minute%60).padStart(2,"0")} ${minute%1440<720?"AM":"PM"}`;
}

// Reduce initial visual gain without adding a time delay. At a quarter of
// the travel, the mapping rejoins direct tracking with the same slope.
export function calendarPinchVisual(progress) {
  const leadIn = Math.max(0, 1 - progress / .25);
  return progress * (1 - .65 * leadIn * leadIn);
}
