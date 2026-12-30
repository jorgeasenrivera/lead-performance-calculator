import React, { useId, useLayoutEffect, useRef } from "react";
import { FloorGuestPix } from "./SalesFloorGuestPix.jsx";
import { RoomCuePix } from "./SalesNextUp.jsx";
import "./sales-floor-guest-controls.css";

export function FloorGuestSheet({ title, children, onClose, reduced, assistKind }) {
  const id = useId();
  const modal = useRef(null);
  useLayoutEffect(() => {
    const dialog = modal.current;
    const origin = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (origin?.isConnected) origin.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={modal} className="v108-floor-guest-sheet" data-assist-kind={assistKind} data-reduced={reduced} aria-labelledby={id}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => {
      if (event.target === event.currentTarget && event.clientY < event.currentTarget.getBoundingClientRect().top) onClose();
    }}>
    <header><h2 id={id}>{title}</h2><button type="button" aria-label="Close" onClick={onClose}>×</button></header>
    {children}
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

export function FloorActionConfirmation({ title, description, action, glyph, onConfirm, onClose, reduced }) {
  const id = useId();
  const modal = useRef(null);
  const heading = useRef(null);
  const submitted = useRef(false);
  useLayoutEffect(() => {
    const dialog = modal.current;
    const origin = document.activeElement;
    dialog.showModal();
    heading.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (origin?.isConnected) origin.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={modal} className="room-confirm-popup v108-floor-action-confirm" data-reduced={reduced}
    aria-labelledby={id} aria-describedby={description ? id + "-description" : undefined}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <h2 ref={heading} tabIndex={-1} id={id}>{title}</h2>
    {description && <p className="hint" id={id + "-description"}>{description}</p>}
    <div className="room-confirm-actions">
      <button type="button" className="v108-floor-confirm-go" onClick={() => {
        if (submitted.current) return;
        submitted.current = true;
        onConfirm();
      }}><RoomCuePix glyph={glyph} size={18} />{action}</button>
      <button type="button" className="v108-floor-confirm-back" onClick={onClose}>Cancel</button>
    </div>
  </dialog>;
}
