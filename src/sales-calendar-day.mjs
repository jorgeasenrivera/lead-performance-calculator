import { reportDay } from "./sales-home-week.mjs";
import { shiftTime } from "./sales-timed-week.mjs";
import { selectedScheduleAnswer } from "./sales-week-published.mjs";

const labels = { off:"Day off", closed:"Store closed", vacation:"Vacation", unavailable:"Unavailable" };

export function calendarDay(key, today, byDay, published, legacy, fallback) {
  const row = byDay[key];
  const { status, times, off } = selectedScheduleAnswer({ day:key, ...published,
    legacyOff:legacy.includes(key), fallbackOff:fallback.has(key) });
  const report = reportDay({ key, today, row, off });
  // Unknown, unentered and invalid intervals all look missing to timedWeekModel.
  // Only an absent row in a confirmed publication means the person isn't listed.
  const absent = !published.publishedDays.some(day => day.date === key);
  const known = absent && published.read?.snapshots?.[key.slice(0,7)]?.own?.revision > 0;
  const shift = times.length ? times.map(([a,b]) => shiftTime(a) + " – " + shiftTime(b)).join(" · ") + " ET"
    : labels[status] || (off ? "Day off" : known ? "Not on published schedule" : "No shift data");
  return { key, row, report, times, shift };
}
