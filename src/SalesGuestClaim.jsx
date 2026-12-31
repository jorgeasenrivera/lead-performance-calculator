import React, { useLayoutEffect, useRef } from "react";
import { ROOM_SWEEP, RoomCuePix, roomOrigin } from "./SalesNextUp.jsx";
import { useSalesBadge } from "./SalesBadgePicker.jsx";
import { badgePalettes } from "./sales-floor-palette.mjs";
import { FloorGuestPix } from "./SalesFloorGuestPix.jsx";
import "./sales-guest-claim.css";

// v108 Prototype.tsx 628–645 and 2079–2085. Native modal supplies the focus trap;
// the room still owns the claim mutation and restores focus to the trigger.
export function SalesGuestClaim({ onConfirm, onClose, reduced }) {
  const modal = useRef(null);
  const heading = useRef(null);
  useLayoutEffect(() => {
    const dialog = modal.current;
    dialog.showModal();
    heading.current?.focus({ preventScroll: true });
    return () => dialog.close();
  }, []);
  return <dialog ref={modal} className="room-confirm-popup" data-claim="guest" data-reduced={reduced}
    aria-labelledby="sales-claim-title" aria-describedby="sales-claim-description"
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => {
      const rect = modal.current.getBoundingClientRect();
      if (event.target === modal.current && (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom)) onClose();
    }}>
    <span className="room-claim-emblem" aria-hidden="true"><FloorGuestPix glyph="handshake" size={37} /></span>
    <h2 id="sales-claim-title" ref={heading} tabIndex={-1}>Grab the next up?</h2>
    <p className="hint" id="sales-claim-description">You’ll step out of the Up line while you’re with them.</p>
    <div className="room-confirm-actions">
      <button type="button" className="room-claim-action" onClick={onConfirm}><RoomCuePix glyph="take" size={23} /><span>Grab the next up</span></button>
      <button type="button" className="room-confirm-back" onClick={onClose}><FloorGuestPix glyph="arrowleft" size={16} />Go back</button>
    </div>
  </dialog>;
}

const roomParts = ".mcf-track, .mcf-pip[data-id], .v108-room-heading";
function partKey(node) {
  return node.dataset.id ?? (node.matches(".mcf-track") ? "surface" : "room-title");
}
export function captureGuestMove(room, pane, reduced) {
  if (reduced) return null;
  const marker = room?.querySelector(pane === "corner" ? ".sf-pane-home.on .mc-pip.you" : ".sf-pane-floor.on .mcf-you");
  const box = marker?.getBoundingClientRect();
  const viewport = marker?.closest(".sf-scroll")?.getBoundingClientRect();
  const origin = box?.width > 0 && viewport && box.top >= viewport.top - 1 && box.bottom <= viewport.bottom + 1 ? box : null;
  const floor = room?.querySelector(".sf-pane-floor.on");
  const parts = new Map(floor ? [...floor.querySelectorAll(roomParts)].map(node => [partKey(node), node.getBoundingClientRect()]) : []);
  return { origin, parts };
}

// v108 demo.ts roomStatusFlight, the active Floor (right-edge) path.
function roomStatusFlight(from, to, rightEdge) {
  const dy = to.y - from.y;
  const bend = Math.min(35, Math.max(14, Math.abs(dy) * .23));
  const swing = Math.max(from.x + 5, Math.min(rightEdge - from.size * .32, from.x + Math.max(22, bend)));
  return [
    { ...from, offset: 0 },
    { x: swing, y: from.y + dy * .055, size: from.size * .92, offset: .24 },
    { x: Math.max(to.x + 7, swing - (swing - to.x) * .65), y: from.y + dy * .64, size: from.size + (to.size - from.size) * .72, offset: .65 },
    { ...to, offset: 1 },
  ];
}

