import { irisEase } from "./SalesNextUp.jsx";

const box = node => node.getBoundingClientRect();
const marks = rail => Array.from(rail.querySelectorAll("[data-id]"));
// The badge and its type have different Home/Floor size ratios. Capture the
// actual painted em, including text zoom and any interrupted tap transform.
const letters = node => node.querySelector("[data-rail-initials]");
function badgePose(node) {
  const {x,y,width,height} = box(node);
  const text = letters(node);
  const em = text && parseFloat(getComputedStyle(text).fontSize) *
    width / parseFloat(getComputedStyle(node).width) * (parseFloat(text.style.scale) || 1);
  return {x,y,width,height,em};
}
function scaleLetters(text, from, to, k, scale) {
  if (text && from.em && to.em && scale) {
    text.style.scale = String(mix(from.em,to.em,k) / (to.em * scale));
  }
}
const pose = rail => ({
  shell: box(rail),
  badges: new Map(marks(rail).map(node => [node.dataset.id, badgePose(node)])),
  stream: rail.querySelector(".floor-stream")?.getBoundingClientRect().width ?? box(rail).width,
});
const mix = (a, b, k) => a + (b - a) * k;
const sweep = [.22, .71, .22, 1];

// The scrollports keep their own vertical positions. Keep the true endpoints
// even above the screen, clipping the moving rail instead of dropping the
// carry. Resolve the safe inset in visual pixels before undoing text zoom.
function railClip(page, rails) {
  const ports = rails.map(node => node.closest(".sf-scroll"));
  if (!ports.some(port => port.scrollTop)) return;
  const [a,b] = ports.map(box);
  const dock = page.closest(".lpc")?.querySelector(".sales-room-dock");
  const top = Math.max(0,a.top,b.top);
  const bottom = Math.min(a.bottom,b.bottom,dock ? box(dock).top : innerHeight);
  return (y,h,zoom = 1) =>
    `inset(calc((max(${top}px, var(--satr,0px) + var(--satx,0px)) - ${y}px) / ${zoom}) -100vw ${(y+h-bottom)/zoom}px)`;
}

