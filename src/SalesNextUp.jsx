import React, { useLayoutEffect, useRef, useState } from "react";
import { useSalesBadge } from "./SalesBadgePicker.jsx";
import { badgeMask, badgePalettes } from "./sales-badge-choice.mjs";
import "./sales-next-up.css";

// v108 Prototype.tsx, 437–538 and 880–948, from the owner-provided source.
export const ROOM_SWEEP = "cubic-bezier(.22,.71,.22,1)";
export function RoomCuePix({ glyph, size }) {
  return <i className="room-cue-pix" aria-hidden="true" style={{
    "--room-cue-pix": `url(/sage/${glyph}.png)`, "--room-cue-size": `${size}px`,
  }} />;
}

const irisReturnAt = 1640;
const irisReturnDuration = 515;
const irisDuration = 2240;
const particles = [
  ["sparkle", "17%", "28%", "-9px", "-17px", "180ms", 23],
  ["bolt", "82%", "23%", "11px", "-18px", "240ms", 24],
  ["star", "87%", "45%", "12px", "-13px", "290ms", 26],
  ["dot", "14%", "54%", "-11px", "-10px", "340ms", 16],
  ["sparkle", "76%", "73%", "10px", "-16px", "390ms", 19],
  ["star", "23%", "75%", "-8px", "-12px", "420ms", 21],
];

// v108 demo.ts, roomOrigin and irisGeometry.
export function roomOrigin(from, to, cssWidth, cssHeight) {
  if (!from.width || !from.height || !to.width || !to.height) return null;
  return { x: (from.left - to.left) / (to.width / cssWidth || 1),
    y: (from.top - to.top) / (to.height / cssHeight || 1),
    sx: from.width / to.width, sy: from.height / to.height };
}
function irisGeometry(width, height, x, y) {
  const cx = Math.min(width, Math.max(0, x)), cy = Math.min(height, Math.max(0, y));
  return { x: cx, y: cy, r: Math.ceil(Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy))) + 2 };
}
function isInside(rect, box) {
  return rect?.width > 0 && rect.height > 0 && rect.top >= box.top &&
    rect.bottom <= box.bottom && rect.left >= box.left && rect.right <= box.right;
}
function railBadge(room, pane) {
  return room?.querySelector(pane === "corner" ? ".sf-pane-home.on .mc-pip.you" : ".sf-pane-floor.on .mcf-you");
}

function NextUpTakeover({ pulse, roomRef, finish, badge, particleMask }) {
  const badgeRef = useRef(null);
  const stage = useRef(null);
  const backdrop = useRef(null);

  useLayoutEffect(() => {
    const target = badgeRef.current, from = pulse.origin, layer = stage.current, reveal = backdrop.current;
    const original = railBadge(roomRef.current, pulse.pane);
    if (!target?.animate || !original || !layer || !reveal || !from) return;
    const hero = target.getBoundingClientRect();
    function transform(rect) {
      const m = roomOrigin(rect, hero, target.offsetWidth, target.offsetHeight);
      return m && `translate3d(${m.x}px,${m.y}px,0) scale(${m.sx},${m.sy})`;
    }
    function aperture(rect) {
      const box = layer.getBoundingClientRect(), scale = box.width / layer.offsetWidth || 1;
      const { x, y, r } = irisGeometry(layer.offsetWidth, layer.offsetHeight,
        (rect.left + rect.width / 2 - box.left) / scale, (rect.top + rect.height / 2 - box.top) / scale);
      return [0, r].map(radius => ({ clipPath: `circle(${radius}px at ${x}px ${y}px)` }));
    }
    const start = transform(from);
    if (!start) return;
    const moving = [];
    const opening = aperture(from);
    // Commit the source pose before asking the compositor to move a newly
    // mounted badge and clip layer. A nested frame leaves one paint opportunity.
    target.style.transform = start;
    reveal.style.clipPath = opening[0].clipPath;
    layer.dataset.irisPriming = "true";
    // A new compositing layer can leave implicit starts pending in WebKit.
    // Keep the badge and aperture on one document timeline timestamp.
    function startTogether(animations) {
      const startTime = target.ownerDocument.timeline?.currentTime;
      if (startTime == null) return;
      for (const animation of animations) {
        if (animation.playState === "running") animation.startTime = startTime;
      }
    }
    layer.dataset.roundTrip = "true";
    const name = original.querySelector("[data-queue-name]");
    const flyingName = target.querySelector(".next-iris-queue-name");
    if (name && flyingName && name.getBoundingClientRect().width > 0 && getComputedStyle(name).visibility === "visible") {
      flyingName.textContent = name.textContent;
      name.dataset.irisLifted = "true";
    }
    original.dataset.irisLifted = "true";
    const end = () => finish(pulse);
    const scroll = original.closest(".sf-scroll");
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    function returnToRail() {
      const landing = railBadge(roomRef.current, pulse.pane);
      const rect = landing?.getBoundingClientRect();
      if (landing !== original || !isInside(rect, layer.getBoundingClientRect())) return end();
      const last = transform(rect);
      if (!last) return end();
      const returning = target.animate([
        { transform: "none", boxShadow: getComputedStyle(target).boxShadow },
        { transform: last, boxShadow: "0 0 0 0 transparent" },
      ], { duration: irisReturnDuration, easing: "cubic-bezier(.46,.04,.21,1)", fill: "both" });
      const closing = reveal.animate(aperture(rect).reverse(),
        { duration: irisReturnDuration, easing: "cubic-bezier(.45,.05,.28,1)", fill: "both" });
      startTogether([returning, closing]);
      moving.push(returning, closing);
      layer.querySelectorAll(".next-up-wordmark,.next-iris-emblem,.next-iris-pix").forEach(el =>
        moving.push(el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }],
          { duration: 230, easing: "ease-out", fill: "forwards" })));
      returning.addEventListener("finish", end, { once: true });
      scroll?.addEventListener("scroll", end, { passive: true, once: true });
    }
    let launchFrame;
    let back;
    let fallback;
    function begin() {
      if (!target.isConnected || document.hidden || media.matches ||
          railBadge(roomRef.current, pulse.pane) !== original) return end();
      moving.push(
        target.animate([{ transform: start }, { transform: "none" }], { duration: 570, easing: ROOM_SWEEP, fill: "both" }),
        reveal.animate(opening, { duration: 570, easing: "cubic-bezier(.42,.08,.25,1)", fill: "both" }),
      );
      startTogether(moving);
      target.style.removeProperty("transform");
      reveal.style.removeProperty("clip-path");
      delete layer.dataset.irisPriming;
      back = window.setTimeout(returnToRail, irisReturnAt);
      fallback = window.setTimeout(end, irisDuration);
    }
    const primeFrame = requestAnimationFrame(() => { launchFrame = requestAnimationFrame(begin); });
    const onVisibility = () => { if (document.hidden) end(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("resize", end, { once: true });
    media.addEventListener("change", end, { once: true });
    return () => {
      cancelAnimationFrame(primeFrame);
      if (launchFrame != null) cancelAnimationFrame(launchFrame);
      window.clearTimeout(back);
      window.clearTimeout(fallback);
      document.removeEventListener("visibilitychange", onVisibility);
      target.style.removeProperty("transform");
      reveal.style.removeProperty("clip-path");
      delete layer.dataset.irisPriming;
      window.removeEventListener("resize", end);
      media.removeEventListener("change", end);
      scroll?.removeEventListener("scroll", end);
      moving.forEach(animation => animation.cancel());
      delete original.dataset.irisLifted;
      if (name) delete name.dataset.irisLifted;
      if (flyingName) flyingName.textContent = "";
    };
  }, [pulse, roomRef, finish]);

  return <div ref={stage} className="next-up-takeover" data-look="iris" aria-hidden="true" inert="">
    <div className="next-iris-backdrop" ref={backdrop}>
      {particles.map(([glyph, left, top, drift, lift, delay, size], i) => <span key={i} className="next-iris-pix"
        style={{ left, top, "--float-x": drift, "--float-y": lift, "--float-delay": delay }}>
        {particleMask && (i === 0 || i === 4) ? <span className="next-iris-owned-pix"
          style={{ "--next-iris-mask": particleMask, "--next-iris-size": size + "px" }} /> : <RoomCuePix glyph={glyph} size={size} />}
      </span>)}
    </div>
    <div className="next-up-horizon"><i /><i /><i /></div>
    <div className="next-up-board">
      <div className="next-iris-emblem"><i /><i /></div>
      <div className="next-up-badge owned-badge" ref={badgeRef}>{badge}<span className="next-iris-queue-name" /></div>
      <div className="next-up-wordmark"><span><RoomCuePix glyph="target" size={16} /> Live Floor</span><strong>You’re up</strong></div>
    </div>
  </div>;
}

