import React, { useEffect, useId, useRef, useState } from "react";
import { SalesOwnBadge } from "./SalesBadgePicker.jsx";
import "./sales-leaderboard.css";

const short = n => Math.round(n * 100) / 100;
const ordinal = n => n + (["st","nd","rd"][n - 1] || "th");

const pixels = {
  flame: ["...#...", "...##..", "..###..", "..####.", ".#.###.", ".#####.", "#######", ".#####.", "..###.."],
  target: ["#######", "#.....#", "#.###.#", "#.#.#.#", "#.###.#", "#.....#", "#######"],
  step: ["...#...", "..###..", ".#####.", ".......", "#######", "#######"],
};
function Mark({ name, size = 12 }) {
  const rows = pixels[name];
  return <svg width={size} height={size} viewBox={`0 0 7 ${rows.length}`} aria-hidden="true" shapeRendering="crispEdges">
    {rows.flatMap((row, y) => [...row].map((pixel, x) => pixel === "#" ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="currentColor" /> : null))}
  </svg>;
}

export function SalesLeaderboard({ board, month, title, getInitials, rankNumber, trophy, origin, trigger, close }) {
  const back = useRef(null);
  const ranking = useRef(null);
  const returnIris = useRef(null);
  const [expanded, setExpanded] = useState(null);
  const detailsId = useId();

  useEffect(() => {
    back.current?.focus({ preventScroll: true });
    return () => {
      const pending = returnIris.current;
      returnIris.current = null;
      pending?.removeMotionListener();
      pending?.iris.cancel();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [trigger]);

  function requestClose() {
    if (returnIris.current) return;
    const panel = ranking.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!panel?.animate || reduced.matches ||
        document.querySelector(".lpc > [data-sales-motion-root]")) {
      close();
      return;
    }

    const bounds = trigger?.isConnected ? trigger.getBoundingClientRect() : null;
    const x = bounds?.width ? `${bounds.left + bounds.width / 2}px` : origin?.x ?? "50%";
    const y = bounds?.height ? `${bounds.top + bounds.height / 2}px` : origin?.y ?? "55%";
    const style = getComputedStyle(panel);
    const iris = panel.animate([
      { clipPath: style.clipPath === "none" ? `circle(150vmax at ${x} ${y})` : style.clipPath },
      { clipPath: `circle(0px at ${x} ${y})` },
    ], {
      duration: Number.parseFloat(style.getPropertyValue("--rank-return-ms")),
      easing: style.getPropertyValue("--rank-return-easing").trim(),
      fill: "forwards",
    });
    panel.dataset.returning = "";
    const onMotionChange = () => { if (reduced.matches) iris.finish(); };
    const removeMotionListener = () => reduced.removeEventListener("change", onMotionChange);
    const pending = { iris, removeMotionListener };
    returnIris.current = pending;
    const settle = () => {
      removeMotionListener();
      if (returnIris.current === pending && panel.isConnected) {
        returnIris.current = null;
        close();
      }
    };
    reduced.addEventListener("change", onMotionChange);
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
    if (!returnIris.current) setExpanded(previous => previous === row.k ? null : row.k);
  };

  return <><div className="sales-ranking-shield" aria-hidden="true" /><div ref={ranking} className="sales-ranking" aria-label="Leaderboard" role="dialog" aria-modal="true"
    style={{ "--board-x": origin?.x ?? "50%", "--board-y": origin?.y ?? "55%" }}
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
              <span className="sales-rank-emblem" aria-hidden="true"><span className="sales-rank-avatar">{mine ? <SalesOwnBadge initials={initials(row)} /> : row.rank === 1 ? trophy : <Mark name="flame" size={18} />}</span></span>
              <strong>{nm.split(" ")[0]}</strong>
              <span className="sales-rank-units" aria-hidden="true">{rankNumber(row.units)}</span>
              <span className="sales-rank-place"><Mark name="step" />{place}{mine && <small>You</small>}</span>
            </button>;
          })}
          {podium.some(row => row.k === expanded) && <p className="sales-podium-detail" aria-hidden="true">
            {title(expanded)} · {podium.find(row => row.k === expanded).units} this month
          </p>}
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
              <strong>{title(row.k)}{row === me && <small>You</small>}</strong>
              <b>{row.units}</b>
              <i aria-hidden="true">{expanded === row.k ? "−" : "+"}</i>
            </button>
            <p id={idFor(row)} className="sales-rank-detail" hidden={expanded !== row.k}>
              {row.units} this month
            </p>
          </li>
        ))}
      </ol> : <p>No sales to rank yet.</p>}
    </div>
  </div></>;
}
