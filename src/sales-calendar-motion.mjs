// Authorized v108 demo.ts 46–65 and 186–208. All progress is relative to
// the current view (zero) and the destination (one), including a re-grab.
const clamp = value => Math.min(1, Math.max(0, value));
export const hourScale = {initial:34, min:26, max:86, step:14};

export function morphProgress(mode, scale, ratio, interruptedAt=0) {
  const week = mode==="week";
  const raw = scale * ratio;
  const resting = week ? (26-raw)/11 : (ratio-1.06)/.4;
  const movement = week ? (scale-raw)/11 : (ratio-1)/.4;
  const progress = clamp(interruptedAt>0 ? interruptedAt+movement : resting);
  return {progress, commit:progress >= (week ? .36 : .55)};
}

export function releaseMotion(from, to, velocity) {
  const delta = to-from;
  const toward = velocity*Math.sign(delta);
  const duration = Math.min(265, Math.max(122,145+110*Math.abs(delta)-Math.max(0,toward)*3100));
  const slope = delta===0 ? 0 : Math.min(2.6,Math.max(0,velocity*duration/delta));
  return {duration, at(elapsed) {
    const t = clamp(elapsed/duration);
    return from+delta*(t*t*(3-2*t)+slope*t*(1-t)*(1-t));
  }};
}

// Only the grid folds. The legend and controls remain below its measured
// height. Seek linear tracks with one common progress, never an extra ease.
export function measureTransfer(page, from, date) {
  const body = page.querySelector(".sc-body");
  const base = body.querySelector(".sc-base");
  const layer = body.querySelector(".sc-transfer");
  const segments = page.querySelector(".sc-segments");
  const row = body.querySelector('[data-week-anchor="'+date+'"]');
  const week = from==="week";
  const source = base.offsetHeight, dest = layer.offsetHeight;
  const top = row?.offsetTop ?? 0;
  const height = week && row ? row.offsetHeight : 66;
  const fraction = Math.min(1,Math.max(.04,height/Math.max(1,source)));
  const cut = Math.min(dest,Math.max(0,top));
  const origin = (top+height/2)+"px";
  const track = (node, first, last) => {
    const animation = node.animate([first,last], {duration:1, fill:"both"});
    animation.pause();
    return animation;
  };
  const thumb = value => ({transform:"translateX("+value+"%)"});
  const tracks = [
    track(segments.querySelector("i"),thumb(week?0:100),thumb(week?100:0)),
    track(body,{height:source+"px"},{height:dest+"px"}),
    track(base,
      {opacity:1,transform:"translateY(0px) scaleY(1)"},
      {opacity:.1,transform:week?"translateY("+top+"px) scaleY("+fraction+")":"translateY(0px) scaleY(1.16)"}),
    track(layer,
      {transform:"scaleY("+(week?1:.8)+")",clipPath:"inset("+cut+"px 0 "+Math.max(0,dest-cut-height)+"px 0 round 9px)"},
      {transform:"scaleY(1)",clipPath:"inset(0px 0 0px 0 round 9px)"}),
  ];
  base.style.transformOrigin = "center "+(week?"0px":origin);
  layer.style.transformOrigin = "center "+origin;
  return {
    paint(p) {
      for(const animation of tracks) animation.currentTime=p;
      const pill=week?p:1-p;
      segments.style.setProperty("--week-ink",pill<.48?"#fff5df":"#15372a");
      segments.style.setProperty("--month-ink",pill>.52?"#fff5df":"#15372a");
      layer.style.opacity=p===0?"0":String(Math.min(1,.18+p*.88));
    },
    clear() {
      for(const animation of tracks) animation.cancel();
      segments.style.removeProperty("--week-ink");
      segments.style.removeProperty("--month-ink");
      base.style.removeProperty("transform-origin");
      layer.style.removeProperty("transform-origin");
      layer.style.removeProperty("opacity");
    },
  };
}
