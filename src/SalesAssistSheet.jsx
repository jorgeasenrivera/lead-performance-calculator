import React, { useLayoutEffect, useRef } from "react";
import "./sales-assist-sheet.css";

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

export function SalesAssistSheet({ kind, reduce, dismiss, children }) {
  const modal = useRef(null);
  const surface = useRef(null);
  const motion = useRef(null);
  const closing = useRef(false);
  const title = kind === "to" ? "Ask for a T.O." : "Ask for a Flyby";

  function glide(open) {
    const panel = surface.current;
    const distance = panel.offsetHeight + 36;
    const from = open ? distance : panel.getBoundingClientRect().bottom - modal.current.getBoundingClientRect().bottom;
    motion.current?.cancel();
    const target = open ? 0 : distance;
    panel.style.transform = "translateY(" + target + "px)";
    if (reduce) {
      if (!open) dismiss();
      return;
    }
    const { frames, duration } = springFrames(from, target, open);
    const animation = panel.animate(frames.map(y => ({ transform: "translateY(" + y + "px)" })), duration);
    motion.current = animation;
    animation.onfinish = () => {
      if (motion.current !== animation) return;
      motion.current = null;
      if (!open) dismiss();
    };
  }
  function close() {
    if (closing.current) return;
    closing.current = true;
    modal.current.dataset.closing = "";
    glide(false);
  }
  useLayoutEffect(() => {
    const dialog = modal.current;
    const opener = document.activeElement;
    dialog.showModal();
    glide(true);
    return () => {
      motion.current?.cancel();
      motion.current = null;
      dialog.close();
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  useLayoutEffect(() => { if (reduce) motion.current?.finish(); }, [reduce]);

  return <dialog className="sales-ask" ref={modal} aria-label={title} data-sales-reduce-motion={reduce ? "" : undefined}
    onClickCapture={e => { if (closing.current) e.stopPropagation(); }}
    onCancel={e => { e.preventDefault(); close(); }}
    onClick={e => { if (e.target === modal.current) close(); }}>
    <section ref={surface} className="fba-sheet ask" data-assist-kind={kind}>
      <header><h2>{title}</h2><button type="button" aria-label="Close" onClick={close}>×</button></header>
      <div className="sales-ask-scroll">{children}</div>
    </section>
  </dialog>;
}
