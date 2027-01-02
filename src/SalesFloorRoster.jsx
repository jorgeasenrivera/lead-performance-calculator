import { SalesRosterBadge } from "./SalesBadgePicker.jsx";
import React, { useId, useLayoutEffect, useRef, useState } from "react";
import "./sales-floor-roster.css";

// v108 FloorRoster, anchored to the actual rail inside the zoomed Floor pane.
export function SalesFloorRoster({ active, reduced, line, nameOf, initials, ownId, icon }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null), panel = useRef(null);
  const id = useId();
  const waiting = line.filter(p => p.status === "waiting");
  const people = [...waiting, ...line.filter(p => p.status !== "waiting")];
  const identities = people.map(p => nameOf(p) || "Name unavailable");
  // WebKit includes text zoom a second time in 1cqw. Measure in the
  // track's local CSS pixels before the join flight reads its destination.
  useLayoutEffect(() => {
    const rail = trigger.current.parentElement.querySelector(".mcf-track");
    const size = () => {
      if (!rail.parentElement?.dataset.carry && rail.clientWidth) rail.style.setProperty("--slot", rail.clientWidth / 100 + "px");
    };
    // Install the initial width before enabling the queue's position
    // transitions. Otherwise the join flight targets the uncorrected slot.
    rail.dataset.measuring = "true";
    size();
    void rail.offsetWidth;
    delete rail.dataset.measuring;
    const observer = new ResizeObserver(size);
    observer.observe(rail);
    return () => { observer.disconnect(); rail.style.removeProperty("--slot"); };
  }, []);
  useLayoutEffect(() => {
    if (!open) return;
    if (!active) { setOpen(false); return; }
    const button = trigger.current, pop = panel.current;
    const rail = button.parentElement.querySelector(".mcf-track");
    const pane = rail.closest(".sf-pane"), scroll = rail.closest(".sf-scroll");
    const dock = pane.closest(".lpc")?.querySelector(".ar-bar");
    const list = pop.querySelector("ul");
    const dismiss = e => {
      if (!pop.contains(e.target) && !button.contains(e.target)) setOpen(false);
    };
    const key = e => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setOpen(false);
      button.focus({ preventScroll:true });
    };
    function place() {
      const a = rail.getBoundingClientRect(), frame = pane.getBoundingClientRect();
      const zoom = a.width / rail.offsetWidth;
      if (!zoom || !Number.isFinite(zoom)) return setOpen(false);
      const toolbar = pane.querySelector(".v108-room-toolbar")?.getBoundingClientRect();
      // The guest toolbar is below the rail, so its top is not a safe-area boundary.
      const top = Math.max(frame.top + 18, toolbar && toolbar.top < a.top ? toolbar.top - 6 : frame.top) + 12;
      const end = Math.min(frame.bottom, dock?.getBoundingClientRect().top ?? frame.bottom) - 12;
      const below = end - a.bottom - 8, above = a.top - top - 8;
      const chrome = pop.offsetHeight - list.offsetHeight;
      const wanted = (chrome + list.scrollHeight) * zoom;
      const under = below >= wanted || below >= above;
      const available = (under ? below : above) / zoom;
      if (available < chrome + 22 || a.bottom < top || a.top > end) return setOpen(false);
      const left = Math.max(frame.left + 12, a.right - pop.offsetWidth * zoom);
      pop.style.setProperty("--roster-list-max", (available - chrome) + "px");
      pop.style.setProperty("--roster-arrow", Math.min(pop.offsetWidth - 18, (a.right - left - 20) / zoom) + "px");
      pop.dataset.side = under ? "below" : "above";
      pop.style.left = (left - a.left) / zoom + "px";
      pop.style.top = (under ? (a.height + 8) / zoom : -8 / zoom - pop.offsetHeight) + "px";
      pop.dataset.ready = "true";
    }
    place();
    const entry = !reduced && pop.animate([{ translate: "0 " + (pop.dataset.side === "below" ? -4 : 4) + "px" },
      { translate:"0 0" }], { duration:185, easing:"cubic-bezier(.22,.71,.22,1)" });
    let frame;
    const queuePlace = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    };
    const observer = new ResizeObserver(queuePlace);
    for (const el of [pane, rail, list, ...list.children]) observer.observe(el);
    scroll.addEventListener("scroll", queuePlace, {passive:true});
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", key);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      if (entry) entry.cancel();
      scroll.removeEventListener("scroll", queuePlace);
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", key);
    };
  }, [active, open, reduced]);
  return <>
    <button ref={trigger} className="floor-roster-toggle" type="button" aria-expanded={open}
      aria-controls={open ? id : undefined} aria-label={"Up line, " + waiting.length + " waiting. " + (open ? "Hide" : "Show") + " names"}
      onClick={() => setOpen(v => !v)} />
    {open && <section ref={panel} id={id} role="region" aria-label="On the floor" className="floor-roster-pop" data-reduced={reduced}>
      <header>{icon}<h2>On the floor</h2><small>{waiting.length} waiting</small></header>
      <svg className="roster-snake" viewBox="0 0 116 16" preserveAspectRatio="none" aria-hidden="true">
        <path pathLength="1" d="M116 2H88V12H61V5H34V12H3" />
      </svg>
      <ul tabIndex={0} aria-label="Floor roster">
        {!people.length && <li>Line clear</li>}
        {people.map((p,i) => <li key={p.id}>
          <i aria-hidden="true" className={"floor-person "+(p.id===ownId?"roster-you":p.status==="waiting"?
            (i?"roster-blue":"roster-plum"):p.status==="customer"?"guest-mark":"break-mark")}><SalesRosterBadge person={p.id} initials={initials(nameOf(p))} /></i>
          <strong>{identities[i]}{p.id===ownId?" (You)":""}</strong>
          <span>{p.status==="waiting" ? (i ? "Waiting" : "Next in line") :
            ({customer:"With a guest", lunch:"At lunch", away:"Away"})[p.status] || "Not waiting"}</span>
        </li>)}
      </ul>
    </section>}
  </>;
}
