import { useEffect } from "react";

export function railLightPosition(elapsedMs, reducedMotion = false) {
  return reducedMotion ? 0 : (elapsedMs % 400) * (80 / 400);
}

export function useSalesHomeRail(ref, reducedMotion, active) {
  useEffect(() => {
    const light = ref.current?.querySelector(".sh-rail-light");
    if (!light || !active) return;
    const start = performance.now();
    let frame;
    const paint = (elapsed) => {
      light.style.transform = `translateX(${railLightPosition(elapsed, reducedMotion)}px)`;
    };
    const tick = (now) => {
      paint(now - start);
      frame = requestAnimationFrame(tick);
    };
    paint(0);
    if (!reducedMotion) frame = requestAnimationFrame(tick);
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [ref, reducedMotion, active]);
}
