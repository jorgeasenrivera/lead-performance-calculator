import React from "react";
import { RoomCuePix, irisEase } from "./SalesNextUp.jsx";
import "./sales-floor-entry.css";

// Capture before React swaps the wrapped Join label for a shorter pending
// label. scrollTop can be fractional at text zoom, unlike scrollHeight.
function retainScroll(pane) {
  if (!pane) return;
  const offset = Math.min(pane.scrollTop, pane.scrollHeight - pane.clientHeight + 1);
  if (offset > 0) pane.style.setProperty("--floor-join-offset", Math.ceil(offset) + "px");
  else pane.style.removeProperty("--floor-join-offset");
}

export function SalesFloorEntry({ active, reduced, busy, badge, rail, closed, closedHint, join, doorNote }) {
  const entry = React.useRef(null);
  React.useLayoutEffect(() => {
    const pane = entry.current.closest(".sf-scroll");
    if (!pane) return;
    // The pane survives the keyed scene change. Keep only the range in use
    // so the browser cannot clamp a scrolled Join to the top on acknowledgment.
    if (!active || !busy) {
      pane.style.removeProperty("--floor-join-offset");
      return;
    }
    const remember = () => retainScroll(pane);
    remember();
    pane.addEventListener("scroll", remember);
    return () => pane.removeEventListener("scroll", remember);
  }, [active, busy]);
  const outside = !!doorNote && !doorNote.allow;
  const lamps = <span className="floor-entry-lamps"><i /><i /><i /></span>;
  return <section ref={entry} className="v108-floor-entry-stage">
    {rail && <div className="v108-floor-rail floor-up-compact" role="group" aria-label="Up line">{rail}</div>}
    <div className="floor-entry" data-still={!active || reduced} data-outside={outside}>
      <div className="floor-entry-pass" aria-hidden="true">
        {lamps}<span className="floor-entry-badge">{badge}</span>{lamps}
      </div>
      <h2>{closed || "Off the floor"}</h2>
      <p>{closed ? closedHint : (!join ? "Your name is not on today's roster. Ask the desk." :
        outside ? "Return to the lot to join." : "Take your spot in the Up line.")}</p>
      {outside && <div className="sf-door sf-door-no" role="status"><b>Not on the lot yet</b><span>{doorNote.note}</span></div>}
      {join && <button type="button" className="floor-join" disabled={busy}
        onClickCapture={event => retainScroll(event.currentTarget.closest(".sf-scroll"))} onClick={join}>
        <strong>{busy ? "Checking…" : "Join the floor"}</strong>
        <RoomCuePix glyph="arrow" size={19} />
      </button>}
    </div>
  </section>;
}

// v108 UpLine, Prototype.tsx 310–371. The mounted compact track positions its
// badges with transform, so animate the separate translate channel in local px.
export function arriveOnFloor(room) {
  const rail = room?.querySelector(".sf-pane-floor.on .v108-floor-rail .mcf-track");
  const badge = rail?.querySelector(".mcf-you");
  if (!badge?.animate || !rail.offsetWidth || document.hidden) return;
  const rim = rail.getBoundingClientRect();
  const scale = rim.width / rail.offsetWidth;
  const face = badge.getBoundingClientRect();
  const frame = room.getBoundingClientRect();
  if (!(scale > 0 && face.width > 0 && face.right > frame.left && face.left < frame.right)) return;
  const distance = (face.right - frame.left) / scale + 4;
  const brake = Math.min(14, distance / 2);
  const approach = (distance - brake) / (80 / 400);
  const duration = approach + 145;
  // In WebKit a finished translate animation can briefly reapply its
  // first frame under zoom. Hold the initial pose synchronously and remove
  // the offset only at the measured destination.
  let start, frameId;
  function place(offset) { badge.style.translate = -offset + "px 0"; }
  function paint(now) {
    if (!badge.isConnected || document.hidden) return cancel();
    start ??= now;
    const elapsed = now - start;
    if (elapsed >= duration) {
      badge.style.removeProperty("translate");
      return;
    }
    place(elapsed < approach ? distance - elapsed * (80 / 400) :
      brake * (1 - irisEase((elapsed - approach) / 145, [.32, .65, .44, 1])));
    frameId = requestAnimationFrame(paint);
  }
  place(distance);
  frameId = requestAnimationFrame(paint);
  const glow = rail.animate([{ boxShadow: "none" }, { boxShadow: "0 0 14px #a4d8a85c" },
    { boxShadow: "none" }], { duration: 720, easing: "ease-out" });
  const animations = [glow];
  const ahead = [...rail.querySelectorAll(".mcf-pip:not(.bh)")].reverse();
  ahead.forEach((el, i) => {
    const delay = 315 + Math.min(155, i * 76) + Math.max(0, Math.round(approach + 70) - 315);
    if (el.classList.contains("hd")) {
      const rect = el.getBoundingClientRect();
      const radius = Math.min(rim.height / 2, rim.width);
      const faceRadius = Math.max(rect.width, rect.height) / 2;
      const clearance = Math.max(0, radius - parseFloat(getComputedStyle(rail).borderRightWidth) * scale - faceRadius);
      const dy = (rect.top + rect.bottom - rim.top - rim.bottom) / 2;
      const tangent = rim.right - radius + Math.sqrt(Math.max(0, clearance ** 2 - dy ** 2)) + faceRadius;
      const shift = Math.max(0, (tangent - rect.right) / scale);
      const press = { translate: shift + "px 0", scale: ".9 1", transformOrigin: "right center" };
      const bump = el.animate([{}, { ...press, offset: .33 }, { ...press, offset: .47 }, {}],
        { duration: 380, delay, easing: "ease-in-out" });
      bump.id = "queue-front-rim-press";
      animations.push(bump);
    } else {
      animations.push(el.animate([{}, { translate: "13px 0", scale: ".86 1.075", offset: .25 },
        { translate: "10px 0", scale: ".92 1.03", offset: .48 }, { translate: "-3.1px 0", scale: "1.035", offset: .76 },
        {}], { duration: 440, delay, easing: "linear" }));
    }
  });
  const cancel = () => {
    document.removeEventListener("visibilitychange", cancel);
    window.removeEventListener("resize", cancel);
    cancelAnimationFrame(frameId);
    badge.style.removeProperty("translate");
    animations.forEach(a => a.cancel());
  };
  document.addEventListener("visibilitychange", cancel);
  window.addEventListener("resize", cancel);
  return cancel;
}
