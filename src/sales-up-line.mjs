import { irisEase } from "./SalesNextUp.jsx";

const box = node => node.getBoundingClientRect();
const marks = rail => Array.from(rail.querySelectorAll("[data-id]"));
const pose = rail => ({
  shell: box(rail),
  badges: new Map(marks(rail).map(node => [node.dataset.id, box(node)])),
  stream: rail.querySelector(".floor-stream")?.getBoundingClientRect().width ?? box(rail).width,
});
const mix = (a, b, k) => a + (b - a) * k;
const sweep = [.22, .71, .22, 1];

// v108 tap carry. Reuse the destination nodes, never a second queue or a
// screenshot. Measure in screen pixels; the two scrollports may be zoomed.
export function carryUpLine(page, state, at, report) {
  const pair = [page.querySelector(".sf-pane-home .mc-rail"), page.querySelector(".v108-floor-rail .mcf-track")];
  const from = pair[1-at], rail = pair[at];
  const previous = state.handoff;
  state.handoff = null;
  if (!from || !rail) return;
  const a = previous?.rail === from ? previous.pose : pose(from);
  const viewport = box(from.closest(".sf-scroll"));
  if (!a.shell.width || a.shell.top < viewport.top-1 || a.shell.bottom > viewport.bottom+1) return;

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
    node, start:a.badges.get(node.dataset.id), end:b.badges.get(node.dataset.id),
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
  Object.assign(rail.style, {position:"absolute",top:"0",left:"0"});
  if (stream) paintStyle(stream, ["width","right"]);
  for (const {node} of positions) paintStyle(node, ["top","left","transform","transformOrigin"]);
  function frame(now) {
    // The first paint is the origin, even after a long room render.
    start ??= now;
    const elapsed = now == null ? 0 : Math.max(0, now-start);
    const progress = ms => irisEase(Math.min(1,elapsed/ms),sweep);
    const surface = progress(300), badge = progress(285);
    const x = mix(a.shell.x,b.shell.x,surface), y = mix(a.shell.y,b.shell.y,surface);
    const h = mix(a.shell.height,b.shell.height,surface);
    Object.assign(rail.style, {
      width:px(mix(a.shell.width,b.shell.width,surface)),height:px(h),
      transform:`translate3d(${px(x-b.shell.x)},${px(y-b.shell.y)},0)`,
    });
    if (stream) {
      stream.style.right = "auto";
      stream.style.width = px(mix(a.stream,b.stream,surface) + (at ? 0 : 80*zoom));
    }
    for (const {node,start:origin,end} of positions) {
      const first = origin || end;
      const scale = mix(Math.sqrt(first.width*first.height/(end.width*end.height)),1,badge);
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
