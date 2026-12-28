import { timedWeekModel } from "./sales-timed-week.mjs";
import { keepOwnSnapshot, ownReadKey } from "./scheduler-own-day.mjs";

export function keepWeekReply(state, { scope, batch, months, month, reply }) {
  if (scope !== state.scope || batch !== state.batch || state.refused ||
      !months.includes(month) || reply?.key !== ownReadKey({ ...scope, month })) return state;
  if (reply.refused) return { ...state, snapshots: {}, refused: true, withdrawn: true };
  return { ...state, snapshots: {
    ...state.snapshots,
    [month]: keepOwnSnapshot(state.snapshots[month], reply, reply.key),
  }};
}

export function weekPublishedRows(state, scope, months) {
  if (!scope || state?.scope !== scope || state.refused) return [];
  return months.flatMap(month => {
    const snap = state.snapshots[month];
    return snap?.own?.revision > 0 && snap.key === ownReadKey({ ...scope, month }) ? snap.own.days : [];
  });
}

// A selected day's schedule and its daily performance report are independent.
// A known published shift wins over the board; missing answers use the board.
export function selectedScheduleAnswer({ day, publishedDays, read, legacyOff, fallbackOff }) {
  const selected = timedWeekModel(day, publishedDays).days.find(row => row.date === day);
  const status = selected?.status ?? "missing";
  const hasMonth = Boolean(read?.snapshots?.[day.slice(0, 7)]?.own);
  const off = status === "working" ? false : status !== "missing" ? true
    : read?.withdrawn || read?.refused || hasMonth ? legacyOff : fallbackOff;
  return { status, times: selected?.times ?? [], off };
}
