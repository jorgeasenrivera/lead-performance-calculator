import React from "react";
import { SalesRosterBadge, useSalesBadge } from "./SalesBadgePicker.jsx";
import { badgeColors } from "./sales-badge-choice.mjs";
import { phoneRailSpring } from "./sales-phone-rail-spring.mjs";

function PhoneWaitingBadge({ waiting, animate, badge }) {
  const marker = React.useRef(null);
  const previous = React.useRef(waiting);
  const position = React.useRef(waiting ? 7 : -15);
  const entryOpacity = React.useRef(1);
  React.useLayoutEffect(() => {
    const node = marker.current;
    const changed = previous.current !== waiting;
    previous.current = waiting;
    const place = percent => {
      position.current = percent;
      node.style.transform = `translateX(${percent}%)`;
    };
    if (!animate || !changed || typeof node.animate !== "function") {
      node.hidden = !waiting;
      entryOpacity.current = 1;
      place(waiting ? 7 : -15);
      return;
    }

    const timing = { duration: 280, easing: "cubic-bezier(.22,.78,.24,1)" };
    node.hidden = false;
    let frame;
    let animation;
    if (waiting) {
      const started = performance.now();
      place(-12);
      animation = node.animate([{ opacity: .26 }, { opacity: 1 }], timing);
      const tick = timestamp => {
        const sample = phoneRailSpring(Math.max(0, timestamp - started));
        place(sample.position);
        if (!sample.done) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    } else {
      animation = node.animate([
        { opacity: entryOpacity.current, transform: `translateX(${position.current}%)` },
        { opacity: 0, transform: "translateX(-15%)" },
      ], timing);
      animation.onfinish = () => {
        node.hidden = true;
        place(-15);
      };
    }
    return () => {
      cancelAnimationFrame(frame);
      if (waiting) {
        const progress = animation.effect.getComputedTiming().progress ?? 1;
        entryOpacity.current = .26 + .74 * progress;
      }
      animation.onfinish = null;
      animation.cancel();
    };
  }, [waiting, animate]);
  return <span ref={marker} className="sales-phone-badge-plane">
    <span className="sales-phone-badge-traveler">{badge}</span>
  </span>;
}

export function phoneElapsed(start, end) {
  const from = Date.parse(start);
  return Number.isFinite(from) && Number.isFinite(end) && end >= from ? end - from : null;
}

export function PhoneClock({ label, elapsed, primary = false }) {
  const seconds = elapsed == null ? null : Math.floor(elapsed / 1000);
  const pair = value => String(value).padStart(2, "0");
  const minutes = seconds == null ? 0 : Math.floor(seconds / 60);
  const face = seconds == null ? "Unavailable" :
    minutes >= 60 ? `${Math.floor(minutes / 60)}:${pair(minutes % 60)}:${pair(seconds % 60)}` :
      `${pair(minutes)}:${pair(seconds % 60)}`;
  return <div className="sales-phone-clock" data-primary={primary}>
    <svg viewBox="0 0 36 36" aria-hidden="true">
      <circle className="phone-clock-ticks" cx="18" cy="18" r="15" />
      <circle className="phone-clock-track" cx="18" cy="18" r="11" />
      {seconds != null && <>
        <circle className="phone-clock-fill" cx="18" cy="18" r="11" pathLength="1"
          strokeDasharray={`${(seconds % 3600) / 3600} 1`} transform="rotate(-90 18 18)" />
        <path d="M18 18v-6" transform={`rotate(${(seconds % 60) * 6} 18 18)`} />
      </>}
      <circle className="phone-clock-pin" cx="18" cy="18" r="1.45" />
    </svg>
    <div><span>{label}</span>{seconds == null ? <b>{face}</b> : <time dateTime={`PT${seconds}S`}>{face}</time>}</div>
  </div>;
}

// The desk cells describe the current stationLine projection. Only the
// existing room controls can request a mutation.
export function PhoneHeading({ Icon }) {
  return <header className="sales-phone-heading">
    <span aria-hidden="true"><Icon glyph="handset" size={21} /></span>
    <h1>Phone Line</h1>
  </header>;
}

export function PhoneStationDeck({ seats, ownId, children }) {
  const stateOf = seat => {
    if (seat.taken) return seat.id === ownId ? ["held", "You"] : ["busy", "In use"];
    if (seat.offerTo) return seat.offerTo === ownId ? ["offered", "Offered"] : ["busy", "Reserved"];
    return ["open", "Free"];
  };

  return seats.length ? <div className="sales-phone-station-deck">
      <div className="sales-phone-desk-cells" role="list" aria-label="Phone Line desks">
        {seats.map(seat => {
          const [state, label] = stateOf(seat);
          return <span key={seat.n} role="listitem" data-desk-state={state}><b>{seat.n}</b><small>{label}</small>{seat.taken && seat.id !== ownId &&
            <SalesRosterBadge person={seat.id} initials={String(seat.label ?? '').split(/\s+/).filter(Boolean).map(word => word[0]).join('').slice(0, 2).toUpperCase()} fallback={null} />}</span>;
        })}
      </div>
      <svg viewBox="0 0 360 46" preserveAspectRatio="none" aria-hidden="true" className="sales-phone-desk-traces">
        <path d="M4 39H356M20 42H340" />
        {seats.map((seat, index) => {
          const x = 360 * (index + .5) / seats.length;
          const turn = index < seats.length / 2 ? 13 : -13;
          return <g key={seat.n} data-desk-state={stateOf(seat)[0]}>
            <path d={`M${x} 6v10l${turn} 11v7q0 4 ${-turn} 5`} />
            <rect x={x - 4} y="1" width="8" height="6" rx="2" />
            <circle cx={x} cy="39" r="2.2" />
          </g>;
        })}
      </svg>
      {children}
    </div> : children;
}

export function PhoneJoinedScene({ title, guidance, status, seats, ownId, queuePosition, badge, Icon, clocks, controls, animatePresence }) {
  const badgeFill = badgeColors[useSalesBadge()?.choice.color] || "#f1d789";
  const held = seats.find(seat => seat.taken && seat.id === ownId);
  const rail = <div className="sales-phone-queue-rail" data-status={status}>
      <header><span>Waiting line</span><span>{status === "waiting" && queuePosition != null ? `Position ${queuePosition}` : title}</span></header>
      <div className="sales-phone-queue-track" aria-hidden="true">
        <PhoneWaitingBadge waiting={status === "waiting"} animate={animatePresence} badge={badge} />
      </div>
    </div>;

  return <section className="sales-phone-joined-scene" data-seated={!!held} aria-label="Phone Line">
    <PhoneHeading Icon={Icon} />
    <div className="sales-phone-stage">
      <div className="sales-phone-scene">
        {held ? <>
          <div className="sales-phone-service">
            <div className="sales-phone-workstation" style={{ "--badge-fill": badgeFill }} aria-hidden="true">
              <span>{badge}</span><i /><span><Icon glyph="handset" size={32} /></span>
            </div>
            <h2 className="sfl-title">{title}</h2>
          </div>
          {clocks}
          <PhoneStationDeck seats={seats} ownId={ownId} />
        </> : <>
          <h2 className={status === "waiting" ? "mc-video-sr" : "sfl-title"}>{title}</h2>
          <PhoneStationDeck seats={seats} ownId={ownId}>{rail}</PhoneStationDeck>
          {clocks}
        </>}
      </div>
      <div className="sales-phone-console">{controls}</div>
    </div>
    {guidance && <p className="sales-phone-desk-guidance">{guidance}</p>}
  </section>;
}

export function PhoneDaySummary({ joinedAt, session, onClose, onDetails }) {
  const dialog = React.useRef(null);
  const [now, setNow] = React.useState(Date.now);
  React.useLayoutEffect(() => {
    const node = dialog.current;
    const trigger = document.activeElement;
    node.showModal();
    return () => { node.close(); if (trigger?.isConnected) trigger.focus({ preventScroll: true }); };
  }, []);
  React.useEffect(() => {
    const timer = setInterval(() => { if (!document.hidden) setNow(Date.now()); }, 1000);
    return () => clearInterval(timer);
  }, []);
  const deskEnded = session?.out != null;
  const deskEnd = deskEnded ? Date.parse(session.out) : now;
  return <dialog ref={dialog} className="sales-phone-day" aria-labelledby="sales-phone-day-heading"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><h2 id="sales-phone-day-heading">My day at the desk</h2>
      <button type="button" aria-label="Close" onClick={onClose}>×</button></header>
    <div className="sales-phone-clocks">
      <PhoneClock label="Since joining" elapsed={phoneElapsed(joinedAt, now)} />
      {session && <PhoneClock label={deskEnded ? "Last desk session" : "At the desk"}
        elapsed={deskEnd <= now ? phoneElapsed(session.in, deskEnd) : null} primary />}
    </div>
    <button type="button" onClick={onDetails}>Activity details</button>
  </dialog>;
}