// v108 tap carry. Reuse the destination nodes, never a second queue or a
// screenshot. Measure in screen pixels; the two scrollports may be zoomed.
export function carryUpLine(page, state, at, report) {
  const pair = [page.querySelector(".sf-pane-home .mc-rail"), page.querySelector(".v108-floor-rail .mcf-track")];
  const from = pair[1-at], rail = pair[at];
  const previous = state.handoff;
  state.handoff = null;
  if (!from || !rail) return;
  const a = previous?.rail === from ? previous.pose : pose(from);
  if (!a.shell.width || !rail.offsetWidth) return;
  const clip = railClip(page, pair);

  state.driving = true;
  // This is a direct pane change, not the scroll ramp. Position it on its
  // native snap point before measuring (fractional pixels at text zoom).
  const snap = page.style.scrollSnapType;
  page.style.scrollSnapType = "x mandatory";
  page.scrollLeft = at * page.clientWidth;
  const b = pose(rail);
  const zoom = b.shell.width / parseFloat(getComputedStyle(rail).width);
  const holder = rail.parentElement;
  const stream = rail.querySelector(".floor-stream,.sh-rail-light");
  const positions = marks(rail).map(node => ({
    node, text:letters(node), start:a.badges.get(node.dataset.id), end:b.badges.get(node.dataset.id),
  }));
  let pill = previous?.pill ?? 1-at;
  const startPill = pill;
  const px = n => n/zoom + "px";
  let start;
  const border = parseFloat(getComputedStyle(rail).borderTopWidth) * zoom;
  // The Floor animation lives on ::after. Set it on the same document
  // timeline as the Home light, including on a mid-flight reversal.
  if (at) {
    const dots = stream?.getAnimations({subtree:true}).find(a => a.animationName === "floor-stream");
    if (dots) dots.currentTime = (document.timeline.currentTime ?? 0) % 400;
  }
  // Freeze the layout slot, not the painted surface. The rounded cap
  // changes radius naturally and the badges keep their circular faces.
  holder.dataset.carry = "true";
  const reset = [];
  function paintStyle(node, keys) {
    const old = keys.map(k => node.style[k]);
    reset.push(() => keys.forEach((k,i) => { node.style[k] = old[i]; }));
  }
  paintStyle(holder, ["height","zIndex"]);
  holder.style.height = px(b.shell.height);
  holder.style.zIndex = "3";
  paintStyle(rail, ["position","top","left","width","height","transform"]);
  if (clip) paintStyle(rail, ["clipPath"]);
  Object.assign(rail.style, {position:"absolute",top:"0",left:"0"});
  if (stream) paintStyle(stream, ["width","right"]);
  for (const {node,text} of positions) {
    paintStyle(node, ["top","left","transform","transformOrigin"]);
    if (text) paintStyle(text, ["scale"]);
  }
  function frame(now) {
    // The first paint is the origin, even after a long room render.
    start ??= now;
    const elapsed = now == null ? 0 : Math.max(0, now-start);
    const progress = ms => irisEase(Math.min(1,elapsed/ms),sweep);
    const surface = progress(300), badge = progress(285);
    const x = mix(a.shell.x,b.shell.x,surface), y = mix(a.shell.y,b.shell.y,surface);
    const h = mix(a.shell.height,b.shell.height,surface);
    if (clip) rail.style.clipPath = clip(y,h,zoom);
    Object.assign(rail.style, {
      width:px(mix(a.shell.width,b.shell.width,surface)),height:px(h),
      transform:`translate3d(${px(x-b.shell.x)},${px(y-b.shell.y)},0)`,
    });
    if (stream) {
      stream.style.right = "auto";
      stream.style.width = px(mix(a.stream,b.stream,surface) + (at ? 0 : 80*zoom));
    }
    for (const {node,text,start:origin,end} of positions) {
      const first = origin || end;
      const scale = mix(Math.sqrt(first.width*first.height/(end.width*end.height)),1,badge);
      scaleLetters(text,first,end,badge,scale);
      const dx = mix(first.x,end.x,badge)-x;
      const dy = mix(first.y,end.y,badge)-y-border;
      Object.assign(node.style, {left:"0",top:"0",transformOrigin:"top left",
        transform:`translate3d(${px(dx)},${px(dy)},0) scale(${scale})`});
    }
    pill = mix(startPill,at,progress(350));
    report?.(pill);
    if (elapsed < 350) state.ramp = requestAnimationFrame(frame);
    else stop();
  }
  function stop(reverse = false) {
    if (state.stopCarry !== stop) return;
    window.removeEventListener("resize", interrupt);
    page.removeEventListener("pointerdown", interrupt);
    if (reverse) {
      state.handoff = {rail, pose:pose(rail), pill};
      // Only the layout effect of this same commit may resume the flight.
      queueMicrotask(() => { state.handoff = null; });
    }
    cancelAnimationFrame(state.ramp);
    reset.forEach(restore => restore());
    rail.style.setProperty("--slot",rail.clientWidth / 100 + "px");
    void rail.offsetWidth;
    delete holder.dataset.carry;
    page.classList.remove("sf-ramp");
    page.style.scrollSnapType = snap;
    state.driving = false;
    state.stopCarry = null;
    if (!reverse) report?.(at);
    report?.(null);
  }
  const interrupt = () => stop();
  window.addEventListener("resize", interrupt);
  page.addEventListener("pointerdown", interrupt);
  state.stopCarry = stop;
  frame();
  return () => stop(true);
}

// Preview v108 demo.ts roomSwipeAxis / roomSwipeStep are in screen pixels.
export function roomAxis(dx, dy) {
  if (Math.max(Math.abs(dx),Math.abs(dy)) < 9) return null;
  if (Math.abs(dx) > Math.abs(dy)*1.33) return "x";
  return Math.abs(dy) > Math.abs(dx)*1.13 ? "y" : null;
}
export function takesRoom(dx, velocity, width) {
  return Math.abs(dx) >= Math.min(104,width*.25) ||
    (Math.abs(dx) >= 31 && Math.abs(velocity) > .44 && Math.sign(dx) === Math.sign(velocity));
}

