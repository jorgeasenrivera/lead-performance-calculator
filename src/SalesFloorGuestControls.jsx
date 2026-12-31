import React, { useId, useLayoutEffect, useRef } from "react";
import { FloorGuestPix } from "./SalesFloorGuestPix.jsx";
import { RoomCuePix } from "./SalesNextUp.jsx";
import "./sales-floor-guest-controls.css";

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

export function FloorGuestSheet({ title, children, onClose, reduced, assistKind }) {
  const id = useId();
  const modal = useRef(null);
  const motion = useRef({ frame: 0, offset: 0, closing: false });
  const table = !assistKind;
  const slide = (opening, done) => {
    const dialog = modal.current;
    const state = motion.current;
    cancelAnimationFrame(state.frame);
    const edge = dialog.offsetHeight + 36;
    const { frames, duration } = springFrames(opening ? edge : state.offset, opening ? 0 : edge, opening);
    const paint = y => {
      state.offset = y;
      dialog.style.transform = y ? "translateY(" + y + "px)" : "";
    };
    paint(frames[0]);
    const start = performance.now();
    const tick = now => {
      const elapsed = Math.max(0, now - start);
      paint(frames[Math.min(frames.length - 1, Math.floor(elapsed / 8))]);
      if (elapsed < duration) state.frame = requestAnimationFrame(tick);
      else done?.();
    };
    state.frame = requestAnimationFrame(tick);
  };
  const dismiss = () => {
    if (!table || reduced) return onClose();
    if (motion.current.closing) return;
    motion.current.closing = true;
    modal.current.dataset.closing = "true";
    slide(false, onClose);
  };
  useLayoutEffect(() => {
    const dialog = modal.current;
    const origin = document.activeElement;
    dialog.showModal();
    if (table && !reduced) slide(true);
    return () => {
      cancelAnimationFrame(motion.current.frame);
      dialog.close();
      if (origin?.isConnected) origin.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={modal} className="v108-floor-guest-sheet" data-assist-kind={assistKind} data-reduced={reduced} aria-labelledby={id}
    onCancel={event => { event.preventDefault(); dismiss(); }}
    onClickCapture={event => { if (motion.current.closing) event.stopPropagation(); }}
    onClick={event => {
      if (event.target === event.currentTarget && event.clientY < event.currentTarget.getBoundingClientRect().top) dismiss();
    }}>
    <header><h2 id={id}>{title}</h2><button type="button" aria-label="Close" onClick={dismiss}>×</button></header>
    {table ? children(dismiss) : children}
  </dialog>;
}

export function FloorTableKey({ label, onOpen }) {
  return <button type="button" className="v108-seat-open" onClick={onOpen}>
    <i aria-hidden="true"><RoomCuePix glyph="target" size={23} /></i>
    <strong>{label || "Choose a table"}</strong>
    <span>{label ? "Change" : "Open map"}<RoomCuePix glyph="arrow" size={13} /></span>
  </button>;
}

export function FloorAssistKeys({ onFlyby, onTakeover }) {
  return <div className="v108-floor-assist-keys">
    <button type="button" onClick={onFlyby}><i><RoomCuePix glyph="bolt" size={23} /></i><strong>Flyby</strong></button>
    <button type="button" onClick={onTakeover}><i><FloorGuestPix glyph="swap" size={23} /></i><strong>T.O.</strong></button>
  </div>;
}

// Use the live SalesRoomConfirm overlay and keyboard model. Keep the app
// inert until cleanup so pointer, keyboard and assistive access agree.
export function FloorActionConfirmation({ origin, Overlay, title, description, action, glyph, onConfirm, onClose, reduced }) {
  const id = useId();
  const panel = useRef(null);
  const heading = useRef(null);
  const confirm = useRef(null);
  const back = useRef(null);
  const submitted = useRef(false);
  useLayoutEffect(() => {
    const trigger = origin || document.activeElement;
    const root = document.getElementById("root");
    const wasInert = root?.inert;
    heading.current.focus({ preventScroll: true });
    if (root) root.inert = true;
    const contain = e => {
      if (panel.current && !panel.current.contains(e.target)) back.current?.focus({ preventScroll: true });
    };
    document.addEventListener("focusin", contain);
    return () => {
      document.removeEventListener("focusin", contain);
      if (root && !wasInert) root.inert = false;
      requestAnimationFrame(() => {
        if (document.activeElement === document.body && trigger?.isConnected && trigger !== document.body) {
          trigger.focus({ preventScroll: true });
        }
      });
    };
  }, []);
  const key = e => {
    if (e.key !== "Tab" && e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") return onClose();
    const backwards = document.activeElement === heading.current && e.shiftKey;
    (backwards || document.activeElement === confirm.current ? back : confirm).current.focus({ preventScroll: true });
  };
  return <Overlay><div className="sales-room-scrim floor-review" data-reduced={reduced} onPointerDown={e => e.stopPropagation()}>
    <div ref={panel} className="room-confirm-popup v108-floor-action-confirm" data-reduced={reduced}
      role="dialog" aria-modal="true" aria-labelledby={id} aria-describedby={id + "-description"} onKeyDown={key}>
      <h2 ref={heading} tabIndex={-1} id={id}>{title}</h2>
      <p className="hint" id={id + "-description"}>{description}</p>
      <div className="room-confirm-actions">
        <button ref={confirm} type="button" className="v108-floor-confirm-go" onClick={() => {
          if (submitted.current) return;
          submitted.current = true;
          onConfirm();
        }}><RoomCuePix glyph={glyph} size={23} />{action}</button>
        <button ref={back} type="button" className="v108-floor-confirm-back" onClick={onClose}>Cancel</button>
      </div>
    </div>
  </div></Overlay>;
}
