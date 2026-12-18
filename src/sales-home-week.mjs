// ISO calendar dates, not elapsed local time: these must survive daylight
// saving, month/year boundaries and phones set outside the store's time zone.
const dateAt = key => new Date(key + "T12:00:00Z");
export const offsetDay = (key, days) => {
  const date = dateAt(key);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
export const weekStart = key => offsetDay(key, -dateAt(key).getUTCDay());
export const weekDates = start => Array.from({ length: 7 }, (_, i) => offsetDay(start, i));
export const monthCells = key => {
  const first = key.slice(0, 7) + "-01";
  const end = dateAt(first);
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return [
    ...Array(dateAt(first).getUTCDay()).fill(null),
    ...Array.from({ length: end.getUTCDate() }, (_, i) => offsetDay(first, i)),
  ];
};

export const reportDay = ({ key, today, row, off }) => off ? "off"
  : row ? "reported" : key > today ? "unknown" : "no-report";
