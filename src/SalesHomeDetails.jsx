import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import "./sales-home-details.css";

const isCount = (value) => Number.isFinite(value) && value >= 0;
const dateLabel = new Intl.DateTimeFormat("en-US", {
  dateStyle: "full", timeZone: "UTC",
});

function reportLabel(day, businessDay, report, scope) {
  if (day > businessDay) return "Future date";
  if (report?.scope !== scope || report.status === "loading") return "Loading report";
  if (report.status !== "ready") return "Report unavailable";
  const row = report.rows.find((entry) => entry.day === day)?.row;
  if (!row) return "No associate report";
  return isCount(row.units) ? String(row.units) : "Units unavailable";
}

export function SalesPaceSelection(props) {
  return <PaceSelection key={props.scope} {...props} />;
}

function PaceSelection({ businessDay, scope, report, monthly, graph, children }) {
  const month = businessDay.slice(0, 7);
  const [year, monthNumber, today] = businessDay.split("-").map(Number);
  const max = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const [selection, setSelection] = useState(null);
  const day = selection ?? today;
  const iso = `${month}-${String(day).padStart(2, "0")}`;
  const label = dateLabel.format(new Date(iso));
  const value = reportLabel(iso, businessDay, report, scope);
  const activeMix = monthly?.scope === scope && monthly.month === month ? monthly : null;
  const zone = useRef(null);
  const gesture = useRef(null);
  const selectAt = (event) => {
    const { left, width } = zone.current.getBoundingClientRect();
    const fraction = Math.max(0, Math.min(1, (event.clientX - left) / width));
    setSelection(Math.round(fraction * (max - 1)) + 1);
  };
  function navigate(event) {
    const next = { ArrowLeft: day - 1, ArrowDown: day - 1, ArrowRight: day + 1,
      ArrowUp: day + 1, Home: 1, End: max }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setSelection(Math.max(1, Math.min(max, next)));
  }

  return <div className="sales-pace-detail">
    <div className="sales-pace-plot">
      {children}
      <svg className="sales-pace-selection" aria-label="Delivery report date selector"
        viewBox={graph.viewBox} preserveAspectRatio={graph.preserveAspectRatio || "xMidYMid meet"}>
        {selection !== null && <rect className="sales-pace-band" aria-hidden="true"
          x={Math.max(0, Math.min(graph.width - 7, graph.x(day) - 3.5))}
          y={graph.top} width="7" height={graph.bottom - graph.top} />}
        <rect ref={zone} className="sales-pace-zone" data-sales-pace-scrub=""
          x="0" y={graph.top} width={graph.width} height={graph.bottom - graph.top}
          tabIndex={0} role="slider" aria-label="Select report date"
          aria-valuemin={1} aria-valuemax={max} aria-valuenow={day}
          aria-valuetext={`${label}, ${value}`} onKeyDown={navigate}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, axis: null };
          }}
          onPointerMove={(event) => {
            const drag = gesture.current;
            if (drag?.id !== event.pointerId) return;
            if (!drag.axis) {
              const dx = Math.abs(event.clientX - drag.x), dy = Math.abs(event.clientY - drag.y);
              if (Math.max(dx, dy) > 7) drag.axis = dx > dy ? "x" : "y";
            }
            if (drag.axis !== "x") return;
            if (!event.currentTarget.hasPointerCapture(event.pointerId))
              event.currentTarget.setPointerCapture(event.pointerId);
            selectAt(event);
          }}
          onPointerUp={(event) => {
            if (gesture.current?.id !== event.pointerId) return;
            if (gesture.current.axis !== "y") selectAt(event);
            gesture.current = null;
          }}
          onPointerCancel={() => { gesture.current = null; }}
          onLostPointerCapture={() => { gesture.current = null; }} />
      </svg>
      <div className="sales-pace-readout" aria-live="polite" hidden={selection === null}>
        <span>{label}</span><span>Reported that day <strong>{value}</strong></span>
      </div>
    </div>
    {activeMix && [activeMix.newUnits, activeMix.usedUnits, activeMix.total].some(isCount) &&
      <div className="mc-legend sales-pace-mix" aria-label="Month to date">
        {isCount(activeMix.newUnits) && <span><i className="sales-pace-key new" aria-hidden="true" />New <strong>{activeMix.newUnits}</strong></span>}
        {isCount(activeMix.usedUnits) && <span><i className="sales-pace-key used" aria-hidden="true" />Used <strong>{activeMix.usedUnits}</strong></span>}
        {isCount(activeMix.total) && <span>Total <strong>{activeMix.total}</strong></span>}
      </div>}
  </div>;
}

