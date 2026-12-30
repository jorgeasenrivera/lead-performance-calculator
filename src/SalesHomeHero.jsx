import React, { useLayoutEffect, useRef } from "react";

const travelMs = 250;

// Evaluate the previous Home track's cubic-bezier(.25, .1, .35, 1).
function trackEase(progress) {
  let low = 0;
  let high = 1;
  for (let step = 0; step < 14; step++) {
    const t = (low + high) / 2;
    const inv = 1 - t;
    const x = 3 * inv * inv * t * .25 + 3 * inv * t * t * .35 + t * t * t;
    if (x < progress) low = t;
    else high = t;
  }
  const t = (low + high) / 2;
  return 3 * (1 - t) ** 2 * t * .1 + 3 * (1 - t) * t * t + t * t * t;
}

export function SalesHomeHero({ mode, reduce, pace, position }) {
  const track = useRef(null);
  const shown = useRef(mode === "position" ? 1 : 0);

  useLayoutEffect(() => {
    const node = track.current;
    const from = shown.current;
    const to = mode === "position" ? 1 : 0;
    const paint = fraction => {
      shown.current = fraction;
      node.style.transform = `translateX(${-100 * fraction}%)`;
    };
    if (reduce || from === to) {
      paint(to);
      return;
    }

    // Use one frame clock for both panels. In WebKit the CSS transition
    // could advance its clock without moving the track until the final frame.
    let start;
    let frame;
    const duration = travelMs * Math.abs(to - from);
    const tick = timestamp => {
      start ??= timestamp;
      const elapsed = timestamp - start;
      if (elapsed >= duration) {
        paint(to);
        return;
      }
      if (elapsed > 0) paint(from + (to - from) * trackEase(elapsed / duration));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [mode, reduce]);

  return (
    <div className="sh-hero-window">
      <div className="sh-hero-track" ref={track} data-mode={mode} data-still={reduce || undefined}>
        <div className="sh-hero-panel" inert={mode === "pace" ? undefined : ""} aria-hidden={mode !== "pace"}>{pace}</div>
        <div className="sh-hero-panel" inert={mode === "position" ? undefined : ""} aria-hidden={mode !== "position"}>{position}</div>
      </div>
    </div>
  );
}
