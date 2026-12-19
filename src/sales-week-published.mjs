import { keepOwnSnapshot, ownReadKey } from "./scheduler-own-day.mjs";

export function keepWeekReply(state, { scope, batch, months, month, reply }) {
  if (scope !== state.scope || batch !== state.batch || state.refused ||
      !months.includes(month) || reply?.key !== ownReadKey({ ...scope, month })) return state;
  if (reply.refused) return { ...state, snapshots: {}, refused: true };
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
