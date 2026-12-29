import { useLayoutEffect, useRef } from "react";

const frequency = Math.sqrt(450 - 19 ** 2);

export function SalesModeThumb({ position, reducedMotion }) {
  const marker = useRef(null);
  const value = useRef({ x: position ? 100 : 0, velocity: 0 });

  useLayoutEffect(() => {
    const target = position ? 100 : 0;
    const { x, velocity } = value.current;
    const paint = (next, speed) => {
      value.current = { x: next, velocity: speed };
      marker.current.style.transform = `translateX(${next}%)`;
    };
    if (reducedMotion || (x === target && velocity === 0)) {
      paint(target, 0);
      return undefined;
    }
    const start = performance.now();
    const displacement = x - target;
    const amplitude = (velocity + 19 * displacement) / frequency;
    let frame;
    const update = now => {
      const seconds = Math.max(0, (now - start) / 1000);
      const decay = Math.exp(-19 * seconds);
      const sine = Math.sin(frequency * seconds);
      const cosine = Math.cos(frequency * seconds);
      const wave = displacement * cosine + amplitude * sine;
      const next = target + decay * wave;
      const speed = decay * (frequency * (amplitude * cosine - displacement * sine) - 19 * wave);
      if (Math.abs(next - target) < .01 && Math.abs(speed) < .1) { paint(target, 0); return; }
      paint(next, speed);
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [position, reducedMotion]);

  return <i className="sh-mode-thumb" ref={marker} aria-hidden="true" />;
}
