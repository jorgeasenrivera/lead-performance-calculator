import {useImperativeHandle, useLayoutEffect, useRef, useState} from "react";
import {flushSync} from "react-dom";
import {timedWeekDates} from "./sales-timed-week.mjs";
import {measureTransfer, morphProgress, releaseMotion} from "./sales-calendar-motion.mjs";

const reduced = page => page.closest("[data-sales-reduce-motion], [data-sales-motion-root]") ||
  matchMedia("(prefers-reduced-motion: reduce)").matches;
const pair = ([a,b]) => ({
  gap:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)),
  x:(a.clientX+b.clientX)/2, y:(a.clientY+b.clientY)/2,
});

// The source mode and its authorized data stay active through the last frame.
// MyCorner still owns Month's Week-opening callback and the published reads.
export function useSalesCalendarMotion({page,mode,day,monthGrid,canWeek,setView,buzz}) {
  const [preview,setPreview]=useState(null);
  const zoomRef=useRef(null);
  const timeline=useRef(null);
  const progress=useRef(0);
  const frame=useRef(0);
  const blockDay=useRef(0);
  const disconnect=useRef(null);
  const week=mode==="week";
  const destination=week?"month":"week";
  function reset() {
    cancelAnimationFrame(frame.current);
    progress.current=0;
    setPreview(null);
  }
  useLayoutEffect(()=>{
    reset();
    // The parent owns the Month subscription. Strict Mode can replay this
    // child's effects without replaying the parent on initial dialog mount.
    if(!canWeek) disconnect.current?.();
    return ()=>cancelAnimationFrame(frame.current);
  },[mode,day,canWeek]);
  useLayoutEffect(()=>{
    if (!preview || !canWeek) return;
    const track=measureTransfer(page.current,mode,preview.fromRow===false && !week ? null : preview.date);
    timeline.current=track;
    track.paint(progress.current);
    return ()=>{track.clear();timeline.current=null;};
  },[preview,mode,canWeek]);

  function settle(to,velocity,complete) {
    cancelAnimationFrame(frame.current);
    const from=progress.current;
    if (reduced(page.current) || Math.abs(to-from)<.012) { complete(); return; }
    const curve=releaseMotion(from,to,velocity);
    const start=performance.now();
    function step(now) {
      const elapsed=Math.max(0,now-start);
      progress.current=curve.at(elapsed);
      timeline.current?.paint(progress.current);
      if(elapsed>=curve.duration || reduced(page.current)) flushSync(complete);
      else frame.current=requestAnimationFrame(step);
    }
    frame.current=requestAnimationFrame(step);
  }
  function switchTo(next) {
    if (next===mode) {
      if(preview) settle(0,0,reset);
      return;
    }
    if (!reduced(page.current)) setPreview({date:day});
    settle(1,0,()=>{reset();setView(next);});
  }

  function listen(openWeek) {
    const surface=page.current.querySelector(week?".sc-body":".sc-main");
    let finger=null, pending=null, moveFrame=0;
    function start(event) {
      if (event.touches.length>2) { cancel(); return; }
      // WebKit can dispatch one touchstart per target, both reporting the
      // same pair. Keep the original midpoint after the base becomes inert.
      if (finger || event.touches.length!==2 || surface.querySelector(".sc-detail[open]")) return;
      if (event.cancelable) event.preventDefault();
      cancelAnimationFrame(frame.current);
      const pos=pair(event.touches);
      const hit=document.elementFromPoint(pos.x,pos.y)?.closest("[data-week-anchor]");
      // A re-grab can land on the inert source while it is still folding.
      const cell=hit || (!week && [...surface.querySelectorAll(".sc-base [data-week-anchor]")].find(node=>{
        const rect=node.getBoundingClientRect();
        return pos.x>=rect.left && pos.x<rect.right && pos.y>=rect.top && pos.y<rect.bottom;
      }));
      const key=!week && cell && surface.contains(cell) ? cell.dataset.weekAnchor : day;
      const date=timedWeekDates(key).includes(day)?day:key;
      const zoom=week?zoomRef.current?.begin(pos.y):null;
      finger={initial:pos.gap,date,zoom,interrupted:progress.current,commit:false,
        last:performance.now(),velocity:0};
      blockDay.current=performance.now()+420;
      if(!reduced(page.current)) setPreview({date, fromRow:!!cell});
    }
    function paint() {
      moveFrame=0;
      if(!finger || !pending) return;
      const ratio=pending.gap/finger.initial;
      const result=morphProgress(mode,finger.zoom?.scale,ratio,finger.interrupted);
      const now=performance.now();
      finger.velocity=.34*finger.velocity+.66*(result.progress-progress.current)/Math.max(8,now-finger.last);
      finger.last=now;
      finger.commit=result.commit;
      finger.zoom?.move(ratio,pending.y);
      progress.current=result.progress;
      timeline.current?.paint(progress.current);
      pending=null;
    }
    function move(event) {
      if(!finger || event.touches.length!==2) return;
      if(event.cancelable) event.preventDefault();
      pending=pair(event.touches);
      if(!moveFrame) moveFrame=requestAnimationFrame(paint);
    }
    function release(cancelled) {
      if(!finger) return;
      cancelAnimationFrame(moveFrame);
      if(!cancelled && pending) paint();
      const g=finger;
      finger=pending=null;
      moveFrame=0;
      if(cancelled) g.zoom?.cancel();
      const commit=!cancelled && g.commit;
      const recent=Math.max(0,1-(performance.now()-g.last)/95);
      blockDay.current=performance.now()+430;
      settle(commit?1:0,g.velocity*recent,()=>{
        reset();
        if(!commit) { g.zoom?.finish(); return; }
        if(week) setView("month");
        else openWeek(g.date);
        buzz("tick",true);
      });
    }
    function cancel(){release(true);}
    function end(event) {
      if(!finger || event.touches.length>=2) return;
      if(event.cancelable) event.preventDefault();
      release(false);
    }
    const events=[["touchstart",start],["touchmove",move],["touchend",end],["touchcancel",cancel]];
    for(const [name,fn] of events) surface.addEventListener(name,fn,{passive:false});
    let attached=true;
    const detach=()=>{
      if(!attached) return;
      attached=false;
      if(disconnect.current===detach) disconnect.current=null;
      if(finger) blockDay.current=performance.now()+430;
      cancelAnimationFrame(moveFrame);
      cancelAnimationFrame(frame.current);
      for(const [name,fn] of events) surface.removeEventListener(name,fn);
    };
    disconnect.current=detach;
    return detach;
  }
  useImperativeHandle(monthGrid,()=>({listen}),[mode,day,canWeek,buzz]);
  useLayoutEffect(()=>{if(week && canWeek) return listen();},[mode,day,canWeek,buzz]);
  return {preview:canWeek?preview:null, destination, zoomRef, switchTo, reset, blockDay};
}
