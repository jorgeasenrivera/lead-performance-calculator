import React, { useEffect, useId, useLayoutEffect, useRef } from "react";
import "./sales-activity-sheet.css";

const isCount = value => Number.isFinite(value) && value >= 0;

function metric(value) {
  return isCount(value) ? String(value) : "Not reported";
}

function ActivityMetrics({ activity, row, goal, icon }) {
  const task = activity === "Tasks";
  const count = row?.[{ Calls: "calls", Videos: "video", Tasks: "tasks" }[activity]];
  const target = Number.isFinite(goal) && goal > 0 ? goal : null;
  const state = row && !task && isCount(count) && target !== null
    ? (count >= target ? "met" : "below") : "neutral";
  const rows = [[task ? "Completed" : activity, metric(count), icon]];
  if (task) rows.push(["Posted", metric(row?.tasksPosted)]);
  else rows.push(["Goal", target ?? "No goal configured"]);
  if (activity === "Calls") rows.push(["Calls contacted", metric(row?.contacted)]);
  return <>
    <dl className="sales-activity-metrics">
      {rows.map(([label, value, icon], index) => <div key={label} data-goal={index === 0 ? state : undefined}>
        <dt>{icon && <span className="sales-activity-icon" data-activity={activity} aria-hidden="true">{icon}</span>}{label}</dt>
        <dd className={index === 0 && isCount(count) ? "sales-activity-count" : undefined}>{value}</dd>
      </div>)}
    </dl>
    {state !== "neutral" && <p className="sales-activity-status" data-goal={state}>
      {state === "met" ? "Goal met" : "Below goal"}
    </p>}
  </>;
}

const reducedQuery = "(prefers-reduced-motion: reduce)";

// Match sh-coaching-enter (320ms, cubic-bezier(.22, 1, .36, 1)) on
// first entry. Invert its time axis for the same direct frames as the springs.
function coachingEntry(height) {
  const duration = 320;
  const frames = [height];
  for (let ms = 8; ms < duration; ms += 8) {
    let low = 0, high = 1;
    for (let i = 0; i < 16; i++) {
      const t = (low + high) / 2;
      const x = t * (0.66 + t * (-0.24 + 0.58 * t));
      if (x < ms / duration) low = t;
      else high = t;
    }
    frames.push(height * (1 - (low + high) / 2) ** 3);
  }
  frames.push(0);
  return { frames, duration };
}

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
    frames.push(position);
    if (elapsed > 0 && Math.abs(position - to) <= restDelta && Math.abs(position - previous) / 0.008 <= restSpeed) break;
    previous = position;
  }
  frames.push(to);
  return { frames, duration: (frames.length - 1) * 8 };
}

