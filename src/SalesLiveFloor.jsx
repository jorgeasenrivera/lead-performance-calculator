import React, { useEffect, useState } from "react";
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

export function SalesLiveFloor({ toolbar, rail, railLabel, status, title, joinedAt, guestAt, guest, actions, leave, safety, active, reduced }) {
  const stage = React.useRef(null);
  useEffect(() => {
    const scene = stage.current;
    const pane = scene.closest(".sf-scroll");
    if (!pane?.style.getPropertyValue("--floor-join-offset")) return;
    const { clientWidth, clientHeight } = pane;
    const resize = new ResizeObserver(() => {
      if (clientWidth !== pane.clientWidth || clientHeight !== pane.clientHeight) release();
    });
    function stop() {
      pane.removeEventListener("scroll", onScroll);
      resize.disconnect();
    }
    function release() {
      stop();
      pane.style.removeProperty("--floor-join-offset");
    }
    function onScroll() {
      if (pane.scrollTop <= 0) release();
    }
    if (status !== "waiting" || pane.scrollTop <= 0) return release();
    pane.addEventListener("scroll", onScroll);
    resize.observe(pane);
    return () => {
      // Passive cleanup runs after DOM removal. An effect replay keeps the
      // same scene connected, so it owns the same visible scroll range.
      if (scene.isConnected) stop();
      else release();
    };
  }, [status, joinedAt]);
  const [now, setNow] = useState(Date.now);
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
  const upLine = <div className={"v108-floor-rail floor-up-compact" + (guest ? " floor-up-guest" : "")} role={railLabel ? "group" : undefined} aria-label={railLabel || "Up line"}>{rail}</div>;
  return <>
    {guest ? <div className="v108-floor-guest-header">{upLine}{toolbar}</div> : toolbar}
    <section ref={stage} className="v108-floor-stage" data-status={status} data-guest={Boolean(guest)} data-reduced={reduced}>
      {!guest && upLine}
      {!guest && clocks}
      <div className="v108-floor-status">{guest || <div className="floor-status-swipe"><h2>{title}</h2></div>}</div>
      {guest && clocks}
      {actions && <section className="v108-floor-console" aria-label="Floor controls">{actions}</section>}
      {safety && <p className="v108-floor-safety" role="status">{safety}</p>}
    </section>
    {leave && <footer className="v108-floor-links">{leave}</footer>}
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
