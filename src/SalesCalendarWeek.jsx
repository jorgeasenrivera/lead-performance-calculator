import React, { useEffect, useMemo, useState } from "react";
import { SalesTimedWeek } from "./SalesTimedWeek.jsx";
import { timedWeekDates } from "./sales-timed-week.mjs";
import { keepWeekReply, weekPublishedRows } from "./sales-week-published.mjs";

export function useSalesCalendarPublished({ storeId, accountId, day, view, enabled, getToken }) {
  const scope = useMemo(() => ({ storeId, accountId }), [storeId, accountId]);
  const monthKey = (view === "week" ? [...new Set(timedWeekDates(day).map(key => key.slice(0, 7)))] : [day.slice(0, 7)]).join(",");
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!enabled || !storeId || !accountId) { setState(null); return; }
    let dead = false;
    const months = monthKey.split(",").filter(Boolean);
    let active;
    const refresh = async () => {
      const batch = Symbol();
      active = batch;
      setState(prev => ({
        scope, batch, refused: false, withdrawn: prev?.scope === scope && !!prev.withdrawn,
        snapshots: prev?.scope === scope ? prev.snapshots : {},
      }));
      try {
        const lib = await import("./scheduler-own-day.mjs");
        const token = await getToken();
        if (dead || active !== batch) return;
        const request = lib.ownMonthRequest({ getToken: async () => token });
        await Promise.all(months.map(async month => {
          const reply = await lib.readOwnMonth({ ...scope, month, request });
          if (dead || active !== batch) return;
          setState(prev => keepWeekReply(prev, { scope, batch, months, month, reply }));
        }));
      } catch {
        // Temporary read failure is not a withdrawal.
      }
    };
    refresh();
    const onShow = () => { if (!document.hidden) refresh(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { dead = true; document.removeEventListener("visibilitychange", onShow); };
  }, [scope, monthKey, enabled, getToken, storeId, accountId]);
  return { publishedDays: enabled ? weekPublishedRows(state, scope, monthKey.split(",")) : [],
    read: enabled && state?.scope === scope ? state : null };
}

export function SalesCalendarWeek({ day, selectDay, closeWeek, publishedDays }) {
  return <SalesTimedWeek day={day} selectDay={selectDay} closeWeek={closeWeek} publishedDays={publishedDays} />;
}

// MyCorner owns the authorized Week commit. The mounted calendar supplies
// the gesture surface and renders a reversible preview without changing dates.
export function watchMonthSpread({ element:el, selectedDay, regrab, track, release }, openWeek) {
  let gesture;
  const distance = ([a,b]) => Math.hypot(a.clientX-b.clientX, a.clientY-b.clientY);
  const cancel = () => {
    if (gesture) release(false);
    gesture = undefined;
  };
  const start = e => {
    if (el.dataset.calendarMode !== "month" || e.touches.length !== 2 || el.querySelector(".sc-detail[open]")) { cancel(); return; }
    if (gesture) return;
    const [a,b] = e.touches;
    const x = (a.clientX+b.clientX)/2, y = (a.clientY+b.clientY)/2;
    const cells = [...el.querySelectorAll(".sc-days [data-week-anchor]")].map(node => ({
      key: node.dataset.weekAnchor, rect: node.getBoundingClientRect(),
    }));
    const row = cells.filter(({rect}) => y >= rect.top && y <= rect.bottom);
    const anchor = row.reduce((best, cell) => !best ||
      Math.abs(cell.rect.left+cell.rect.width/2-x) < Math.abs(best.rect.left+best.rect.width/2-x) ? cell : best, null);
    const initial = distance([a,b]);
    if (initial < 12) return;
    if (e.cancelable) e.preventDefault();
    const interruptedAt = regrab();
    gesture = { key: anchor?.key || selectedDay, initial, interruptedAt, expanded: interruptedAt >= 0.55 };
  };
  const move = e => {
    if (!gesture) return;
    if (el.dataset.calendarMode !== "month" || e.touches.length !== 2) { cancel(); return; }
    if (e.cancelable) e.preventDefault();
    const ratio = distance(Array.from(e.touches)) / gesture.initial;
    const { interruptedAt } = gesture;
    const raw = interruptedAt > 0 ? interruptedAt + (ratio - 1) / 0.4 : (ratio - 1.06) / 0.4;
    const progress = Math.max(0, Math.min(1, raw));
    gesture.expanded = progress >= 0.55;
    track(gesture.key, progress);
  };
  const finish = e => {
    if (el.dataset.calendarMode !== "month") { cancel(); return; }
    if (!gesture || e.touches.length >= 2) return;
    const {key, expanded} = gesture;
    gesture = undefined;
    if (e.cancelable) e.preventDefault();
    release(expanded);
    if (expanded) openWeek(key);
  };
  const events = [["touchstart",start],["touchmove",move],["touchend",finish],["touchcancel",cancel]];
  events.forEach(([name,fn]) => el.addEventListener(name,fn,{ passive:false }));
  return () => events.forEach(([name,fn]) => el.removeEventListener(name,fn));
}
