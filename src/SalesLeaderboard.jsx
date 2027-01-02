import React, { useId, useLayoutEffect, useRef, useState } from "react";
import { SalesOwnBadge, SalesRosterBadge } from "./SalesBadgePicker.jsx";
import "./sales-leaderboard.css";

const short = n => Math.round(n * 100) / 100;
const ordinal = n => {
  const lastTwo = n % 100;
  return n + (lastTwo >= 11 && lastTwo <= 13 ? "th" : ["th","st","nd","rd"][n % 10] || "th");
};

const pixels = {
  flame: ["...#...", "...##..", "..###..", "..####.", ".#.###.", ".#####.", "#######", ".#####.", "..###.."],
  target: ["#######", "#.....#", "#.###.#", "#.#.#.#", "#.###.#", "#.....#", "#######"],
  sparkle: ["...#...", "...#...", "..###..", "#######", "..###..", "...#...", "...#..."],
  step: ["...#...", "..###..", ".#####.", ".......", "#######", "#######"],
};
function Mark({ name, size = 12 }) {
  const rows = pixels[name];
  return <svg width={size} height={size} viewBox={`0 0 7 ${rows.length}`} aria-hidden="true" shapeRendering="crispEdges">
    {rows.flatMap((row, y) => [...row].map((pixel, x) => pixel === "#" ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="currentColor" /> : null))}
  </svg>;
}

const irisEase = "cubic-bezier(.53,.08,.26,1)";
const continueMotion = media => !media.matches && !document.querySelector(".lpc > [data-sales-motion-root]");

function apertureFor(panel, trigger, origin) {
  const frame = panel.getBoundingClientRect();
  const bounds = trigger?.getBoundingClientRect();
  const bound = (value, edge) => Math.max(0, Math.min(edge, value));
  const x = bound((bounds?.width ? bounds.left + bounds.width / 2 : parseFloat(origin?.x) || frame.width / 2) - frame.left, frame.width);
  const y = bound((bounds?.height ? bounds.top + bounds.height / 2 : parseFloat(origin?.y) || frame.height * .55) - frame.top, frame.height);
  const radius = Math.ceil(Math.hypot(Math.max(x, frame.width - x), Math.max(y, frame.height - y))) + 2;
  return { radius, circle: r => `circle(${r}px at ${x}px ${y}px)` };
}

function copyInto(source, parent) {
  const copy = source.cloneNode(true);
  copy.removeAttribute("id");
  for (const element of copy.querySelectorAll("[id]")) element.removeAttribute("id");
  parent.append(copy);
  const originals = [source, ...source.querySelectorAll("*")];
  const copies = [copy, ...copy.querySelectorAll("*")];
  originals.forEach((element, index) => {
    if (!element.scrollTop && !element.scrollLeft) return;
    copies[index].scrollTop = element.scrollTop;
    copies[index].scrollLeft = element.scrollLeft;
  });
  return copy;
}

