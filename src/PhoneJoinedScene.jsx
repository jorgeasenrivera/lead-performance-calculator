import React from "react";

// The desk cells describe the current stationLine projection. Only the
// existing room controls can request a mutation.
export function PhoneJoinedScene({ title, guidance, status, seats, ownId, queuePosition, badge, Icon, clocks, controls }) {
  const held = seats.find(seat => seat.taken && seat.id === ownId);
  const stateOf = seat => {
    if (seat.taken) return seat.id === ownId ? ["held", "You"] : ["busy", "In use"];
    if (seat.offerTo) return seat.offerTo === ownId ? ["offered", "Offered"] : ["busy", "Reserved"];
    return ["open", "Free"];
  };

  const rail = <div className="sales-phone-queue-rail" data-status={status}>
      <header><span>Waiting line</span><span>{status === "waiting" && queuePosition != null ? `Position ${queuePosition}` : title}</span></header>
      {status === "waiting" && <div className="sales-phone-queue-track" aria-hidden="true">{badge}</div>}
    </div>;

  const deck = seats.length > 0 && <div className="sales-phone-station-deck">
      <div className="sales-phone-desk-cells" role="list" aria-label="Phone Line desks">
        {seats.map(seat => {
          const [state, label] = stateOf(seat);
          return <span key={seat.n} role="listitem" data-desk-state={state}><b>{seat.n}</b><small>{label}</small></span>;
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
      {!held && rail}
    </div>;
  return <section className="sales-phone-joined-scene" data-seated={!!held} aria-label="Phone Line">
    <header className="sales-phone-heading"><Icon glyph="handset" size={20} /><strong>Phone Line</strong></header>
    <div className="sales-phone-stage">
      <div className="sales-phone-scene">
        {held ? <>
          <div className="sales-phone-service">
            <div className="sales-phone-workstation" aria-hidden="true">
              <span>{badge}</span><i /><span><Icon glyph="handset" size={32} /></span>
            </div>
            <h2 className="sfl-title">{title}</h2>
          </div>
          {clocks}
          {deck}
        </> : <>
          <h2 className={status === "waiting" ? "mc-video-sr" : "sfl-title"}>{title}</h2>
          {deck || rail}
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
  const duration = (from, end = now) => {
    const start = Date.parse(from);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || end > now) return "Unavailable";
    const seconds = Math.floor((end - start) / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  };
  const deskEnded = session?.out != null;
  return <dialog ref={dialog} className="sales-phone-day" aria-labelledby="sales-phone-day-heading"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><h2 id="sales-phone-day-heading">My day at the desk</h2>
      <button type="button" aria-label="Close" onClick={onClose}>×</button></header>
    <dl>
      <div><dt>Since joining</dt><dd>{duration(joinedAt)}</dd></div>
      {session && <div><dt>{deskEnded ? "Last desk session" : "At the desk"}</dt>
        <dd>{duration(session.in, deskEnded ? Date.parse(session.out) : now)}</dd></div>}
    </dl>
    <button type="button" onClick={onDetails}>Activity details</button>
  </dialog>;
}
