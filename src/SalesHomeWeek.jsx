import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { offsetDay, weekDates, weekStart } from "./sales-home-week.mjs";
import "./sales-home-week.css";

const dayLabel = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const radius = 12;
export function SalesHomeWeek({ today, offDays, openDay, calendarIcon }) {
  const start = weekStart(today);
  const scroller = useRef(null);
  const current = useRef(null);
  const [visible, setVisible] = useState(radius);
  const pages = useMemo(() => Array.from({ length: radius * 2 + 1 }, (_, i) => offsetDay(start, (i - radius) * 7)), [start]);
  useLayoutEffect(() => {
    const rail = scroller.current;
    const target = current.current;
    if (!rail || !target) return;
    const scrollToPage = () => { rail.scrollLeft = target.offsetLeft; setVisible(radius); };
    scrollToPage();
  }, [start]);
  return (
    <section className="sh-week" aria-label="Your schedule">
      <div className="sh-week-tools">
        <button className="sh-week-open" type="button" onClick={() => openDay(today)} aria-label="Open schedule for today">{calendarIcon}</button>
      </div>
      <div className="sh-week-scroll" ref={scroller} role="group" aria-label="Scroll by week" tabIndex={0}
        onScroll={e => { const el = e.currentTarget; if (el.clientWidth) setVisible(Math.round(el.scrollLeft / el.clientWidth)); }}
        onKeyDown={e => {
          if (e.target !== e.currentTarget || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
          e.preventDefault();
          e.currentTarget.scrollBy({ left: (e.key === "ArrowLeft" ? -1 : 1) * e.currentTarget.clientWidth });
        }}>
        {pages.map((key, page) => <div className="sh-week-page" key={key} ref={key === start ? current : null}>
          {weekDates(key).map((day, i) => <button
            className="sh-week-day" key={day} type="button" tabIndex={page === visible ? undefined : -1} aria-current={day === today ? "date" : undefined}
            aria-label={dayLabel.format(new Date(day + "T12:00:00Z")) + (offDays.has(day) ? ", day off" : "")}
            onClick={() => openDay(day)}>
            <span>{names[i]}</span><b>{Number(day.slice(-2))}</b>
          </button>)}
        </div>)}
      </div>
    </section>
  );
}
