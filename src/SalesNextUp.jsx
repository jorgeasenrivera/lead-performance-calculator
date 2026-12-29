import React, { useEffect, useRef, useState } from "react";
import "./sales-next-up.css";

const duration = 2160;
const particles = [
  ["sparkle", 17, 28, 180, 23, -9, -17],
  ["bolt", 82, 23, 240, 24, 11, -18],
  ["star", 87, 45, 290, 26, 12, -13],
  ["dot", 14, 54, 340, 16, -11, -10],
  ["sparkle", 76, 73, 390, 19, 10, -16],
  ["star", 23, 75, 420, 21, -8, -12],
];

export function SalesNextUp({ scope, position, eligible, visible, blocked, reduced, disabled, buttonRef, badge, Icon, onGrab }) {
  const previous = useRef(null);
  const [reveal, setReveal] = useState(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = { scope, position };
    if (!eligible || !visible || blocked || reduced) {
      setReveal(null);
      return;
    }
    if (scope && before?.scope === scope && before.position === "waiting" && position === "next") {
      setReveal(scope);
    }
  }, [scope, position, eligible, visible, blocked, reduced]);

  useEffect(() => {
    if (reveal == null) return;
    const timer = setTimeout(() => setReveal(null), duration);
    return () => clearTimeout(timer);
  }, [reveal]);

  if (!eligible || !visible) return null;
  return <div className="sales-next-up-viewport">
    {reveal === scope && !reduced && !blocked && <div className="next-up-takeover" data-look="iris" aria-hidden="true" inert="">
      <div className="next-iris-backdrop" />
      {particles.map(([glyph, x, y, delay, size, dx, dy], index) => <i key={index}
        className="next-iris-pix" style={{ left: x + "%", top: y + "%", "--float-delay": delay + "ms",
          "--float-x": dx + "px", "--float-y": dy + "px" }}><Icon glyph={glyph} size={size} /></i>)}
      <div className="next-up-board">
        <div className="next-iris-emblem"><i /><i /></div>
        <div className="next-up-badge">{badge}<span className="next-iris-queue-name">You</span></div>
        <div className="next-up-wordmark"><span><Icon glyph="target" size={16} />Live Floor</span><strong>You’re up</strong></div>
      </div>
    </div>}
    <button ref={buttonRef} className="grab-next" type="button" hidden={blocked} disabled={disabled} onClick={onGrab}>
      <span className="grab-next-stamp"><Icon glyph="take" size={25} /></span>
      <strong>Grab the next up</strong>
      <span className="grab-next-arrow"><Icon glyph="arrow" size={17} /></span>
    </button>
  </div>;
}