// Compensate for each moving pane and paint one inert rail over their seam.
// Retain the live DOM in both panes, including each real button and its focus.
function raisedLine(page, origin) {
  const rails = [page.querySelector(".sf-pane-home .mc-rail"), page.querySelector(".v108-floor-rail .mcf-track")];
  if (rails.some(n => !n || !n.offsetWidth)) return;
  // An early swipe can interrupt the Home header's entrance. Its transient
  // translateX is not a rail inset. Settle just that header before measuring
  // the two endpoints so cancel and reverse also land on the same edge.
  const header = rails[0].closest(".sh-home-header");
  for (const effect of header?.getAnimations() ?? []) {
    if (effect.animationName === "mcSlide" && effect.playState !== "finished") effect.finish();
  }
  const endpoints = rails.map(node => {
    const pane = box(node.closest(".sf-pane"));
    const {shell, badges, stream} = pose(node);
    return {shell,badges,stream,offset:pane.x};
  });
  const [a,b] = endpoints;
  const clip = railClip(page, rails);
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden","true");
  layer.inert = true;
  layer.dataset.swipeRail = "";
  const dots = document.createElement("span");
  layer.append(dots);
  const faces = [];
  for (const node of marks(rails[1])) {
    const id = node.dataset.id, home = a.badges.get(id), floor = b.badges.get(id);
    if (!home?.width || !floor?.width) continue;
    const style = getComputedStyle(node);
    const face = node.cloneNode(true);
    face.removeAttribute("data-id");
    face.removeAttribute("class");
    face.removeAttribute("style");
    const unit = floor.width / parseFloat(style.width);
    Object.assign(face.style, {
      width:floor.width+"px",height:floor.height+"px",backgroundColor:style.backgroundColor,
      color:style.color,border:style.border,boxShadow:style.boxShadow,
      fontFamily:style.fontFamily,fontSize:parseFloat(style.fontSize)*unit+"px",fontWeight:style.fontWeight,
    });
    // The detached copy no longer inherits the Floor .sbp-mark sizing.
    const text = letters(face);
    if (text && floor.em) text.style.fontSize = floor.em+"px";
    const label = face.querySelector("small");
    if (label) {
      label.removeAttribute("data-queue-name");
      label.removeAttribute("data-floor-name");
      const original = node.querySelector("small"), name = box(original);
      if (!name.width) label.remove();
      else {
        label.style.width = name.width+"px";
        label.style.fontSize = name.height+"px";
      }
    }
    layer.append(face);
    faces.push({face,text,label,home,floor});
  }
  // A fixed, unzoomed paint layer uses visual CSS pixels. No interactive
  // controls, IDs, event handlers, hidden room contents or personal records.
  const lifted = {
    paint(k, now) {
      const x = mix(a.shell.x-a.offset,b.shell.x-b.offset,k);
      const y = mix(a.shell.y,b.shell.y,k);
      layer.style.transform = `translate3d(${x}px,${y}px,0)`;
      layer.style.width = mix(a.shell.width,b.shell.width,k)+"px";
      const h = mix(a.shell.height,b.shell.height,k);
      layer.style.height = h+"px";
      if (clip) layer.style.clipPath = clip(y,h);
      dots.style.width = Math.max(0,mix(a.stream,b.stream,k))+"px";
      dots.style.backgroundPositionX = (now%400)*.2+"px";
      for (const {face,text,label,home,floor} of faces) {
        const left = mix(home.x-a.offset,floor.x-b.offset,k)-x;
        const top = mix(home.y,floor.y,k)-y-1;
        const scale = mix(Math.sqrt(home.width*home.height/(floor.width*floor.height)),1,k);
        face.style.transform = `translate3d(${left}px,${top}px,0) scale(${scale})`;
        scaleLetters(text,home,floor,k,scale);
        if (label) label.style.opacity = String(k);
      }
    },
    remove() {
      layer.remove();
      for (const rail of rails) delete rail.dataset.liftedLine;
    }
  };
  // Hand off a fully painted origin even if the first frame is delayed.
  lifted.paint(origin, document.timeline.currentTime ?? performance.now());
  document.body.append(layer);
  for (const rail of rails) rail.dataset.liftedLine = "";
  return lifted;
}

