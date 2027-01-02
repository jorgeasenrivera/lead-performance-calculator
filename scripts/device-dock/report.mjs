const round = ms => Math.round(ms * 10) / 10;

function stats(values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  const n = sorted.length;
  if (!n) return { n, p50: null, max: null };
  const middle = Math.floor(n / 2);
  return {
    n,
    p50: round(n % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2),
    max: round(sorted[n - 1]),
  };
}

export function dockReport(samples, frames, reason) {
  const intervals = frames.slice(1).map((end, i) => ({ end, begin: frames[i], ms: end - frames[i] }));
  const directions = {};
  for (const direction of ["Phone to Floor", "Floor to Phone"]) {
    const taps = samples.filter(sample => sample.direction === direction);
    const finished = taps.filter(sample => sample.outcome === "visible");
    const crossing = taps.map(({ start }) =>
      intervals.find(({ begin, end }) => begin <= start && end > start)?.ms);
    const during = intervals.filter(({ end }) =>
      taps.some(({ start, end: stop }) => end > start && end <= stop)).map(({ ms }) => ms);
    const phase = key => stats(taps.map(sample =>
      Number.isFinite(sample[key]) ? sample[key] - sample.start : null));
    directions[direction] = {
      taps: taps.length,
      completed: finished.length,
      interrupted: taps.filter(sample => sample.outcome === "interrupted").length,
      timedOut: taps.filter(sample => sample.outcome === "timeout").length,
      stopped: taps.filter(sample => sample.outcome === "stopped").length,
      selectedMs: phase("selected"),
      targetMutationMs: phase("targetMutation"),
      firstCallbackMs: phase("firstFrame"),
      visibleMs: phase("visible"),
      tapCrossingFrameMs: stats(crossing),
      duringTapFrameMs: stats(during),
    };
  }
  const firstTap = samples[0]?.start ?? Infinity;
  return {
    version: 1,
    reason,
    idleFrameMs: stats(intervals.filter(({ end }) => end <= firstTap).map(({ ms }) => ms)),
    directions,
  };
}
