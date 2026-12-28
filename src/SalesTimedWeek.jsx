import React, {useLayoutEffect,useRef,useState} from "react";
import {shiftTime as hour,timedWeekModel} from "./sales-timed-week.mjs";
import "./sales-timed-week.css";

const BASE=46, MIN=28, MAX=92;
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const display = new Intl.DateTimeFormat("en-US",{weekday:"short",month:"short",day:"numeric",timeZone:"UTC"});
const fullDate = new Intl.DateTimeFormat("en-US",{dateStyle:"full",timeZone:"UTC"});
const colors = ["#b7ddab","#afd8bd","#d6e0aa"];
export function SalesTimedWeek({ day, selectDay, publishedDays, closeWeek }) {
  const [scale,setScale]=useState(BASE);
  const closeRef=useRef(closeWeek);
  closeRef.current=closeWeek;
  const scroller=useRef(null), scaleRef=useRef(BASE);
  const {days,first,last}=timedWeekModel(day,publishedDays);
  const scroll = useRef({ first, top: 0, adjusted: false });
  const openingMinute = days.reduce((minute, {times}) => Math.min(minute, times[0]?.[0] ?? minute), 9*60);

  function applyScale(pixels, y, fixedMinute) {
    const el=scroller.current;
    if(!el)return;
    const old=scaleRef.current;
    const anchor=fixedMinute??scroll.current.first+(el.scrollTop+y)*60/old;
    const next=clamp(pixels,MIN,MAX);
    el.style.setProperty("--stw-hour",next+"px");
    el.scrollTop=(anchor-scroll.current.first)*next/60-y;
    scroll.current.adjusted=true;
    scroll.current.top=el.scrollTop;
    scaleRef.current=next;
    setScale(next);
  }
  useLayoutEffect(()=>{
    const el=scroller.current;
    if(!el)return;
    el.style.setProperty("--stw-hour",scaleRef.current+"px");
    const position=scroll.current;
    const hourHeight=scaleRef.current;
    // The grid may already have shrunk and clamped the live scroll offset.
    const minute=position.adjusted ? position.first+position.top*60/hourHeight : openingMinute;
    el.scrollTop=clamp((minute-first)*hourHeight/60,0,Math.max(0,el.scrollHeight-el.clientHeight));
    position.first=first;
    position.top=el.scrollTop;
  },[first,last,openingMinute]);

  useLayoutEffect(()=>{
    const el=scroller.current;
    if(!el)return;
    let pinch;
    const geometry=e=>{
      const [a,b]=e.touches;
      return {d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY),
        y:(a.clientY+b.clientY)/2-el.getBoundingClientRect().top};
    };
    const begin=e=>{
      if(e.touches.length!==2){pinch=null;return}
      const g=geometry(e);
      if(g.d<8)return;
      if(e.cancelable)e.preventDefault();
      pinch={...g,scale:scaleRef.current,minute:scroll.current.first+(el.scrollTop+g.y)*60/scaleRef.current};
    };
    const move=e=>{
      if(e.touches.length!==2){pinch=null;return}
      if(!pinch){begin(e);return;}
      if(e.cancelable)e.preventDefault();
      const g=geometry(e);
      const next=pinch.scale*g.d/pinch.d;
      pinch.close=next <= MIN*.78 && pinch.d-g.d >= 18;
      applyScale(next,g.y,pinch.minute);
    };
    const stop=e=>{
      const close=e.type==="touchend" && pinch?.close && e.touches.length<2;
      pinch=null;
      if(close)closeRef.current?.();
    };
    for(const [name,fn] of [["touchstart",begin],["touchmove",move],["touchend",stop],["touchcancel",stop]])
      el.addEventListener(name,fn,{passive:false});
    return ()=>{for(const [name,fn] of [["touchstart",begin],["touchmove",move],["touchend",stop],["touchcancel",stop]])el.removeEventListener(name,fn)};
  },[]);
  const shift=days.find(item=>item.date===day);
  if(!shift)return null;
  const status={off:"Day off",vacation:"Vacation",unavailable:"Unavailable",closed:"Store closed",missing:"No published shift"};
  return <section className="stw" aria-label="Weekly schedule">
      <div className="stw-week-head" role="group" aria-label="Select a day">
        <span aria-hidden="true"/>
        {days.map(({date:key})=>{const [weekday,...rest]=display.format(new Date(key+"T12:00:00Z")).split(", ");
          return <button type="button" key={key} aria-pressed={key===day} aria-label={`${weekday}, ${rest.join(", ")}`}
            onClick={()=>selectDay(key)}><small aria-hidden="true" className="stw-weekday-full">{weekday}</small><small aria-hidden="true" className="stw-weekday-compact">{weekday.slice(0,2)}</small><b>{Number(key.slice(-2))}</b></button>})}
      </div>
      <div className="stw-week-scroll" role="region" tabIndex={0} ref={scroller} aria-label="Week time grid"
        onScroll={event=>{
          const top=event.currentTarget.scrollTop;
          if(top!==scroll.current.top) scroll.current.adjusted=true;
          scroll.current.top=top;
        }}>
        <div className="stw-week-grid" style={{"--stw-hours":(last-first)/60}}>
          <div className="stw-hour-axis" aria-hidden="true">
            {Array.from({length:(last-first)/60},(_,i)=><small key={i}>{Math.floor(first/60+i)%12||12}{first+i*60<720?"a":"p"}</small>)}
          </div>
          {days.map(({date:key,times,status:state},i)=><div className="stw-day-col" key={key} data-active={key===day}
            role="group" aria-label={fullDate.format(new Date(key+"T12:00:00Z"))}>
            {times.map(([a,b])=><div key={a} className="stw-shift" role="group" aria-label={`${hour(a)} to ${hour(b)}`}
              style={{top:`calc(var(--stw-hour) * ${(a-first)/60})`,height:`calc(var(--stw-hour) * ${(b-a)/60})`,
                background:colors[i%3]}}><span>{hour(a).replace(" AM","a").replace(" PM","p")}</span></div>)}
            {state!=="working"&&<small className="stw-no-time" role="img" aria-label={status[state]}>
              <span className="stw-weekday-full" aria-hidden="true">{state==="missing"?"?":state==="closed"?"Closed":"Off"}</span>
              <span className="stw-weekday-compact" aria-hidden="true">{state==="missing"?"?":state==="closed"?"×":"Off"}</span>
            </small>}
          </div>)}
        </div>
      </div>
      <div className="stw-week-foot">
        <p aria-live="polite"><b>{display.format(new Date(day+"T12:00:00Z"))}</b><br/>
        {shift.status==="working"?shift.times.map(([a,b])=>`${hour(a)} to ${hour(b)}`).join(" · "):status[shift.status]}</p>
        <div className="stw-zoom" role="group" aria-label="Hour spacing">
          <button type="button" disabled={scale<=MIN} aria-label="Make hours smaller"
            onClick={()=>applyScale(scaleRef.current/1.25,scroller.current.clientHeight/2)}>−</button>
          <button type="button" disabled={scale>=MAX} aria-label="Make hours larger"
            onClick={()=>applyScale(scaleRef.current*1.25,scroller.current.clientHeight/2)}>+</button>
        </div>
      </div>
  </section>
}
