import React, { useState } from "react";
import { useSalesBadge } from "./SalesBadgePicker.jsx";
import { badgePalettes } from "./sales-floor-palette.mjs";
import "./sales-next-up.css";

// v108 Prototype.tsx, 437–538 and 880–948, from the owner-provided source.
export const ROOM_SWEEP = "cubic-bezier(.22,.71,.22,1)";
export function RoomCuePix({ glyph, size }) {
  return <i className="room-cue-pix" aria-hidden="true" style={{
    "--room-cue-pix": `url(/sage/${glyph}.png)`, "--room-cue-size": `${size}px`,
  }} />;
}
// v108 demo.ts, roomOrigin.
export function roomOrigin(from, to, cssWidth, cssHeight) {
  if (!from.width || !from.height || !to.width || !to.height) return null;
  return { x: (from.left - to.left) / (to.width / cssWidth || 1),
    y: (from.top - to.top) / (to.height / cssHeight || 1),
    sx: from.width / to.width, sy: from.height / to.height };
}
export function SalesNextUp({ blocked, reduced, disabled, buttonRef, onGrab }) {
  const choice = useSalesBadge()?.choice;
  const palette = badgePalettes[choice?.color] ?? badgePalettes.Yellow;
  const [pressed, setPressed] = useState(false);
  return <div className="sales-next-up-viewport" data-reduced-motion={reduced ? "true" : undefined}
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
  </div>;
}
