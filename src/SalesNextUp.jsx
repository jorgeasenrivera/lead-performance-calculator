import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSalesBadge } from "./SalesBadgePicker.jsx";
import { badgeColors, badgeMask } from "./sales-badge-choice.mjs";
import "./sales-next-up.css";

// The reference exposes 2.16s for the overall reveal, but not the badge’s JS timing.
const liftMs = 420;
const holdMs = 1320;
const returnMs = 420;
const flightEasing = "cubic-bezier(.21,.75,.25,1)";

function markerRect(marker) {
  if (!marker?.isConnected) return null;
  const box = marker.getBoundingClientRect();
  const window = marker.ownerDocument.defaultView;
  if (!window || box.width <= 0 || box.height <= 0 || box.left < 0 || box.top < 0 ||
      box.right > window.innerWidth || box.bottom > window.innerHeight) return null;
  return box;
}

function fromMarker(marker, center) {
  return `translate(${marker.left - center.left}px, ${marker.top - center.top}px) scale(${marker.width / center.width}, ${marker.height / center.height})`;
}
const particles = [
  ["sparkle", 17, 28, 180, 23, -9, -17],
  ["bolt", 82, 23, 240, 24, 11, -18],
  ["star", 87, 45, 290, 26, 12, -13],
  ["dot", 14, 54, 340, 16, -11, -10],
  ["sparkle", 76, 73, 390, 19, 10, -16],
  ["star", 23, 75, 420, 21, -8, -12],
];

export function SalesNextUp({ scope, position, eligible, visible, blocked, reduced, disabled, buttonRef, badge, Icon, onGrab, roomRef, pane }) {
  const choice = useSalesBadge()?.choice;
  const fill = badgeColors[choice?.color];
  const customColor = fill && choice.color !== "Yellow";
  const previous = useRef(null);
  const flyingBadge = useRef(null);
  const queueName = useRef(null);
  const [reveal, setReveal] = useState(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = { scope, position, pane };
    if (!eligible || !visible || blocked || reduced || before?.pane !== pane || before?.scope !== scope) {
      setReveal(null);
      return;
    }
    if (scope && before?.scope === scope && before.position === "waiting" && position === "next") {
      setReveal({ scope, pane });
    }
  }, [scope, position, eligible, visible, blocked, reduced, pane]);

  useLayoutEffect(() => {
    if (reveal == null || reveal.scope !== scope || reveal.pane !== pane || !eligible || !visible || reduced || blocked) return;
    const room = roomRef?.current;
    const selector = pane === "corner" ? ".sf-pane-home.on .mc-pip.you" : ".sf-pane-floor.on .mcf-you";
    const marker = room?.querySelector(selector);
    const badge = flyingBadge.current;
    const name = queueName.current;
    const origin = markerRect(marker);
    const center = badge?.getBoundingClientRect();
    const motion = badge?.ownerDocument.defaultView.matchMedia("(prefers-reduced-motion: reduce)");
    if (!origin || !center?.width || !center.height || !badge.animate || motion?.matches) {
      setReveal(null);
      return;
    }

    const window = badge.ownerDocument.defaultView;
    let ended = false;
    let timer;
    let flight;
    function stop() {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      badge.style.visibility = "hidden";
      flight?.cancel();
      marker.removeAttribute("data-iris-lifted");
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss, true);
      motion?.removeEventListener("change", dismiss);
    }
    function dismiss() {
      if (ended) return;
      stop();
      setReveal(null);
    }

    badge.style.removeProperty("visibility");
    marker.setAttribute("data-iris-lifted", "true");
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss, true);
    motion?.addEventListener("change", dismiss);
    flight = badge.animate([{ transform: fromMarker(origin, center) }, { transform: "none" }],
      { duration: liftMs, easing: flightEasing, fill: "both" });
    flight.finished.then(() => {
      if (ended) return;
      badge.dataset.irisArrived = "true";
      if (name) name.textContent = "You";
      timer = setTimeout(() => {
        if (ended) return;
        const destination = room.querySelector(selector) === marker && markerRect(marker);
        if (!destination) return dismiss();
        delete badge.dataset.irisArrived;
        if (name) name.textContent = "";
        flight.cancel();
        flight = badge.animate([{ transform: "none" }, { transform: fromMarker(destination, center) }],
          { duration: returnMs, easing: flightEasing, fill: "both" });
        flight.finished.then(dismiss, dismiss);
      }, holdMs);
    }, dismiss);
    return stop;
  }, [reveal, scope, eligible, visible, blocked, reduced, pane, roomRef]);

  if (!eligible || !visible) return null;
  const revealing = reveal != null && reveal.scope === scope && reveal.pane === pane && !reduced && !blocked;
  const particleMask = badgeMask(choice?.icon);
  return <div className="sales-next-up-viewport" data-custom-badge={customColor ? "true" : undefined}
    data-badge-color={choice?.color} data-revealing={revealing ? "true" : undefined}
    data-reduced-motion={reduced ? "true" : undefined}
    style={customColor ? { "--badge-fill": fill } : undefined}>
    {revealing && <div className="next-up-takeover" data-look="iris" data-round-trip="true" aria-hidden="true" inert="">
      <div className="next-iris-backdrop" />
      {particles.map(([glyph, x, y, delay, size, dx, dy], index) => <i key={index}
        className="next-iris-pix" style={{ left: x + "%", top: y + "%", "--float-delay": delay + "ms",
          "--float-x": dx + "px", "--float-y": dy + "px" }}>{index === 0 && particleMask ? <span className="next-iris-owned-pix"
            style={{ "--next-iris-mask": particleMask, "--next-iris-size": size + "px" }} /> :
            <Icon glyph={glyph} size={size} />}</i>)}
      <div className="next-up-board">
        <div className="next-iris-emblem"><i /><i /></div>
        <div className="next-up-badge" ref={flyingBadge}>{badge}<span className="next-iris-queue-name" ref={queueName} /></div>
        <div className="next-up-wordmark"><span><Icon glyph="target" size={16} />Live Floor</span><strong>You’re up</strong></div>
      </div>
    </div>}
    <button ref={buttonRef} className="grab-next" type="button" hidden={blocked} disabled={disabled || revealing} onClick={onGrab}>
      <span className="grab-next-stamp"><Icon glyph="take" size={25} /></span>
      <strong>Grab the next up</strong>
      <span className="grab-next-arrow"><Icon glyph="arrow" size={17} /></span>
    </button>
  </div>;
}
