import React, { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { SalesTimedWeek } from "./SalesTimedWeek.jsx";
import { monthCells, offsetDay } from "./sales-home-week.mjs";
import { calendarPinchVisual, shiftTime, timedWeekDates } from "./sales-timed-week.mjs";
import { calendarDay } from "./sales-calendar-day.mjs";
import "./sales-calendar.css";

const format = (key, options) => new Date(key + "T12:00:00Z").toLocaleDateString("en-US", { ...options, timeZone:"UTC" });
const short = key => format(key, { month:"short", day:"numeric" });
const compact = minutes => shiftTime(minutes).replace(":00", "");

function CurrentTime({ zone, first, last, date, index }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const update = () => setNow(new Date());
    const id = setInterval(update, 15000);
    document.addEventListener("visibilitychange", update);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", update); };
  }, []);
  if (now.toLocaleDateString("en-CA", {timeZone:zone}) !== date) return null;
  const [h,m] = now.toLocaleTimeString("en-GB", {hour:"2-digit", minute:"2-digit", timeZone:zone}).split(":").map(Number);
  const minute = 60*h+m;
  return minute < first || minute >= last ? null :
    <i aria-hidden="true" className="sc-now" style={{"--column":index, top:"calc(var(--stw-hour) * " + (minute-first)/60 + ")"}}>
      <span><b>{h%12 || 12}:{String(m).padStart(2,"0")}</b></span>
    </i>;
}

function Selected({ item, open }) {
  return <button type="button" className="sc-selected" onClick={open}>
    <small>{format(item.key,{ weekday:"long", month:"long", day:"numeric" })}</small>
    <strong>{item.shift}</strong>
    {item.row ? <span>Activity on file ›</span> : item.report === "no-report" && <span>Not reported</span>}
  </button>;
}

function Details({ item, close, grade, Icon, Digits, dealership }) {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  const { key, row, shift, report, times } = item;
  // Match Manager’s daily tracker override. A missing configuration cannot opt a store in.
  const outreach = dealership && (dealership.trackerOutreach !== undefined
    ? !!dealership.trackerOutreach : dealership.id === "driver-s-mart-winter-park");
  const score = report === "reported" ? grade(row) : null;
  return <dialog ref={dialog} className="sc-detail" aria-labelledby="sc-detail-date"
    onCancel={e=>{e.stopPropagation();close();}} onClick={e=>{ if(e.target===dialog.current) close(); }}>
    <article>
      <header>
        <h2 id="sc-detail-date">{format(key,{weekday:"short", month:"short", day:"numeric"})}</h2>
        {row && times.length>0 && <p>Scheduled shift and activity on file.</p>}
        <button type="button" aria-label="Close day" onClick={close}><Icon glyph="close" size={14}/></button>
      </header>
      <div className="sc-shift" data-timed={times.length>0}>
        <Icon glyph="clock" size={18}/><div><small>Shift</small><strong>{shift}</strong></div>
      </div>
      {report==="no-report" && <p>Not reported</p>}
      {row && <>
        <h3>Activity on file</h3>
        {row.units != null && <div className="sc-units"><b>Units delivered</b>
          {Number.isInteger(row.units) && row.units>=0 ? <Digits value={row.units} cell={4} gap={2} color="#f8eac5"/> : <strong>{row.units}</strong>}
        </div>}
        {[["handset","Calls made",row.calls],["video","Videos sent",row.video],["phone","Texts sent",outreach ? row.text : null],
          ["check","Tasks",row.tasks == null ? null : row.tasksPosted ? row.tasks+" / "+row.tasksPosted : row.tasks],
          ["star","RockEd",typeof row.rocked==="boolean" ? row.rocked?"Yes":"No" : null]].map(([icon,label,value]) =>
          value != null && <div className="sc-stat" key={label}><span><Icon glyph={icon} size={15}/></span>{label}<b>{value}</b></div>)}
        {score && !score.noData && <p>{score.points ? "+"+score.points : "Clean"}
          {score.missed.length>0 && " · Slipped on "+score.missed.join(", ")}</p>}
      </>}
    </article>
  </dialog>;
}

