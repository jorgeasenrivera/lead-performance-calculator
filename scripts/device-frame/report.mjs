export const IDLE_MS = 1000;
export const SETTLE_MS = 350;
export const LIMIT_MS = 20000;

export function frameReport(frames, events, routes, began, ended, reason) {
  const buckets = { idle: [], held: [], afterLift: [], between: [] };
  let held = false, lastLift = -Infinity, cursor = 0, starts = 0, cancels = 0;
  for (const [, type] of events) {
    if (type === "start") starts++;
    if (type === "cancel") cancels++;
  }
  const phaseAt = time => {
    while (cursor < events.length && events[cursor][0] <= time) {
      const [at, type] = events[cursor++];
      held = type === "start";
      if (!held) lastLift = at;
    }
    if (held) return "held";
    if (time - lastLift < SETTLE_MS) return "afterLift";
    return time < began + IDLE_MS ? "idle" : "between";
  };
  for (let i = 1; i < frames.length; i++) {
    const from = phaseAt(frames[i - 1]);
    const cursorBefore = cursor;
    const to = phaseAt(frames[i]);
    if (from === to && cursor === cursorBefore) buckets[from].push(frames[i] - frames[i - 1]);
  }
  const stats = values => {
    values.sort((a, b) => a - b);
    const round = value => Math.round(value * 10) / 10;
    const percentile = p => round(values[Math.ceil(values.length * p) - 1]);
    return values.length ? {
      n: values.length, over25: values.filter(x => x > 25).length,
      p50: percentile(.5), p95: percentile(.95), max: round(values.at(-1)),
    } : { n: 0 };
  };
  return {
    version: 1, durationMs: Math.round(ended - began), reason, starts, cancels,
    phasesMs: Object.fromEntries(Object.entries(buckets).map(([key, values]) => [key, stats(values)])),
    routes: routes.map(([time, room]) => [Math.round(time - began), room]),
  };
}