function metric(value) {
  return isCount(value) ? String(value) : "Not reported";
}

function ActivityMetrics({ activity, report, goal, icons }) {
  const available = report.status === "ready";
  const row = available ? report.row : null;
  const task = activity === "Tasks";
  const count = row?.[{ Calls: "calls", Videos: "video", Tasks: "tasks" }[activity]];
  const target = Number.isFinite(goal) && goal > 0 ? goal : null;
  const state = row && !task && isCount(count) && target !== null
    ? (count >= target ? "met" : "below") : "neutral";
  const rows = [[task ? "Completed" : activity, metric(count), icons?.primary]];
  if (task) rows.push(["Posted", metric(row?.tasksPosted)]);
  else rows.push(["Goal", target ?? "No goal configured"]);
  if (activity === "Calls") rows.push(["Calls contacted", metric(row?.contacted)]);
  return <>
    {!available ? <p role="status">{report.status === "failed" ? "Report unavailable" : "Loading report"}</p>
      : !row && <p>No associate report</p>}
    <dl className="sales-activity-metrics">
      {rows.map(([label, value, icon], index) => <div key={label} data-goal={index === 0 ? state : undefined}>
        <dt>{icon && <span className="sales-activity-icon" data-activity={activity} aria-hidden="true">{icon}</span>}{label}</dt>
        <dd>{value}</dd>
      </div>)}
    </dl>
    {state !== "neutral" && <p className="sales-activity-status" data-goal={state}>
      {state === "met" ? "Goal met" : "Below goal"}
    </p>}
  </>;
}

const reducedQuery = "(prefers-reduced-motion: reduce)";

// Solve the reference spring at each frame and settle at the reference rest thresholds.
function springFrames(from, to, opening) {
  const [stiffness, damping, mass] = opening ? [500, 43, 0.9] : [250, 30, 1.05];
  const decay = damping / (2 * mass);
  const discriminant = decay ** 2 - stiffness / mass;
  const frequency = Math.sqrt(Math.abs(discriminant));
  const distance = from - to;
  const granular = Math.abs(distance) < 5;
  const restDelta = granular ? 0.005 : 0.5;
  const restSpeed = granular ? 0.01 : 2;
  const frames = [];
  let previous = from;
  for (let elapsed = 0; elapsed < 1600; elapsed += 8) {
    const t = elapsed / 1000;
    const [cosine, sine] = discriminant > 0
      ? [Math.cosh(frequency * t), Math.sinh(frequency * t)]
      : [Math.cos(frequency * t), Math.sin(frequency * t)];
    const position = to + distance * Math.exp(-decay * t) * (cosine + decay / frequency * sine);
    frames.push({ transform: `translateY(${position}px)` });
    if (elapsed > 0 && Math.abs(position - to) <= restDelta && Math.abs(position - previous) / 0.008 <= restSpeed) break;
    previous = position;
  }
  frames.push({ transform: `translateY(${to}px)` });
  return { frames, duration: (frames.length - 1) * 8 };
}