export function SalesActivitySheet({ activity, report, goal, icon, reduceMotion, dismiss, opener }) {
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
  // Start offscreen before the first paint. WebKit can hold the first
  // compositor keyframe even while the animation timeline advances.
  function shift(from, to, opening, entry = false) {
    cancelAnimationFrame(animation.current);
    const { frames, duration } = entry ? coachingEntry(from) : springFrames(from, to, opening);
    const node = surface.current;
    node.style.transform = `translateY(${from}px)`;
    let start;
    function paint(now) {
      start ??= now;
      const elapsed = now - start;
      if (elapsed >= duration) {
        node.style.transform = `translateY(${to}px)`;
        if (!opening) latest.current.dismiss();
        return;
      }
      const index = elapsed / 8;
      const i = Math.floor(index);
      const y = frames[i] + (frames[i + 1] - frames[i]) * (index - i);
      node.style.transform = `translateY(${y}px)`;
      animation.current = requestAnimationFrame(paint);
    }
    animation.current = requestAnimationFrame(paint);
  }
  function fade(from, to) {
    cancelAnimationFrame(backdropAnimation.current);
    const node = scrim.current;
    node.style.opacity = String(from);
    let start;
    function paint(now) {
      start ??= now;
      const progress = Math.min(1, (now - start) / 160);
      node.style.opacity = String(from + (to - from) * progress);
      if (progress < 1) backdropAnimation.current = requestAnimationFrame(paint);
    }
    backdropAnimation.current = requestAnimationFrame(paint);
  }
  function settle() {
    if (!motionOff()) return;
    cancelAnimationFrame(animation.current);
    cancelAnimationFrame(backdropAnimation.current);
    if (closing.current) latest.current.dismiss();
    else {
      surface.current.style.transform = "";
      scrim.current.style.opacity = "1";
    }
  }
  function close() {
    if (closing.current) return;
    closing.current = true;
    const drag = gesture.current;
    gesture.current = null;
    if (drag?.grip.hasPointerCapture(drag.id)) drag.grip.releasePointerCapture(drag.id);
    if (motionOff()) { latest.current.dismiss(); return; }
    fade(Number(getComputedStyle(scrim.current).opacity), 0);
    shift(translate(), offscreen(), false);
  }
  useLayoutEffect(() => {
    const node = dialog.current;
    const before = opener ?? document.activeElement;
    node.showModal();
    node.querySelector("[data-close]").focus({ preventScroll: true });
    if (!motionOff()) {
      fade(0, 1);
      shift(Math.ceil(parseFloat(getComputedStyle(surface.current).height)), 0, true, true);
    }
    const media = matchMedia(reducedQuery);
    media.addEventListener("change", settle);
    return () => {
      media.removeEventListener("change", settle);
      cancelAnimationFrame(animation.current);
      cancelAnimationFrame(backdropAnimation.current);
      node.close();
      if (before?.isConnected && before.getClientRects().length && !before.closest("[inert]"))
        before.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => { settle(); }, [reduceMotion]);

  return <dialog className="sales-activity-dialog" ref={dialog} aria-labelledby={title}
    onCancel={(event) => { event.preventDefault(); event.stopPropagation(); close(); }}>
    <div className="sales-activity-scrim" ref={scrim} onClick={close} aria-hidden="true" />
    <div className="sales-activity-surface" ref={surface}>
      <div className="sales-activity-grip" aria-hidden="true"
        onPointerDown={(event) => {
          if (closing.current || gesture.current || !event.isPrimary || event.button !== 0) return;
          const y = event.clientY;
          gesture.current = { id: event.pointerId, grip: event.currentTarget, offset: translate(),
            y, lastY: y, time: event.timeStamp, velocity: 0 };
          event.currentTarget.setPointerCapture(event.pointerId);
          cancelAnimationFrame(animation.current);
        }}
        onPointerMove={(event) => {
          const drag = gesture.current;
          if (closing.current || drag?.id !== event.pointerId) return;
          const elapsed = event.timeStamp - drag.time;
          if (elapsed > 0) drag.velocity = (event.clientY - drag.lastY) / elapsed;
          drag.lastY = event.clientY;
          drag.time = event.timeStamp;
          surface.current.style.transform = `translateY(${Math.max(0, drag.offset + event.clientY - drag.y)}px)`;
        }}
        onPointerUp={(event) => {
          const drag = gesture.current;
          if (closing.current || drag?.id !== event.pointerId) return;
          gesture.current = null;
          if (event.clientY - drag.y > 96 || (event.timeStamp - drag.time < 80 && drag.velocity > 0.55)) close();
          else if (motionOff()) surface.current.style.transform = "";
          else shift(translate(), 0, true);
        }}
        onPointerCancel={(event) => {
          if (closing.current || gesture.current?.id !== event.pointerId) return;
          gesture.current = null;
          if (motionOff()) surface.current.style.transform = "";
          else shift(translate(), 0, true);
        }}><span /></div>
      <header><h2 id={title}>{activity}</h2>
        <button type="button" data-close="" aria-label={`Close ${activity}`} onClick={close}>×</button>
      </header>
      <div className="sales-activity-content">
        <ActivityMetrics activity={activity} row={report} goal={goal} icon={icon} />
      </div>
    </div>
  </dialog>;
}