export function SalesNextUp({ scope, position, eligible, visible, blocked, reduced, disabled, buttonRef, badge, onGrab, roomRef, pane }) {
  const choice = useSalesBadge()?.choice;
  const palette = badgePalettes[choice?.color] ?? badgePalettes.Yellow;
  const previous = useRef(null);
  const [pulse, setPulse] = useState(null);
  const [pressed, setPressed] = useState(false);
  const viewport = useRef(null);
  const finish = React.useCallback(finished => setPulse(current => current === finished ? null : current), []);

  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { scope, position, pane };
    if (!eligible || !visible || blocked || reduced || before?.pane !== pane || before?.scope !== scope) {
      setPulse(null);
      return;
    }
    if (before.position === "next" || position !== "next") return;
    const origin = railBadge(roomRef.current, pane)?.getBoundingClientRect();
    const frame = viewport.current?.getBoundingClientRect();
    if (frame && isInside(origin, frame) && typeof Element.prototype.animate === "function") setPulse({ scope, pane, origin });
  }, [scope, position, eligible, visible, blocked, reduced, pane, roomRef]);

  if (!eligible || !visible) return null;
  const revealing = pulse?.scope === scope && pulse?.pane === pane && !reduced && !blocked;
  return <div ref={viewport} className="sales-next-up-viewport" data-reduced-motion={reduced ? "true" : undefined}
    style={{ "--badge-fill": palette.fill, "--badge-rim": palette.rim, "--badge-ink": palette.ink, "--badge-night": palette.night }}>
    <button ref={buttonRef} className="grab-next" type="button" hidden={blocked} disabled={disabled}
      data-pressed={pressed && !reduced && !blocked ? "true" : undefined}
      onPointerDown={event => { if (event.button === 0) setPressed(true); }}
      onPointerUp={() => setPressed(false)} onPointerCancel={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)} onBlur={() => setPressed(false)}
      onKeyDown={event => { if (event.key === "Enter" || event.key === " ") setPressed(true); }}
      onKeyUp={() => setPressed(false)}
      onClick={event => { setPressed(false); onGrab(event.currentTarget); }}>
      <span className="grab-next-stamp"><RoomCuePix glyph="take" size={25} /></span>
      <strong>Grab the next up</strong>
      <span className="grab-next-arrow"><RoomCuePix glyph="arrow" size={17} /></span>
    </button>
    {revealing && <NextUpTakeover pulse={pulse} roomRef={roomRef} finish={finish}
      badge={badge} particleMask={badgeMask(choice?.icon)} />}
  </div>;
}
