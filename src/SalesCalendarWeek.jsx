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

export function watchMonthSpread(el, openWeek) {
  let gesture;
  const distance = ([a,b]) => Math.hypot(a.clientX-b.clientX, a.clientY-b.clientY);
  const start = e => {
    if (e.touches.length !== 2) { gesture = undefined; return; }
    const [a,b] = e.touches;
    const x = (a.clientX+b.clientX)/2, y = (a.clientY+b.clientY)/2;
    const cells = [...el.querySelectorAll("[data-week-anchor]")].map(node => ({
      key: node.dataset.weekAnchor, rect: node.getBoundingClientRect(),
    }));
    const row = cells.filter(({rect}) => y >= rect.top && y <= rect.bottom);
    const anchor = row.reduce((best, cell) => !best ||
      Math.abs(cell.rect.left+cell.rect.width/2-x) < Math.abs(best.rect.left+best.rect.width/2-x) ? cell : best, null);
    const initial = distance([a,b]);
    if (!anchor || initial < 12) return;
    if (e.cancelable) e.preventDefault();
    gesture = { key: anchor.key, initial, expanded: false };
  };
  const move = e => {
    if (!gesture || e.touches.length !== 2) return;
    if (e.cancelable) e.preventDefault();
    const change = distance(Array.from(e.touches));
    gesture.expanded = change >= gesture.initial * 1.24 && change - gesture.initial >= 22;
  };
  const finish = e => {
    const key = gesture?.expanded && gesture.key;
    gesture = undefined;
    if (key && e.touches.length < 2) openWeek(key);
  };
  const cancel = () => { gesture = undefined; };
  const events = [["touchstart",start],["touchmove",move],["touchend",finish],["touchcancel",cancel]];
  events.forEach(([name,fn]) => el.addEventListener(name,fn,{ passive:false }));
  return () => events.forEach(([name,fn]) => el.removeEventListener(name,fn));
}
