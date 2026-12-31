import { useEffect, useLayoutEffect } from "react";

export function railLightPosition(elapsedMs, reducedMotion = false) {
  return reducedMotion ? 0 : (elapsedMs % 400) * (80 / 400);
}

export function useSalesHomeRail(ref, reducedMotion, active) {
  // Resolve the local slot before measuring either end of a carry. WebKit
  // applies Sales text zoom twice to cqw, sending the leading badge off-strip.
  useLayoutEffect(() => {
    const rail = ref.current;
    if (!rail) return;
    const measure = () => {
      if (!rail.parentElement?.dataset.carry && rail.clientWidth) {
        rail.style.setProperty("--slot", rail.clientWidth / 100 + "px");
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    return () => observer.disconnect();
  }, [ref, active]);
  useEffect(() => {
    const light = ref.current?.querySelector(".sh-rail-light");
    if (!light || !active) return;
    // Keep the same 400ms phase as the Floor stream when Home remounts.
    let frame;
    const paint = (elapsed) => {
      light.style.transform = `translateX(${railLightPosition(elapsed, reducedMotion)}px)`;
    };
    const tick = (now) => {
      paint(now);
      frame = requestAnimationFrame(tick);
    };
    paint(document.timeline.currentTime ?? 0);
    if (!reducedMotion) frame = requestAnimationFrame(tick);
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [ref, reducedMotion, active]);
}
