import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSalesBadge } from "./SalesBadgePicker.jsx";
import { badgePalettes } from "./sales-badge-choice.mjs";
import "./sales-phone-line.css";

// Authorized v108 Prototype.tsx 244–289 and 1809–1878. Desk availability
// and membership come from the mounted room's current stationLine board.
const deskPosition = (index, count) => 100 * (index + .5) / count;

function DeskTraces({ seats, pending, reduced }) {
  return <svg className="desk-traces" viewBox="0 0 360 46" preserveAspectRatio="none" aria-hidden="true">
    <path className="desk-bus" d="M4 39H356M20 42H340" />
    {seats.map(({ n, state }, index) => {
      const x = deskPosition(index, seats.length) * 3.6;
      const turn = index < seats.length / 2 ? 13 : -13;
      const line = `M${x} 6v10l${turn} 11v7q0 4 ${-turn} 5`;
      const signal = pending === n ? "seeking" : ({
        held: "claimed", offered: "offered", occupied: "busy", free: "open",
      })[state];
      return <g key={n} data-desk-trace={n} data-line-state={signal}>
        <path d={line} className="desk-trace-path" />
        <rect x={x - 4} y="1" width="8" height="6" rx="2" className="desk-port" />
        <circle cx={x} cy="39" r="2.2" className="desk-port" />
        {!reduced && (signal === "claimed" || signal === "seeking") &&
          <path key={signal} className="desk-trace-travel" d={line} pathLength="1" />}
      </g>;
    })}
  </svg>;
}

// v108 Prototype.tsx 402–423 and demo.ts 241–246.
export function PhoneRoomClock({ label, start, end, now, primary = false }) {
  if (!Number.isFinite(start) || !Number.isFinite(end ?? now)) return null;
  const seconds = Math.max(0, Math.floor(((end ?? now) - start) / 1000));
  const pair = value => String(value).padStart(2, "0");
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const face = `${hours ? hours + ":" : ""}${pair(minutes)}:${pair(seconds % 60)}`;
  return <div className="room-clock" data-primary={primary}>
    <svg viewBox="0 0 36 36" aria-hidden="true">
      <circle className="clock-ticks" cx="18" cy="18" r="15" />
      <circle className="clock-track" cx="18" cy="18" r="11" />
      <circle className="clock-fill" cx="18" cy="18" r="11" pathLength="1" transform="rotate(-90 18 18)"
        strokeDasharray={`${(seconds % 3600) / 3600} 1`} />
      <path className="clock-hand" d="M18 18v-6" transform={`rotate(${(seconds % 60) * 6} 18 18)`} />
      <circle className="clock-pin" cx="18" cy="18" r="1.45" />
    </svg>
    <div><span>{label}</span><time dateTime={`PT${seconds}S`}
      aria-label={`${label}, ${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds`}>{face}</time></div>
  </div>;
}

// v108 spring parameters: waiting rail 385/34/.89; press 440/33/.77.
function springFrames(from, target, { stiffness, damping, mass, restDelta, restSpeed }, frame) {
  const decay = damping / (2 * mass);
  const frequency = Math.sqrt(stiffness / mass - decay * decay);
  const displacement = from - target;
  const frames = [];
  let elapsed = 0;
  for (; elapsed < 1000; elapsed += 8) {
    const t = elapsed / 1000;
    const envelope = Math.exp(-decay * t);
    const offset = displacement * envelope * (Math.cos(frequency * t) + decay / frequency * Math.sin(frequency * t));
    const velocity = -displacement * envelope * (frequency + decay ** 2 / frequency) * Math.sin(frequency * t);
    if (elapsed > 0 && Math.abs(offset) <= restDelta && Math.abs(velocity) <= restSpeed) break;
    frames.push(frame(target + offset));
  }
  frames.push(frame(target));
  return { frames, elapsed };
}

const stationSpring = { stiffness: 385, damping: 34, mass: .89, restDelta: .2, restSpeed: 1 };
const pressSpring = { stiffness: 440, damping: 33, mass: .77, restDelta: .005, restSpeed: .01 };