export function SalesActivitySheet({ activity, report, scope, goal, icons, reduceMotion, dismiss, opener }) {
  const dialog = useRef(null);
  const surface = useRef(null);
  const scrim = useRef(null);
  const animation = useRef(null);
  const backdropAnimation = useRef(null);
  const closing = useRef(false);
  const gesture = useRef(null);
  const title = useId();
  const latest = useRef({ dismiss, reduceMotion });
  latest.current = { dismiss, reduceMotion };
  const motionOff = () => latest.current.reduceMotion || matchMedia(reducedQuery).matches;
  const offscreen = () => Math.max(260, Math.round(dialog.current.getBoundingClientRect().height * 0.72)) + 36;
  const translate = () => new DOMMatrixReadOnly(getComputedStyle(surface.current).transform).m42;
  function shift(from, to, opening) {
    animation.current?.cancel();
    const { frames, duration } = springFrames(from, to, opening);
    surface.current.style.transform = `translateY(${to}px)`;
    animation.current = surface.current.animate(frames, { duration });
    return animation.current;
  }
  function fade(from, to) {
    backdropAnimation.current?.cancel();
    scrim.current.style.opacity = String(to);
    backdropAnimation.current = scrim.current.animate([{ opacity: from }, { opacity: to }], { duration: 160 });
  }
  function close() {
    if (closing.current) return;
    closing.current = true;
    if (motionOff()) { latest.current.dismiss(); return; }
    fade(Number(getComputedStyle(scrim.current).opacity), 0);
    shift(translate(), offscreen(), false).finished.then(() => latest.current.dismiss(), () => {});
  }
  useLayoutEffect(() => {
    const node = dialog.current;
    const before = opener ?? document.activeElement;
    node.showModal();
    node.querySelector("[data-close]").focus({ preventScroll: true });
    if (!motionOff()) {
      fade(0, 1);
      shift(offscreen(), 0, true);
    }
    const media = matchMedia(reducedQuery);
    const settle = () => {
      if (!motionOff()) return;
      animation.current?.cancel();
      backdropAnimation.current?.cancel();
      if (closing.current) latest.current.dismiss();
    };
    media.addEventListener("change", settle);
    return () => {
      media.removeEventListener("change", settle);
      animation.current?.cancel();
      backdropAnimation.current?.cancel();
      node.close();
      if (before?.isConnected && before.getClientRects().length && !before.closest("[inert]"))
        before.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (!motionOff()) return;
    animation.current?.cancel();
    backdropAnimation.current?.cancel();
    if (closing.current) latest.current.dismiss();
  }, [reduceMotion]);

  const shownReport = report?.scope === scope ? report : { status: "loading" };
  return <dialog className="sales-activity-dialog" ref={dialog} aria-labelledby={title}
    onCancel={(event) => { event.preventDefault(); close(); }}>
    <div className="sales-activity-scrim" ref={scrim} onClick={close} aria-hidden="true" />
    <div className="sales-activity-surface" ref={surface}>
      <div className="sales-activity-grip" aria-hidden="true"
        onPointerDown={(event) => {
          if (closing.current || !event.isPrimary || event.button !== 0) return;
          const y = event.clientY;
          gesture.current = { id: event.pointerId, y, lastY: y, time: event.timeStamp, velocity: 0 };
          event.currentTarget.setPointerCapture(event.pointerId);
          animation.current?.cancel();
        }}
        onPointerMove={(event) => {
          const drag = gesture.current;
          if (drag?.id !== event.pointerId) return;
          const elapsed = event.timeStamp - drag.time;
          if (elapsed > 0) drag.velocity = (event.clientY - drag.lastY) / elapsed;
          drag.lastY = event.clientY;
          drag.time = event.timeStamp;
          surface.current.style.transform = `translateY(${Math.max(0, event.clientY - drag.y)}px)`;
        }}
        onPointerUp={(event) => {
          const drag = gesture.current;
          if (drag?.id !== event.pointerId) return;
          gesture.current = null;
          if (event.clientY - drag.y > 96 || (event.timeStamp - drag.time < 80 && drag.velocity > 0.55)) close();
          else if (motionOff()) surface.current.style.transform = "";
          else shift(translate(), 0, true);
        }}
        onPointerCancel={() => {
          if (!gesture.current) return;
          gesture.current = null;
          if (motionOff()) surface.current.style.transform = "";
          else shift(translate(), 0, true);
        }}><span /></div>
      <header><h2 id={title}>{activity}</h2>
        <button type="button" data-close="" aria-label={`Close ${activity}`} onClick={close}>×</button>
      </header>
      <div className="sales-activity-content">
        <ActivityMetrics activity={activity} report={shownReport} goal={goal} icons={icons} />
      </div>
    </div>
  </dialog>;
}