export function SalesLeaderboard({ board, month, title, getInitials, rankNumber, trophy, origin, trigger, close }) {
  const back = useRef(null);
  const ranking = useRef(null);
  const snapshot = useRef(null);
  const flight = useRef(null);
  const returning = useRef(false);
  const [expanded, setExpanded] = useState(null);
  const detailsId = useId();

  useLayoutEffect(() => {
    const panel = ranking.current;
    const layer = snapshot.current;
    layer.inert = true;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotionChange = () => { if (reduced.matches) flight.current?.finish(); };
    if (panel?.animate && continueMotion(reduced)) {
      const app = trigger?.closest(".lpc");
      const stack = app?.querySelector(".ar-stack");
      if (stack) {
        const wrapper = app.cloneNode(false);
        wrapper.removeAttribute("id");
        layer.dataset.direction = "open";
        layer.hidden = false;
        layer.append(wrapper);
        copyInto(stack, wrapper);
        const dock = app.querySelector(".sales-room-dock");
        if (dock) copyInto(dock, wrapper);
      }
      const { radius, circle } = apertureFor(panel, trigger, origin);
      const iris = panel.animate([{ clipPath: circle(4) }, { clipPath: circle(radius) }],
        { duration: 480, easing: irisEase, fill: "both" });
      flight.current = iris;
      const settle = () => {
        if (flight.current !== iris) return;
        flight.current = null;
        layer.hidden = true;
        layer.replaceChildren();
        iris.cancel();
      };
      iris.finished.then(settle, settle);
    }
    reduced.addEventListener("change", onMotionChange);
    back.current?.focus({ preventScroll: true });
    return () => {
      reduced.removeEventListener("change", onMotionChange);
      const active = flight.current;
      flight.current = null;
      active?.cancel();
      layer.replaceChildren();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [origin, trigger]);

  function requestClose() {
    if (returning.current) return;
    const panel = ranking.current;
    const layer = snapshot.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!panel?.animate || !continueMotion(reduced)) { close(); return; }

    returning.current = true;
    const { radius, circle } = apertureFor(panel, trigger, origin);
    const openingRadius = getComputedStyle(panel).clipPath.match(/^circle\(([\d.]+)px/)?.[1];
    const active = flight.current;
    flight.current = null;
    active?.cancel();
    layer.replaceChildren();
    layer.dataset.direction = "close";
    layer.hidden = false;
    const copy = copyInto(panel, layer);
    const moving = ".sales-podium-card,.sales-rank-fill,.sales-podium-ping,.sales-rank-disclosure";
    const frozen = copy.querySelectorAll(moving);
    panel.querySelectorAll(moving).forEach((element, index) => {
      const style = getComputedStyle(element);
      for (const property of ["opacity","transform","width","gridTemplateRows"]) frozen[index].style[property] = style[property];
    });
    panel.dataset.returning = "";
    const iris = layer.animate([{ clipPath: circle(openingRadius ?? radius) }, { clipPath: circle(0) }],
      { duration: 360, easing: irisEase, fill: "both" });
    flight.current = iris;
    const settle = () => {
      if (flight.current === iris && panel.isConnected) {
        flight.current = null;
        iris.cancel();
        close();
      }
    };
    iris.finished.then(settle, settle);
  }

  const me = board.all[board.meIdx];
  const lead = board.all[0];
  const podium = board.all.filter(x => x.rank <= 3);
  const ties = new Map();
  for (const x of board.all) ties.set(x.rank, (ties.get(x.rank) || 0) + 1);
  const gap = me && lead ? short(Math.max(0, lead.units - me.units)) : null;
  const track = lead?.units > 0 && me ? Math.max(0, Math.min(100, me.units / lead.units * 100)) : 0;
  const initials = row => getInitials(title(row.k));
  const idFor = row => `${detailsId}-${board.all.indexOf(row)}`;
  const toggle = row => {
    if (!returning.current) setExpanded(previous => previous === row.k ? null : row.k);
  };

  return <><div className="sales-ranking-shield" aria-hidden="true" />
    <div className="sales-ranking-snapshot" ref={snapshot} aria-hidden="true" hidden />
    <div ref={ranking} className="sales-ranking" aria-label="Leaderboard" role="dialog" aria-modal="true"
    onKeyDown={event => {
      if (event.key === "Escape") { event.stopPropagation(); requestClose(); }
      if (event.key === "Tab") {
        const stops = event.currentTarget.querySelectorAll("button");
        const end = event.shiftKey ? stops[0] : stops[stops.length - 1];
        if (document.activeElement === end) {
          event.preventDefault();
          (event.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
        }
      }
    }}>
    <div className="sales-ranking-inner">
      <button type="button" className="sales-rank-back" ref={back} onClick={requestClose}><span aria-hidden="true">‹</span> Back</button>
      <header className="sales-rank-title">
        <span aria-hidden="true">{trophy}</span>
        <div><h2>Leaderboard</h2><p>{month}</p></div>
      </header>
      {podium.length > 0 && (
        <section className={`sales-podium${podium.length >= 3 ? " staged" : ""}`} aria-label="Podium">
          {podium.map((row, index) => {
            const nm = title(row.k), mine = row === me, open = expanded === row.k;
            const place = `${ties.get(row.rank) > 1 ? "Tied " : ""}${ordinal(row.rank)}`;
            return <button type="button" key={row.k} onClick={() => toggle(row)}
              aria-label={`${nm}, ${place}${mine ? ", you" : ""}, ${row.units} this month`}
              aria-expanded={open} aria-controls={idFor(row)}
              className={`sales-podium-card seat-${index + 1}${index >= 3 ? " extra" : ""}${mine ? " mine" : ""}`}>
              {open && <span className="sales-podium-ping" aria-hidden="true"><Mark name="sparkle" size={20} /></span>}
              <span className="sales-rank-emblem" aria-hidden="true"><span className="sales-rank-avatar">{mine ? <SalesOwnBadge initials={initials(row)} /> : row.rank === 1 ? trophy : <Mark name="flame" size={18} />}</span></span>
              <strong>{nm.split(" ")[0]}</strong>
              <span className="sales-rank-units" aria-hidden="true">{rankNumber(row.units)}</span>
              <span className="sales-rank-place"><Mark name="step" />{place}{mine && <small>You</small>}</span>
            </button>;
          })}
        </section>
      )}
      {gap !== null && (
        <section className="sales-rank-chase" aria-label="Chase the lead">
          <div><b><Mark name="target" />{me.rank === 1 ? "In the lead" : "Chase the lead"}</b><strong>{gap > 0 ? `${gap} to tie` : ties.get(1) > 1 ? "Tied for first" : ""}</strong></div>
          <span className="sales-rank-track" aria-hidden="true">
            <i className="sales-rank-fill" style={{ width:track+"%" }}><span className="sales-rank-runner"><SalesOwnBadge initials={initials(me)} /></span></i>
            <span className="sales-rank-flag">{trophy}</span>
          </span>
          <div><span>You · {me.units}</span>{me !== lead && <span>{title(lead.k).split(" ")[0]} · {lead.units}</span>}</div>
        </section>
      )}
      <h3>Full ranking</h3>
      {board.all.length ? <ol className="sales-rank-list">
        {board.all.map(row => (
          <li key={row.k} className={row === me ? "mine" : ""}>
            <button type="button" aria-expanded={expanded === row.k} aria-controls={idFor(row)} onClick={() => toggle(row)}>
              <span>{row.rank}</span>
              <strong>{row !== me && <SalesRosterBadge person={row.personId} initials={initials(row)} fallback={null} />}{title(row.k)}{row === me && <small>You</small>}</strong>
              <b>{row.units}</b>
              <i aria-hidden="true">{expanded === row.k ? "−" : "+"}</i>
            </button>
            <div id={idFor(row)} className="sales-rank-disclosure" aria-hidden={expanded !== row.k} data-open={expanded === row.k}>
              <div><p className="sales-rank-detail">
                {ties.get(row.rank) > 1 && `Shares ${ordinal(row.rank)} place · `}{row.units} this month
              </p></div>
            </div>
          </li>
        ))}
      </ol> : <p>No sales to rank yet.</p>}
    </div>
  </div></>;
}
