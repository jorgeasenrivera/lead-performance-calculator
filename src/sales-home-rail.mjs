import { useEffect } from "react";

export function railLightPosition(elapsedMs, headPx, { half = false, reducedMotion = false } = {}) {
  if (headPx <= 0) return 0;
  if (reducedMotion) return headPx;

  const distance = elapsedMs * (80 / 400);
  const offset = half ? headPx / 2 : 0;
  return (distance + offset) % headPx;
}

export function useSalesHomeRail(ref, reducedMotion, active, firstId) {
  useEffect(() => {
    const rail = ref.current;
    if (!rail || !active) return;
    const lights = rail.querySelectorAll(".sh-rail-light");
    let cap = 0;
    let frame;
    const start = performance.now();
    const paint = elapsed => {
      lights.forEach((light, index) => {
        const position = railLightPosition(elapsed, cap, { half: index > 0, reducedMotion });
        light.style.transform = `translateX(${position}px)`;
      });
    };
    const measure = () => {
      const edge = Number.parseFloat(getComputedStyle(rail).getPropertyValue("--edge"));
      cap = Math.max(0, rail.clientWidth - (Number.isFinite(edge) ? edge : 0));
      paint(performance.now() - start);
    };
    const tick = now => {
      paint(now - start);
      frame = requestAnimationFrame(tick);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(rail);
    measure();
    if (!reducedMotion) frame = requestAnimationFrame(tick);
    return () => {
      observer.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [ref, reducedMotion, active, firstId]);
}
