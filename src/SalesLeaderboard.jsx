import React, { useEffect, useRef } from "react";
import "./sales-leaderboard.css";

const short = n => Math.round(n * 100) / 100;
const ordinal = n => n + (["st","nd","rd"][n - 1] || "th");

export function SalesLeaderboard({ board, month, title, getInitials, rankNumber, trophy, origin, trigger, close }) {
  const back = useRef(null);

  useEffect(() => {
    back.current?.focus({ preventScroll: true });
    return () => {
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [trigger]);
  const me = board.all[board.meIdx];
  const lead = board.all[0];
  const podium = board.all.filter(x => x.rank <= 3);
  const ties = new Map();
  for (const x of board.all) ties.set(x.rank, (ties.get(x.rank) || 0) + 1);
  const gap = me && lead ? short(Math.max(0, lead.units - me.units)) : null;
  const track = lead?.units > 0 && me ? Math.max(0, Math.min(100, me.units / lead.units * 100)) : 0;

  return <div className="sales-ranking" aria-label="Leaderboard" role="dialog" aria-modal="true"
    style={{ "--board-x": origin?.x ?? "50%", "--board-y": origin?.y ?? "55%" }}
    onKeyDown={event => {
      if (event.key === "Escape") { event.stopPropagation(); close(); }
      // Back is the only action. Keep keyboard focus on the visible surface.
      if (event.key === "Tab") { event.preventDefault(); back.current?.focus({ preventScroll: true }); }
    }}>
    <div className="sales-ranking-inner">
      <button type="button" className="sales-rank-back" ref={back} onClick={close}>‹ Back</button>
      <header className="sales-rank-title">
        <span aria-hidden="true">{trophy}</span>
        <div><h2>Leaderboard</h2><p>{month}</p></div>
      </header>
      {podium.length > 0 && (
        <section className={"sales-podium" + (podium.length === 3 ? " three" : podium.length === 4 ? " four" : "")} aria-label="Podium">
          {podium.map(row => {
            const nm = title(row.k), mine = row === me;
            return <article key={row.k} className={`sales-podium-card place-${row.rank}${mine ? " mine" : ""}`}>
              <span className="sales-rank-avatar" aria-hidden="true">{row.rank === 1 ? trophy : getInitials(nm)}</span>
              <strong>{mine ? "You" : nm.split(" ")[0]}</strong>
              <span className="sales-rank-units" aria-label={String(row.units)}><span aria-hidden="true">{rankNumber(row.units)}</span></span>
              <span className="sales-rank-place">{ties.get(row.rank) > 1 ? "Tied " : ""}{ordinal(row.rank)}</span>
            </article>;
          })}
        </section>
      )}
      {gap !== null && (
        <section className="sales-rank-chase" aria-label="Chase the lead">
          <div><b>{me.rank === 1 ? "In the lead" : "Chase the lead"}</b><strong>{gap > 0 ? `${gap} to tie` : ties.get(1) > 1 ? "Tied for first" : ""}</strong></div>
          <span className="sales-rank-track" aria-hidden="true"><i style={{ width:track+"%" }} /></span>
          <div><span>You · {me.units}</span>{me !== lead && <span>{title(lead.k).split(" ")[0]} · {lead.units}</span>}</div>
        </section>
      )}
      <h3>Full ranking</h3>
      {board.all.length ? <ol className="sales-rank-list">
        {board.all.map(row => (
          <li key={row.k} className={row === me ? "mine" : ""}>
            <span>{row.rank}</span>
            <span>{title(row.k)}{row === me && <small>You</small>}</span>
            <strong>{row.units}</strong>
          </li>
        ))}
      </ol> : <p>No sales to rank yet.</p>}
    </div>
  </div>;
}
