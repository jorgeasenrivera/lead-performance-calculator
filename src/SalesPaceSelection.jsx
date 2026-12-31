import React, { useRef } from "react";
import "./sales-pace-selection.css";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short", day: "numeric", timeZone: "UTC",
});

export function SalesPaceSelection({ date, daysInMonth, trail, report, selection, onSelect }) {
  const gesture = useRef(null);
  const today = Number(date.slice(-2));
  const day = selection ?? today;
  const iso = `${date.slice(0, 7)}-${String(day).padStart(2, "0")}`;
  const label = dateFormat.format(new Date(iso));
  const entry = report?.rows?.find(item => item.day === iso);
  let value;
  if (!report) value = "Loading report";
  else if (!report.rows) value = "Report unavailable";
  else if (!entry?.row) value = "No report";
  else if (entry.rowKey !== report.fullKey) value = "Report unavailable";
  else if (!Number.isFinite(entry.row.units) || entry.row.units < 0) value = "Units unavailable";
  else value = `${entry.row.units} sold`;

  const select = next => onSelect(Math.max(1, Math.min(today, next)));
  const selectAt = event => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    if (width > 0) select(Math.round((event.clientX - left) / width * (daysInMonth - 1)) + 1);
  };
  const x = trail.x(day);
  const top = 3;
  const tagWidth = 178;
  const tagX = Math.min(trail.W - tagWidth, x + 8);
  return <g>
    {selection != null && <g aria-hidden="true" pointerEvents="none">
      <rect className="sales-pace-band" x={Math.max(0, Math.min(trail.W - 6, x - 3))}
        y={top} width="6" height={trail.bottom - top} rx="1" />
      <g data-sales-pace-readout="" transform={`translate(${tagX} ${top})`}>
        <rect className="sales-pace-readout-bg" width={tagWidth} height="38" rx="6" />
        <text className="sales-pace-readout-text" x={tagWidth / 2} y="16" textAnchor="middle">{label} · {value}</text>
        <text className="sales-pace-readout-text" x={tagWidth / 2} y="31" textAnchor="middle">Estimated trend &amp; bands</text>
      </g>
    </g>}
    <rect className="sales-pace-zone" data-sales-pace-scrub=""
      x="0" y={top} width={trail.W} height={trail.bottom - top}
      tabIndex={0} role="slider" aria-label="Pace report day"
      aria-valuemin={1} aria-valuemax={today} aria-valuenow={day} aria-valuetext={`${label}, ${value}`}
      onKeyDown={event => {
        const next = { ArrowLeft: day - 1, ArrowDown: day - 1, ArrowRight: day + 1, ArrowUp: day + 1,
          Home: 1, End: today }[event.key];
        if (!Number.isInteger(next)) return;
        event.preventDefault();
        select(next);
      }}
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, axis: null };
      }}
      onPointerMove={event => {
        const drag = gesture.current;
        if (drag?.id !== event.pointerId) return;
        if (!drag.axis) {
          const dx = Math.abs(event.clientX - drag.x);
          const dy = Math.abs(event.clientY - drag.y);
          if (Math.max(dx, dy) > 7) drag.axis = dx > dy ? "x" : "y";
        }
        if (drag.axis !== "x") return;
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId);
        selectAt(event);
      }}
      onPointerUp={event => {
        if (gesture.current?.id !== event.pointerId) return;
        if (gesture.current.axis !== "y") selectAt(event);
        gesture.current = null;
      }}
      onPointerCancel={() => { gesture.current = null; }}
      onLostPointerCapture={() => { gesture.current = null; }} />
  </g>;
}
