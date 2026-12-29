import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SalesTimedWeek } from "./SalesTimedWeek.jsx";
import { monthCells, offsetDay } from "./sales-home-week.mjs";
import { shiftTime, timedWeekDates } from "./sales-timed-week.mjs";
import { calendarDay } from "./sales-calendar-day.mjs";
import {useSalesCalendarMotion} from "./useSalesCalendarMotion.js";
import {hourScale} from "./sales-calendar-motion.mjs";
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

// These receipt marks differ from the app-wide handset and camera.
const receiptRows = {
  handset:["0110000","1110000","1100000","0110000","0011011","0001111","0000110"],
  video:["0000000","0000000","0100111","0000101","0000111","0111100","0000000"],
};
function ReceiptIcon({glyph,Icon}) {
  const rows=receiptRows[glyph];
  if(!rows) return <Icon glyph={glyph} size={15}/>;
  return <svg className="pix" data-glyph={glyph} width="15" height="15" viewBox="0 0 7 7" fill="currentColor" aria-hidden="true">
    {rows.map((row,y)=>[...row].map((bit,x)=>bit==="1" &&
      <circle key={y*7+x} cx={x+.5} cy={y+.5} r={.48}/>))}
  </svg>;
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
          value != null && <div className="sc-stat" key={label}><span><ReceiptIcon glyph={icon} Icon={Icon}/></span>{label}<b>{value}</b></div>)}
        {score && !score.noData && <p>{score.points ? "+"+score.points : "Clean"}
          {score.missed.length>0 && " · Slipped on "+score.missed.join(", ")}</p>}
      </>}
    </article>
  </dialog>;
}

export function SalesCalendar({ day, today, select, view, setView, close, published, canWeek, monthGrid,
  browseMonth, legacy, fallback, byDay, zone, grade, Icon, Digits, buzz, dealership }) {
  const page = useRef(null);
  const [detail, setDetail] = useState(false);
  const week = canWeek && view==="week";
  const mode = week ? "week" : "month";
  const {preview,destination,switchTo,reset,zoomRef,blockDay} = useSalesCalendarMotion({
    page,mode,day,monthGrid,canWeek,setView,buzz,
  });
  const [scale,setScale]=useState(hourScale.initial);
  // A second contact can turn any Month press into a spread. Defer the
  // global press tick until a real tap resolves. WebKit may deliver its
  // click as a MouseEvent without pointerType, so retain the touch target.
  const deferPress = canWeek && !detail;
  const touchButton = useRef(null);
  const rememberPress = event => {
    if(event.isPrimary) blockDay.current=0;
    touchButton.current = event.pointerType==="touch" ? event.target.closest("button") : null;
  };
  const finishPress = event => {
    const button = touchButton.current;
    touchButton.current = null;
    if (button && event.detail && button===event.target.closest("button")) buzz("tick",true);
  };
  const weekDay = !week && preview ? preview.date : day;
  const days = timedWeekDates(weekDay);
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
  const move = delta => {
    reset();
    if(week) select(offsetDay(day,delta*7));
    else browseMonth(delta);
  };
  const title = week ? short(days[0])+" – "+short(days[6]) : format(day,{month:"long",year:"numeric"});
  const month = (!week || preview) && <div className="sc-month">
    <div className="sc-labels" aria-hidden="true">{["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(label=><b key={label}>{label}</b>)}</div>
    <div className="sc-days" style={{"--rows":rows}}>
      {Array.from({length:rows*7},(_,i)=>{
        const key = offsetDay(start,i);
        const item = get(key);
        const other = key.slice(0,7)!==day.slice(0,7);
        return <button key={key} type="button" data-week-anchor={key} className={other?"sc-other":""}
          aria-pressed={day===key} aria-current={today===key?"date":undefined}
          aria-label={[format(key,{dateStyle:"full"}),!other && item.shift,item.row && "Activity on file"].filter(Boolean).join(", ")}
          onClick={()=>{
            select(key); setDetail(true);
          }}>
          <span className="sc-date"><b>{Number(key.slice(-2))}</b>
            {item.row && <i className="sc-diamond"/>}
          </span>
          {item.times.map(([a,b])=><span className="sc-mini" key={a}>{compact(a)}<br/>{compact(b)}</span>)}
        </button>;
      })}
    </div>
  </div>;
  const legend = <small className="sc-legend">
      <span><i className="sc-swatch"/> Shift</span>
      <span><i className="sc-diamond"/> Activity on file</span>
    </small>;
  return <dialog className="sc-page" aria-label="Schedule" ref={page} onCancel={close}>
    <main className="sc-main" data-spread={canWeek && !week || undefined}
      data-nopress={deferPress || undefined}
      onPointerDownCapture={rememberPress}
      onClickCapture={event=>{
        // A compatibility click after two contacts has no new pointer press.
        if(event.detail && performance.now()<blockDay.current) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onClick={deferPress ? finishPress : undefined}>
      <button type="button" className="sc-home" aria-label="Home" onClick={close}><span aria-hidden="true">‹</span> Home</button>
      {canWeek && <div className="sc-segments" role="group" aria-label="Schedule view">
        <i style={{transform:week?"translateX(0)":"translateX(100%)"}}/>
        {["week","month"].map(key=><button type="button" key={key} aria-pressed={mode===key}
          onClick={()=>switchTo(key)}>{key==="week"?"Week":"Month"}</button>)}
      </div>}
      <header className="sc-tools"><h1 aria-live="polite">{title}</h1>
        <div><button type="button" onClick={()=>{reset(); select(today);}}>Today</button>
          <button type="button" aria-label={"Previous "+mode} onClick={()=>move(-1)}>‹</button>
          <button type="button" aria-label={"Next "+mode} onClick={()=>move(1)}>›</button></div></header>
      <div className="sc-body">
        {(preview?[mode,destination]:[mode]).map(key=>
          <div key={key} className={!preview?"sc-rest":key===mode?"sc-base":"sc-transfer"}
            ref={node => { if (node) node.inert = !!preview; }}
            aria-hidden={!!preview || undefined}
            onClickCapture={!preview ? undefined : event => { event.preventDefault(); event.stopPropagation(); }}>
            {key==="month" ? month : <SalesTimedWeek day={weekDay} selectDay={select}
              publishedDays={published.publishedDays} calendar={{zoomRef,onScale:setScale}}
              selectedCard={card} marker={(date,first,last)=>date===today && <CurrentTime index={days.indexOf(date)} {...{zone,date,first,last}}/>}/>}
          </div>)}
      </div>
      {!week && legend}
      <div className="stw-week-foot">
        {card}
        {week && <div className="stw-zoom" role="group" aria-label="Hour spacing">
          <button type="button" aria-label="Make hours smaller"
            onClick={()=>scale<=hourScale.min+1 ? switchTo("month") : zoomRef.current?.step(-1)}>−</button>
          <button type="button" aria-label="Make hours larger" disabled={scale>=hourScale.max}
            onClick={()=>zoomRef.current?.step(1)}>+</button>
        </div>}
      </div>
      {week && <small className="sc-helper">Pinch to adjust hours. Keep zooming out for Month.</small>}
      {detail && <Details item={selected} close={()=>setDetail(false)} {...{grade,Icon,Digits,dealership}}/>}
    </main>
  </dialog>;
}
