import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { RoomCuePix } from "./SalesNextUp.jsx";
import "./sales-live-floor.css";

export function floorPresenceIcon(status) {
  return <RoomCuePix glyph={status === "waiting" ? "check" : status} size={24} />;
}

function FloorClock({ label, start, now, primary }) {
  const parsed = Date.parse(start);
  const elapsed = Number.isFinite(parsed) ? Math.max(0, Math.floor((now - parsed) / 1000)) : null;
  const minutes = elapsed == null ? null : Math.floor(elapsed / 60);
  const seconds = elapsed == null ? 0 : elapsed % 60;
  return <div className="v108-floor-clock" data-primary={primary}>
    <svg viewBox="0 0 36 36" aria-hidden="true">
      <circle className="clock-ticks" cx="18" cy="18" r="15" />
      <circle className="clock-track" cx="18" cy="18" r="11" />
      <circle className="clock-fill" cx="18" cy="18" r="11" pathLength="1"
        strokeDasharray={`${seconds / 60} 1`} transform="rotate(-90 18 18)" />
      <path d="M18 18v-6" transform={`rotate(${seconds * 6} 18 18)`} />
      <circle className="clock-pin" cx="18" cy="18" r="1.45" />
    </svg>
    <div><span>{label}</span>{elapsed == null ? <span>Unavailable</span> :
      <time dateTime={`PT${elapsed}S`} aria-label={`${minutes} minutes ${seconds} seconds`}>
        {minutes}:{String(seconds).padStart(2, "0")}
      </time>}</div>
  </div>;
}

export function SalesFloorEntry({ active, reduced, busy, badge, rail, closed, closedHint, join, doorNote }) {
  const outside = !!doorNote && !doorNote.allow;
  const lamps = <span className="floor-entry-lamps"><i /><i /><i /></span>;
  return <section className="v108-floor-entry-stage">
    {rail && <div className="v108-floor-rail floor-up-compact" aria-label="Up line">{rail}</div>}
    <div className="floor-entry" data-still={!active || reduced} data-outside={outside}>
      <div className="floor-entry-pass" aria-hidden="true">
        {lamps}<span className="floor-entry-badge">{badge}</span>{lamps}
      </div>
      <h2>{closed || "Off the floor"}</h2>
      <p>{closed ? closedHint : (!join ? "Your name is not on today's roster. Ask the desk." :
        outside ? "Return to the lot to join." : "Take your spot in the Up line.")}</p>
      {outside && <div className="sf-door sf-door-no" role="status"><b>Not on the lot yet</b><span>{doorNote.note}</span></div>}
      {join && <button type="button" className="floor-join" disabled={busy} onClick={join}>
        <RoomCuePix glyph="walk" size={25} /><strong>{busy ? "Checking…" : "Join the floor"}</strong>
        <RoomCuePix glyph="arrow" size={19} />
      </button>}
    </div>
  </section>;
}

function FloorStatus({ status, title, animate, lunchPulse }) {
  const previous = useRef({ status, title });
  const [slide, setSlide] = useState(null);
  useLayoutEffect(() => {
    const last = previous.current;
    previous.current = { status, title };
    const keys = ["waiting", "lunch", "away"];
    if (!animate || !keys.includes(last.status) || !keys.includes(status) || last.status === status) {
      setSlide(null);
      return;
    }
    setSlide({ title: last.title, sign: keys.indexOf(status) > keys.indexOf(last.status) ? 1 : -1 });
  }, [status, title, animate]);
  return <div className="floor-status-swipe" style={slide ? { "--slide": slide.sign * 38 + "px" } : undefined}>
    {slide && <span key={"past-" + status} aria-hidden="true">{slide.title}</span>}
    <h2 key={status} onAnimationEnd={e => { if (e.target === e.currentTarget) setSlide(null); }}>
      {status === "lunch" && <span className="v108-floor-lunch-mark" data-pulse={lunchPulse}><RoomCuePix glyph="lunch" size={21} /></span>} {title}
    </h2>
  </div>;
}

export function SalesLiveFloor({ toolbar, rail, status, title, joinedAt, guestAt, guest, actions, leave, safety, active, reduced }) {
  const [now, setNow] = useState(Date.now);
  const previous = useRef(status);
  const [lunchPulse, setLunchPulse] = useState(false);
  useEffect(() => {
    const changed = previous.current !== status;
    previous.current = status;
    setLunchPulse(changed && active && !reduced && status === "lunch");
  }, [active, reduced, status]);
  useEffect(() => {
    if (!active) return;
    let timer;
    const tick = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      const current = Date.now();
      setNow(current);
      timer = setTimeout(tick, 1015 - current % 1000);
    };
    tick();
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("pageshow", tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("pageshow", tick);
    };
  }, [active]);
  const clocks = <div className="v108-floor-clocks" aria-label="Elapsed time">
    <FloorClock label="On the floor" start={joinedAt} now={now} primary={!guest} />
    {guest && <FloorClock label="With a guest" start={guestAt} now={now} primary />}
  </div>;
  const upLine = <div className={"v108-floor-rail floor-up-compact" + (guest ? " floor-up-guest" : "")} aria-label="Up line">{rail}</div>;
  return <>
    {guest ? <div className="v108-floor-guest-header">{upLine}{toolbar}</div> : toolbar}
    <section className="v108-floor-stage" data-status={status} data-guest={Boolean(guest)} data-reduced={reduced}>
      {!guest && upLine}
      {!guest && clocks}
      <div className="v108-floor-status">{guest || <FloorStatus status={status} title={title} animate={active && !reduced} lunchPulse={lunchPulse} />}</div>
      {guest && clocks}
      <section className="v108-floor-console" aria-label="Floor controls">{actions}</section>
      {safety && <p className="v108-floor-safety" role="status">{safety}</p>}
    </section>
    <footer className="v108-floor-links">{leave}</footer>
  </>;
}

export function SalesRoomToolbar({ tone, title, icon, badge, onProfile }) {
  return (
    <header className="v108-room-toolbar" data-tone={tone}>
      <div className="v108-room-heading">
        <span aria-hidden="true">{icon}</span>
        <h2>{title}</h2>
      </div>
      {onProfile && (
        <button type="button" className="v108-room-profile" aria-label={title + " settings"} onClick={onProfile}>
          {badge}
        </button>
      )}
    </header>
  );
}