export function SalesGuestVisual({ badge, cue, reduced }) {
  const heading = useRef(null);
  const destination = useRef(null);
  const stage = useRef(null);
  const traveler = useRef(null);
  const path = useRef(null);
  const visual = useRef(null);
  const choice = useSalesBadge()?.choice;
  const palette = badgePalettes[choice?.color] ?? badgePalettes.Yellow;

  // v108 Prototype.tsx 1238–1299. The caller only supplies an accepted claim.
  useLayoutEffect(() => {
    if (!cue) return;
    heading.current?.focus({ preventScroll: true });
    if (reduced || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const layer = stage.current, token = traveler.current, line = path.current, end = destination.current;
    const status = visual.current;
    const floor = status?.closest(".sf-pane-floor");
    const animations = [];
    if (floor && cue.move) for (const part of floor.querySelectorAll(roomParts)) {
      const key = partKey(part), from = cue.move.parts.get(key);
      const map = from && roomOrigin(from, part.getBoundingClientRect(), part.offsetWidth, part.offsetHeight);
      if (!map || !part.animate) continue;
      const scale = key === "surface" ? `${map.sx},${map.sy}` : Math.sqrt(map.sx * map.sy);
      animations.push(part.animate([
        { transformOrigin: "top left", transform: `translate3d(${map.x}px,${map.y}px,0) scale(${scale})` },
        { transformOrigin: "top left", transform: "none" },
      ], { duration: 475, easing: ROOM_SWEEP }));
    }
    layer.hidden = false;
    const box = end.getBoundingClientRect(), frame = layer.getBoundingClientRect();
    const scale = frame.width / layer.offsetWidth;
    const origin = cue.move?.origin;
    function clear() {
      end.style.removeProperty("visibility");
      layer.hidden = true;
    }
    if (origin && box.width > 0 && scale > 0 && token.animate) {
      const point = rect => ({ x: (rect.left + rect.width / 2 - frame.left) / scale,
        y: (rect.top + rect.height / 2 - frame.top) / scale, size: Math.min(rect.width, rect.height) / scale });
      const points = roomStatusFlight(point(origin), point(box), frame.width / scale);
      const [a, b, c, d] = points;
      line.setAttribute("d", `M${a.x} ${a.y} Q${b.x} ${a.y} ${b.x} ${b.y} Q${c.x} ${c.y} ${d.x} ${d.y}`);
      line.ownerSVGElement.setAttribute("viewBox", `0 0 ${frame.width / scale} ${frame.height / scale}`);
      end.style.visibility = "hidden";
      layer.hidden = false;
      const flight = token.animate(points.map(p => ({ offset: p.offset,
        transform: `translate3d(${p.x}px,${p.y}px,0) translate(-50%,-50%) scale(${p.size / 38})` })),
      { duration: 535, easing: "cubic-bezier(.31,.62,.19,1)", fill: "both" });
      animations.push(flight, line.animate([{ strokeDashoffset: 1, opacity: .25 },
        { strokeDashoffset: 0, opacity: .8, offset: .8 }, { strokeDashoffset: 0, opacity: 0 }],
      { duration: 555, easing: ROOM_SWEEP }));
      flight.onfinish = () => {
        clear();
        status.dataset.arrived = "true";
        const pulse = status.animate([{ transform: "scale(.982)" }, { transform: "scale(1.022)" },
          { transform: "scale(1)" }], { duration: 230, easing: ROOM_SWEEP });
        if (pulse) animations.push(pulse);
      };
    } else clear();
    function stop() {
      animations.forEach(animation => animation.cancel());
      status.removeAttribute("data-arrived");
      clear();
    }
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    media.addEventListener("change", stop);
    return () => { media.removeEventListener("change", stop); stop(); };
  }, [cue, reduced]);

  return <div className="v108-guest-claim" style={{ "--badge-fill": palette.fill, "--badge-rim": palette.rim, "--badge-ink": palette.ink }}>
    <div ref={visual} className="service-status guest-visual" data-kind="floor">
      {cue && !reduced && <span className="room-claim-flare" data-claim="guest" aria-hidden="true"><i /><i /></span>}
      <div className="guest-meeting">
        <span ref={destination} className="service-person owned-badge" aria-hidden="true">{badge}</span>
        <span className="guest-handshake" aria-hidden="true"><FloorGuestPix glyph="handshake" size={38} /></span>
        <span className="guest-avatar" aria-hidden="true"><FloorGuestPix glyph="user" size={33} /></span>
      </div>
      <h2 ref={heading} tabIndex={-1} data-guest-heading>With a guest</h2>
      {cue && <span className="mc-video-sr" role="status">Guest accepted.</span>}
    </div>
    <div ref={stage} className="service-flight" hidden aria-hidden="true">
      <svg className="service-trace" aria-hidden="true"><path ref={path} pathLength="1" /></svg>
      <b ref={traveler} className="service-traveler owned-badge">{badge}</b>
    </div>
  </div>;
}