// Only the authenticated adjacent Home/Floor pair owns this recognizer.
// A vertical pan, an inner scroller, or a throw toward Phone stays with its owner.
export function bindUpLineSwipe(page, state, at, report, select, reduced) {
  let contact, flight, raf, blockUntil = 0;
  const paint = (k,now) => {
    flight.value = k;
    page.scrollLeft = k*flight.local;
    flight.paint?.paint(k,now);
    report?.(k);
  };
  const finish = target => {
    if (!flight) return;
    cancelAnimationFrame(raf);
    flight.paint?.remove();
    flight = null;
    state.driving = false;
    page.classList.remove("sf-ramp");
    delete page.dataset.upGlide;
    page.scrollLeft = target*page.clientWidth;
    report?.(target);
    report?.(null);
  };
  const render = now => {
    if (!flight) return;
    if (flight.end == null) paint(flight.input,now);
    else {
      flight.start ??= now;
      const k = Math.min(1,Math.max(0,(now-flight.start)/flight.duration));
      if (k === 1) return finish(flight.end);
      paint(mix(flight.from,flight.end,irisEase(k,sweep)),now);
    }
    raf = requestAnimationFrame(render);
  };
  function settle(target) {
    // Publish a committed destination on release. Another swipe can begin
    // before the rail lands, including one continuing on to Phone.
    const changed = target !== at;
    if (changed) {
      at = target;
      select(at ? "floor" : "corner");
    }
    if (reduced) return finish(target);
    flight.from = flight.value;
    flight.start = null;
    flight.end = target;
    flight.duration = changed ? 350 : 280;
  }
  function cancel() {
    contact = null;
    finish(at);
  }
  state.syncSwipe = next => {
    if (at !== next) { cancel(); at = next; }
    return !!flight;
  };
  function down(e) {
    if (e.touches.length !== 1) return cancel();
    const t = e.touches[0], width = box(page).width;
    blockUntil = 0;
    if (t.clientX <= 24 || t.clientX >= width-24 ||
        e.target.closest("dialog,[role=dialog],input,textarea,select,[data-sales-pace-scrub],.sh-week-scroll,.floor-roster-pop")) return;
    for (let n=e.target; n && n!==page; n=n.parentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(n).overflowX) && n.scrollWidth>n.clientWidth+1) return;
    }
    contact = {x:t.clientX,y:t.clientY,last:t.clientX,tick:performance.now(),velocity:0,width};
  }
  function move(e) {
    const g = contact;
    if (!g || e.touches.length !== 1) return;
    const t = e.touches[0], dx = t.clientX-g.x, now = performance.now();
    if (!g.sign) {
      const axis = roomAxis(dx,t.clientY-g.y);
      if (!axis) return;
      if (axis === "y" || (dx>0 ? !at : at)) {
        contact = null;
        return;
      }
      g.sign = Math.sign(dx);
      if (!flight) {
        state.stopCarry?.();
        clearTimeout(state.settle);
        state.driving = true;
        flight = {value:at,input:at,local:page.clientWidth,paint:reduced ? null : raisedLine(page,at)};
        page.classList.add("sf-ramp");
        // Keep snap disabled across the React className update on release, until the final frame.
        page.dataset.upGlide = "";
        if (!reduced) raf = requestAnimationFrame(render);
      }
      flight.end = null;
      g.base = flight.value;
    }
    if (e.cancelable) e.preventDefault();
    e.stopPropagation();
    g.velocity = g.velocity*.36 + (t.clientX-g.last)/Math.max(8,now-g.tick)*.64;
    g.last = t.clientX;
    g.tick = now;
    if (dx*g.sign < -10) g.reversed = true;
    const delta = Math.sign(dx)*Math.min(Math.abs(dx)/g.width,.88);
    flight.input = g.reversed ? at : Math.min(1,Math.max(0,g.base-delta));
  }
  function lift(e) {
    const g = contact;
    contact = null;
    if (!flight || !g) return;
    if (!g.sign) return;
    blockUntil = performance.now()+320;
    if (e.cancelable) e.preventDefault();
    const dx = (e.changedTouches[0]?.clientX ?? g.last)-g.x;
    const velocity = performance.now()-g.tick<90 ? g.velocity : 0;
    const take = e.type !== "touchcancel" && !g.reversed && dx*g.sign>0 && takesRoom(dx,velocity,g.width);
    settle(take ? (dx<0 ? 1 : 0) : at);
  }
  function click(e) {
    if (e.detail && performance.now()<blockUntil) {e.preventDefault();e.stopImmediatePropagation();}
  }
  page.dataset.upSwipe = "";
  page.addEventListener("touchstart",down,{passive:true});
  page.addEventListener("touchmove",move,{passive:false});
  page.addEventListener("touchend",lift,{passive:false});
  page.addEventListener("touchcancel",lift);
  page.addEventListener("click",click,true);
  window.addEventListener("resize",cancel);
  document.addEventListener("visibilitychange",cancel);
  return () => {
    cancel();
    delete state.syncSwipe;
    delete page.dataset.upSwipe;
    page.removeEventListener("touchstart",down);
    page.removeEventListener("touchmove",move);
    page.removeEventListener("touchend",lift);
    page.removeEventListener("touchcancel",lift);
    page.removeEventListener("click",click,true);
    window.removeEventListener("resize",cancel);
    document.removeEventListener("visibilitychange",cancel);
  };
}