function reduced(el) {
  return el.closest("[data-sales-reduce-motion], [data-sales-motion-root]") ||
    matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const unit = value => Math.min(1, Math.max(0, value));

// Recovered v108 calendarReleaseMotion and morphStageFrame. Both directions
// use one normalized progress value for the aperture, body, and switch.
function releaseCurve(from, to, velocity) {
  const delta = to - from;
  const toward = velocity * Math.sign(delta);
  const duration = Math.min(265, Math.max(122, 145 + 110 * Math.abs(delta) - Math.max(0, toward) * 3100));
  const slope = delta === 0 ? 0 : Math.min(2.6, Math.max(0, velocity * duration / delta));
  return { duration, at(elapsed) {
    const t = unit(elapsed / duration);
    return from + delta * (t*t*(3-2*t) + slope*t*(1-t)*(1-t));
  } };
}

function paintGesture(gesture, rawProgress) {
  const { body, segments, source, dest, top, height, inward } = gesture;
  if (!body) return;
  gesture.painted = rawProgress;
  const progress = calendarPinchVisual(rawProgress);
  const fraction = Math.min(1, Math.max(.04, height / Math.max(1, source)));
  const bottom = Math.max(0, dest-top-height);
  body.style.setProperty("--sc-progress", progress);
  const reveal = Math.min(1, progress / .1);
  body.style.setProperty("--sc-arrive-alpha", Math.min(1, (.18 + progress * .88) * reveal));
  body.style.setProperty("--sc-height", source+(dest-source)*progress+"px");
  body.style.setProperty("--sc-cut-top", top*(1-progress)+"px");
  body.style.setProperty("--sc-cut-bottom", bottom*(1-progress)+"px");
  body.style.setProperty("--sc-base-y", (inward ? top*progress : 0)+"px");
  body.style.setProperty("--sc-base-scale", inward ? 1+(fraction-1)*progress : 1+.16*progress);
  body.style.setProperty("--sc-arrive-scale", inward ? 1 : .8+.2*progress);
  segments.style.setProperty("--sc-thumb", 100*(inward ? progress : 1-progress)+"%");
  segments.style.setProperty("--sc-week-ink", (inward ? progress : 1-progress)<.48 ? "#fff5df" : "var(--ink)");
  segments.style.setProperty("--sc-month-ink", (inward ? progress : 1-progress)>.52 ? "#fff5df" : "var(--ink)");
}

export function SalesCalendar({ day, today, select, view, setView, close, published, canWeek, monthGrid,
  browseMonth, legacy, fallback, byDay, zone, grade, Icon, Digits, buzz, dealership }) {
  const page = useRef(null);
  const [detail, setDetail] = useState(false);
  const [base, setBase] = useState(canWeek ? view : "month");
  const week = canWeek && view==="week";
  const mode = week ? "week" : "month";
  const spread = useRef(null);
  // A second contact can turn any Month press into a spread. Defer the
  // global press tick until a real tap resolves. WebKit may deliver its
  // click as a MouseEvent without pointerType, so retain the touch target.
  const deferPress = canWeek && !week && !detail;
  const touchButton = useRef(null);
  const rememberPress = event => {
    touchButton.current = event.pointerType==="touch" ? event.target.closest("button") : null;
  };
  const finishPress = event => {
    const button = touchButton.current;
    touchButton.current = null;
    if (button && event.detail && button===event.target.closest("button")) buzz("tick",true);
  };
  const blockTouchClick = useRef(null);
  useLayoutEffect(() => {
    if (!canWeek || detail) return;
    const dialog = page.current;
    const surface = dialog.querySelector(".sc-main");
    let drag;
    let consumed = false;
    let touchedButton;
    const start = event => {
      if (event.touches.length !== 1) {
        drag = null;
        consumed = true;
        return;
      }
      const [touch] = event.touches;
      const scroll = event.target.closest(".stw-week-scroll") || dialog;
      drag = { x: touch.clientX, y: touch.clientY, scroll, top: scroll.scrollTop };
      consumed = false;
      touchedButton = event.target.closest("button");
      blockTouchClick.current = null;
    };
    const move = event => {
      if (!drag || event.touches.length !== 1) return;
      const [touch] = event.touches;
      const dy = touch.clientY - drag.y;
      const dx = touch.clientX - drag.x;
      if (!consumed && (Math.abs(dy) <= 8 || Math.abs(dy) <= Math.abs(dx))) return;
      if (event.cancelable) event.preventDefault();
      consumed = true;
      // v108 drives the timed grid directly so Safari cannot take the pan
      // before a second finger lands. Keep the same scaled displacement.
      const { scroll, top } = drag;
      const scale = scroll.clientHeight / Math.max(1, scroll.getBoundingClientRect().height);
      scroll.scrollTop = top - dy * scale;
    };
    const finish = event => {
      if (event.touches.length) return;
      if (consumed) {
        if (event.cancelable) event.preventDefault();
        blockTouchClick.current = { button: touchedButton, until: performance.now() + 430 };
        touchButton.current = null;
      }
      drag = null;
      consumed = false;
    };
    const listeners = [["touchstart", start], ["touchmove", move], ["touchend", finish], ["touchcancel", finish]];
    const options = { capture: true, passive: false };
    for (const [name, handler] of listeners) surface.addEventListener(name, handler, options);
    return () => {
      for (const [name, handler] of listeners) surface.removeEventListener(name, handler, options);
    };
  }, [canWeek, detail]);
  const [preview, setPreview] = useState(null);
  const target = preview && canWeek ? (preview === "month" ? "month" : "week") : mode;
  const weekDay = canWeek && preview && preview !== "month" ? preview : day;
  useLayoutEffect(() => {
    if (!canWeek) {
      spread.current = null;
      setPreview(null);
    }
  }, [canWeek]);
  const days = timedWeekDates(weekDay);
  function regrab(inward) {
    const gesture = spread.current;
    if (!gesture?.returning || gesture.inward !== inward || reduced(page.current)) return 0;
    cancelAnimationFrame(gesture.frame);
    gesture.owner = {};
    gesture.returning = false;
    gesture.progress = gesture.painted ?? gesture.progress;
    gesture.velocity = 0;
    gesture.changedAt = performance.now();
    gesture.body?.removeAttribute("data-sc-settle");
    return gesture.progress;
  }
  function trackGesture(progress, inward, destination) {
    if (reduced(page.current)) return;
    const now = performance.now();
    if (!spread.current) {
      if (!progress) return;
      const sourceLayer = page.current.querySelector(".sc-rest");
      const selectedRow = inward ? null : sourceLayer?.querySelector('[data-week-anchor][aria-pressed="true"]');
      const rowRect = selectedRow?.getBoundingClientRect();
      const sourceTop = rowRect ? rowRect.top - sourceLayer.getBoundingClientRect().top : null;
      spread.current = { inward, progress: 0, velocity: 0, changedAt: now,
        sourceTop, sourceRowHeight: rowRect?.height };
      setPreview(destination);
    }
    const gesture = spread.current;
    gesture.velocity = .34*gesture.velocity + .66*(progress-gesture.progress)/Math.max(8,now-gesture.changedAt);
    gesture.changedAt = now;
    gesture.progress = progress;
    cancelAnimationFrame(gesture.frame);
    gesture.frame = requestAnimationFrame(() => paintGesture(gesture, gesture.progress));
  }
  function releaseGesture(commit, destination) {
    const gesture = spread.current;
    if (!gesture) return;
    cancelAnimationFrame(gesture.frame);
    const owner = {};
    gesture.owner = owner;
    gesture.returning = !commit;
    if (commit) setPreview(null);
    const finish = () => {
      if (spread.current !== gesture || gesture.owner !== owner) return;
      spread.current = null;
      if (commit) setBase(destination);
      else setPreview(null);
    };
    if (!gesture.body || Math.abs(Number(commit)-gesture.progress)<.012) {
      finish();
      return;
    }
    const now = performance.now();
    const recent = Math.max(0, 1-(now-gesture.changedAt)/95);
    const curve = releaseCurve(gesture.painted ?? gesture.progress, Number(commit), gesture.velocity*recent);
    gesture.body.dataset.scSettle = commit ? "commit" : "return";
    const step = time => {
      if (spread.current !== gesture || gesture.owner !== owner) return;
      const elapsed = Math.max(0,time-now);
      paintGesture(gesture,curve.at(elapsed));
      if (elapsed>=curve.duration) finish();
      else gesture.frame = requestAnimationFrame(step);
    };
    gesture.frame = requestAnimationFrame(step);
  }
  useImperativeHandle(monthGrid, () => ({
    element: page.current.querySelector(".sc-main"),
    selectedDay: day,
    regrab: () => regrab(false),
    track(key, progress) {
      trackGesture(progress, false, key);
    },
    release(commit) {
      releaseGesture(commit, "week");
      if (commit) buzz("tick",true);
    }
  }), [day, buzz]);
  const weekMorph = {
    regrab: () => regrab(true),
    track: progress => trackGesture(progress, true, "month"),
    release: commit => releaseGesture(commit, "month"),
  };
  const cells = monthCells(day);
  const start = timedWeekDates(day.slice(0,7)+"-01")[0];
  const rows = Math.ceil(cells.length/7);
  const get = key => calendarDay(key,today,byDay,published,legacy,fallback);
  const selected = get(day);
  const card = <Selected item={selected} open={()=>setDetail(true)}/>;
  useLayoutEffect(() => {
    const el = page.current;
    el.showModal();
    return () => el.close();
  }, []);
  useLayoutEffect(() => {
    const el = page.current;
    const body = el.querySelector(".sc-body");
    if (base===target) {
      // Remember the settled height, including text-size and viewport changes.
      const remember = () => body.style.setProperty("--from-h", body.offsetHeight + "px");
      remember();
      const observer = new ResizeObserver(remember);
      observer.observe(body);
      return () => observer.disconnect();
    }
    // Overlay copies SalesMotion.effective to its portal child. Inline mounts
    // inherit the same preference from the Sales stack.
    if (reduced(el)) {
      setBase(mode);
      return;
    }
    const arrival = el.querySelector(".sc-transfer");
    const gesture = spread.current;
    const segments = el.querySelector(".sc-segments");
    if (gesture) {
      const outgoing = body.querySelector(".sc-base");
      const cell = gesture.inward ? arrival.querySelector('[data-week-anchor][aria-pressed="true"]') : null;
      const origin = cell?.getBoundingClientRect();
      const layer = arrival.getBoundingClientRect();
      const scale = layer.height > 0 ? arrival.offsetHeight / layer.height : 1;
      const height = gesture.sourceRowHeight ?? (origin ? origin.height * scale : 66);
      const top = Math.max(0, gesture.sourceTop ?? (origin ? (origin.top-layer.top)*scale : 0));
      Object.assign(gesture, { body, segments, top, height,
        source: Number.parseFloat(body.style.getPropertyValue("--from-h")) || outgoing.offsetHeight,
        dest: arrival.offsetHeight,
      });
      // Measure the arriving grid in its normal stretched layout. Keep
      // both panel allocations while they are temporarily out of flow.
      body.style.setProperty("--sc-source-height", gesture.source+"px");
      body.style.setProperty("--sc-destination-height", gesture.dest+"px");
      body.style.setProperty("--sc-origin", top+height/2+"px");
      body.dataset.scGesture = gesture.inward ? "inward" : "outward";
      segments.classList.add("sc-gesture-thumb");
      paintGesture(gesture, gesture.progress);
      return () => {
        cancelAnimationFrame(gesture.frame);
        if (spread.current === gesture) spread.current = null;
        delete body.dataset.scGesture;
        delete body.dataset.scSettle;
        segments.classList.add("sc-gesture-landing");
        segments.classList.remove("sc-gesture-thumb");
        requestAnimationFrame(() => requestAnimationFrame(() => segments.classList.remove("sc-gesture-landing")));
      };
    }
    // Keep the existing non-gesture button transition.
    body.style.setProperty("--to-h", body.offsetHeight + "px");
    body.classList.add("sc-moving");
    const cell = el.querySelector(`[data-week-anchor="${weekDay}"]`);
    if (cell) body.style.setProperty("--origin", cell.offsetTop + cell.offsetHeight / 2 + "px");
    let live = true;
    Promise.allSettled(arrival.getAnimations().map(animation=>animation.finished)).then(()=>{
      if (live) setBase(target);
    });
    return () => {
      live=false;
      body.classList.remove("sc-moving");
    };
  }, [base,target]);
  const move = delta => week ? select(offsetDay(day,delta*7)) : browseMonth(delta);
  const headerMode = spread.current?.body ? base : mode;
  const title = headerMode==="week" ? short(days[0])+" – "+short(days[6]) : format(day,{month:"long",year:"numeric"});
  const month = (target==="month" || mode==="month" || base==="month") && <div className="sc-month">
    <div className="sc-labels" aria-hidden="true">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(label=><b key={label}>{label}</b>)}</div>
    <div className="sc-days" style={{"--rows":rows}}>
      {Array.from({length:rows*7},(_,i)=>{
        const key = offsetDay(start,i);
        const item = get(key);
        const other = key.slice(0,7)!==day.slice(0,7);
        return <button key={key} type="button" data-week-anchor={key} className={other?"sc-other":""}
          aria-pressed={day===key} aria-current={today===key?"date":undefined}
          aria-label={[format(key,{dateStyle:"full"}),!other && item.shift,item.row && "Activity on file"].filter(Boolean).join(", ")}
          onClick={()=>{select(key); setDetail(true);}}>
          <span className="sc-date"><b>{Number(key.slice(-2))}</b>
            {item.row && <i className="sc-diamond"/>}
          </span>
          {item.times.map(([a,b])=><span className="sc-mini" key={a}>{compact(a)}<br/>{compact(b)}</span>)}
        </button>;
      })}
    </div>
    <small className="sc-legend">
      <span><i className="sc-swatch"/> Shift</span>
      <span><i className="sc-diamond"/> Activity on file</span>
    </small>
    {card}
  </div>;
  return <dialog className="sc-page" aria-label="Schedule" ref={page} onCancel={close}>
    <main className="sc-main" data-calendar-mode={mode} data-spread={canWeek && !detail || undefined}
      data-nopress={deferPress || undefined}
      onPointerDownCapture={deferPress ? rememberPress : undefined}
      onClickCapture={event => {
        const blocked = blockTouchClick.current;
        if (event.detail && blocked?.button === event.target.closest("button") && performance.now() < blocked.until) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onClick={deferPress ? finishPress : undefined}>
      <button type="button" className="sc-home" aria-label="Home" onClick={close}><span aria-hidden="true">‹</span> Home</button>
      {canWeek && <div className="sc-segments" role="group" aria-label="Schedule view">
        <i style={{transform:week?"translateX(0)":"translateX(100%)"}}/>
        {["week","month"].map(key=><button type="button" key={key} aria-pressed={mode===key}
          onClick={()=>setView(key)}>{key==="week"?"Week":"Month"}</button>)}
      </div>}
      <header className="sc-tools"><h1 aria-live="polite">{title}</h1>
        <div><button type="button" onClick={()=>select(today)}>Today</button>
          <button type="button" aria-label={"Previous "+mode} onClick={()=>move(-1)}>‹</button>
          <button type="button" aria-label={"Next "+mode} onClick={()=>move(1)}>›</button></div></header>
      <div className="sc-body" style={{"--origin":(Math.floor(cells.indexOf(day)/7)+.5)*100/rows+"%"}}>
        {[base, ...(base!==target?[target]:[])].map(key=>
          <div key={key} className={key!==target?"sc-base":base!==target?"sc-transfer":"sc-rest"}
            ref={node => { if (node) node.inert = key !== mode; }}
            aria-hidden={key!==mode || undefined}
            onClickCapture={key===mode ? undefined : event => { event.preventDefault(); event.stopPropagation(); }}>
            {key==="month" ? month : <SalesTimedWeek day={weekDay} selectDay={select}
              gestureDisabled={!week || detail} weekMorph={week && !detail ? weekMorph : undefined} publishedDays={published.publishedDays} closeWeek={()=>{buzz("tick",true);setView("month");}}
              selectedCard={preview ? <Selected item={get(weekDay)}/> : card} marker={(date,first,last)=>date===today && <CurrentTime index={days.indexOf(date)} {...{zone,date,first,last}}/>}/>}
          </div>)}
      </div>
      {detail && <Details item={selected} close={()=>setDetail(false)} {...{grade,Icon,Digits,dealership}}/>}
    </main>
  </dialog>;
}