function PhonePressButton({ reduced, scale = .94, drop = 0, ...props }) {
  const node = useRef(null);
  const motion = useRef(null);
  const down = useRef(false);
  function press(next) {
    if (reduced || props.disabled || next === down.current ||
        matchMedia("(prefers-reduced-motion: reduce)").matches || !node.current?.animate) return;
    down.current = next;
    const matrix = new DOMMatrixReadOnly(getComputedStyle(node.current).transform);
    motion.current?.cancel();
    const { frames, elapsed } = springFrames(matrix.a, next ? scale : 1, pressSpring, current => ({
      transform: `translateY(${drop * (1 - current) / (1 - scale)}px) scale(${current})`,
    }));
    motion.current = node.current.animate(frames, { duration: elapsed, fill: "forwards", easing: "linear" });
  }
  useEffect(() => {
    function reset() { down.current = false; motion.current?.cancel(); }
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    media.addEventListener("change", reset);
    return () => { media.removeEventListener("change", reset); reset(); };
  }, [reduced, props.disabled]);
  return <button {...props} ref={node}
    onPointerDown={event => { if (event.button === 0) press(true); }}
    onPointerUp={() => press(false)} onPointerLeave={() => press(false)} onPointerCancel={() => press(false)}
    onKeyDown={event => { if (event.key === " " || event.key === "Enter") press(true); }}
    onKeyUp={event => { if (event.key === " " || event.key === "Enter") press(false); }}
    onBlur={() => press(false)} />;
}

function WaitingRail({ badge, Pix, seats, status, pending, reduced, joining, queuePosition }) {
  const marker = useRef(null);
  const previous = useRef(null);
  const away = status === "away";
  const lunch = status === "lunch";
  const waiting = status === "waiting";
  const wasWaiting = useRef(waiting && !joining);
  const pendingIndex = seats.findIndex(seat => seat.n === pending);
  const target = pendingIndex < 0 ? 7 : deskPosition(pendingIndex, seats.length);
  useLayoutEffect(() => {
    const entering = waiting && !wasWaiting.current;
    wasWaiting.current = waiting;
    if (!waiting) { previous.current = null; return; }
    const from = previous.current ?? (entering ? -12 : target);
    previous.current = target;
    const node = marker.current;
    if (reduced || window.matchMedia("(prefers-reduced-motion: reduce)").matches || from === target || !node?.animate) return;
    const { frames, elapsed } = springFrames(from, target, stationSpring, left => ({ left: `${left}%` }));
    const animation = node.animate(frames, { duration: elapsed, easing: "linear" });
    const fade = entering ? node.animate([{ opacity: .26 }, { opacity: 1 }],
      { duration: 280, easing: "cubic-bezier(.22,.78,.24,1)" }) : null;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const cancel = () => { animation.cancel(); fade?.cancel(); };
    media.addEventListener("change", cancel);
    return () => { media.removeEventListener("change", cancel); cancel(); };
  }, [joining, reduced, target, waiting]);
  return <div className="phone-line-rail" data-away={away || undefined}>
    <header><span><Pix glyph="line" size={13} /> Waiting line</span>
      <span>{away ? <span className="phone-away-status"><Pix glyph="away" size={13} />Away</span>
        : lunch ? <span className="phone-lunch-status"><Pix glyph="lunch" size={13} />At lunch</span>
        : pending != null ? `Claiming desk ${pending}` : waiting ? (queuePosition == null ? "Waiting for a desk" : `Position ${queuePosition}`) : status === "customer" ? "On a call" : "Unavailable"}</span>
    </header>
    <div className="station-rail" aria-hidden="true">
      {seats.map(({ n }, index) => <i key={n} className="station-tick" style={{ left: `${deskPosition(index, seats.length)}%` }} />)}
      {waiting && <div ref={marker} className="station-motion-plane" style={{ left: `${target}%` }}>
        <b className="owned-badge station-traveler" data-room-rail-self data-parked={pending == null} data-seeking={pending != null}>{badge}</b>
      </div>}
    </div>
  </div>;
}

export function SalesPhoneLine({ badge, Pix, toolbar, joined, available, joinDisabled, seats,
  ownId, status, pending, clocks, onJoin, onLunch, onAway, onReturn, onRelease, onMyDay, onLeave, queueOnly, queuePosition, deskGuidance, onAcknowledge, reduced, joining = false, outside = false, unavailableMessage }) {
  const choice = useSalesBadge()?.choice;
  const palette = badgePalettes[choice?.color] ?? badgePalettes.Yellow;
  const desks = seats.map(seat => ({ ...seat, state:
    seat.taken ? seat.id === ownId ? "held" : "occupied"
      : seat.offerTo ? seat.offerTo === ownId ? "offered" : "occupied" : "free",
  }));
  const held = desks.find(desk => desk.state === "held");
  const paused = status === "away" || status === "lunch";
  const onCall = status === "customer" && !held;
  return <section className="v108-phone-line room-screen phone-room" style={{ "--badge-fill": palette.fill,
    "--badge-rim": palette.rim, "--badge-ink": palette.ink }} data-customer={!!held}
    data-entry={!joined && available} data-still={reduced} data-room-status={status === "away" ? "Away" : status === "lunch" ? "Lunch" : onCall ? "On a call" : "Here"}>
    {toolbar}
    <div className="room-stage">
      <div className="room-scene" data-scene="phone" aria-label={queueOnly ? "Phone queue" : "Phone desks"} data-serving={!!held}>
        {joined && held && <div className="service-status phone-workstation" data-kind="phone">
          <div className="phone-desk-art" aria-hidden="true">
            <span className="service-person owned-badge">{badge}</span><span className="phone-desk-contact" />
            <span className="phone-desk-icon"><Pix glyph={status === "away" ? "away" : status === "lunch" ? "lunch" : "handset"} size={32} /></span>
          </div>
          <h2>{status === "away" ? "You’re away" : status === "lunch" ? `Desk ${held.n} held` : `At desk ${held.n}`}</h2>
          {paused && <small>{status === "away" ? `Desk ${held.n} held` : "At lunch"}</small>}
        </div>}
        {joined && held && clocks}
        {available && !queueOnly && <div className="station-deck">
          <div className="desk-cells" aria-label="Phone Line desks" style={{ "--phone-desk-count": Math.max(1, desks.length) }}>
            {desks.map(desk => {
              const state = pending === desk.n ? "pending" : desk.state;
              const label = ({ held: "You", occupied: "In use", pending: "Claiming", offered: "Offered", free: paused ? "Paused" : "Free" })[state];
              return <button type="button" key={desk.n} data-desk-state={state} data-pending={state === "pending"}
                aria-label={`Desk ${desk.n}, ${label.toLowerCase()}`} aria-pressed={state === "held"}
                disabled>
                <b>{desk.n}</b><small>{label}</small>
              </button>;
            })}
          </div>
          <DeskTraces seats={desks} pending={pending} reduced={reduced} />
          {joined && !held && <WaitingRail badge={badge} Pix={Pix} seats={desks} status={status} pending={pending} queuePosition={queuePosition} reduced={reduced} joining={joining} />}
        </div>}
        {queueOnly && joined && <WaitingRail badge={badge} Pix={Pix} seats={desks} status={status}
          queuePosition={queuePosition} reduced={reduced} joining={joining} />}
        {joined && !held && deskGuidance && <div className="phone-desk-guidance" data-offered={deskGuidance.offer} role="status">
          <strong>Desk {deskGuidance.desk} is {deskGuidance.offer ? "offered to you" : "free"}</strong>
          <span>{deskGuidance.offer ? "Check in from your Live Activity or ask a manager to seat you." : "Ask a manager to seat you."}</span>
          {deskGuidance.offer && <span aria-live="off">Offer expires in {deskGuidance.seconds}s</span>}
        </div>}
        {joined && !held && clocks}
      </div>
      {joined ? <section className="room-console" aria-label="Line controls"><div className="room-actions">
        <PhonePressButton type="button" reduced={reduced} className={paused ? "room-active" : undefined} aria-pressed={paused || onCall}
          onClick={paused || onCall ? onReturn : onLunch}><Pix glyph={paused || onCall ? "check" : "lunch"} size={23} />
          {onCall ? "Back to Here" : status === "away" ? "Back to Here" : status === "lunch" ? "Return" : "Lunch"}</PhonePressButton>
        {held ? <PhonePressButton type="button" reduced={reduced} onClick={onRelease}>
          <Pix glyph="door" size={23} />Leave the desk
        </PhonePressButton> : !paused && !onCall && <PhonePressButton type="button" reduced={reduced} onClick={onAway}>
          <Pix glyph="away" size={23} />Away
        </PhonePressButton>}
      </div>
        {onAcknowledge && <div className="phone-next-action">
          <strong>You’re up</strong>
          <PhonePressButton type="button" reduced={reduced} onClick={onAcknowledge}>Got it</PhonePressButton>
        </div>}
      </section> : available ? <section className="floor-entry" data-entry-room="phone" data-still={reduced} data-outside={outside}>
        <div className="floor-entry-pass" aria-hidden="true"><span className="floor-entry-lamps"><i /><i /><i /></span>
          <span className="floor-entry-badge owned-badge">{badge}</span><span className="floor-entry-lamps"><i /><i /><i /></span>
        </div>
        <h2>Off the phone line</h2><p>{unavailableMessage || (outside ? "Return to the lot to join." : "Take your spot in the queue for a desk.")}</p>
        <PhonePressButton type="button" reduced={reduced} className="floor-join" scale={.969} drop={2} disabled={joinDisabled || outside} onClick={onJoin}>
          <Pix glyph="handset" size={25} /><strong>Join the line</strong><Pix glyph="arrow" size={19} />
        </PhonePressButton>
      </section> : <section className="room-empty"><Pix glyph="handset" size={35} /><h2>Off the phone line</h2>
        <p>{unavailableMessage || "This room is off for this store."}</p></section>}
    </div>
    {joined && <div className="room-links">
      <button type="button" onClick={onMyDay}><Pix glyph="clock" size={17} />My day <span aria-hidden="true">›</span></button>
      <button type="button" onClick={onLeave}><Pix glyph="door" size={16} />Leave the line</button>
    </div>}
  </section>;
}

// The v108 Phone My day sheet shows the real line and current/last desk clocks.
export function PhoneMyDaySheet({ joinedAt, currentDesk, lastSit, onClose, onActivity, activityDetails, reduced }) {
  const dialog = useRef(null);
  const close = useRef(null);
  const [now, setNow] = useState(Date.now);
  useLayoutEffect(() => {
    const sheet = dialog.current;
    const trigger = document.activeElement;
    sheet.showModal();
    close.current?.focus({ preventScroll: true });
    return () => { sheet.close(); if (trigger?.isConnected) trigger.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    const tick = () => { if (!document.hidden) setNow(Date.now()); };
    const interval = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(interval); document.removeEventListener("visibilitychange", tick); };
  }, []);
  return <dialog ref={dialog} className="v108-phone-day v108-phone-line" data-still={reduced}
    aria-labelledby="v108-phone-day-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget && event.clientY < event.currentTarget.getBoundingClientRect().top) onClose(); }}>
    <header><h2 id="v108-phone-day-title">My day at the desk</h2>
      <button ref={close} type="button" aria-label="Close" onClick={onClose}>×</button>
    </header>
    <div className="room-clock-strip in-sheet">
      <PhoneRoomClock label="On the line" start={Date.parse(joinedAt)} now={now} />
      {currentDesk ? <PhoneRoomClock label={`At desk ${currentDesk.n}`} start={Date.parse(currentDesk.at)} now={now} primary />
        : lastSit && <PhoneRoomClock label="Last desk session" start={Date.parse(lastSit.in)} end={Date.parse(lastSit.out)} now={now} />}
    </div>
    {activityDetails && <details className="phone-day-activity"><summary>Desk activity</summary>{activityDetails}</details>}
    {onActivity && <button type="button" className="phone-day-activity" onClick={onActivity}>Activity details</button>}
  </dialog>;
}
