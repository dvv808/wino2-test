import { useEffect, useState } from "react";

/** Dashboard entry animation: numbers that count up from 0 (off under prefers-reduced-motion). */
export const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Eases a number from 0 to `target` once, after `delay` ms (dashboard entry animation). */
export function useTween(target: number, delay = 350, duration = 1100) {
  const [value, setValue] = useState(() => (reducedMotion() ? target : 0));
  useEffect(() => {
    if (reducedMotion()) {
      setValue(target);
      return;
    }
    let frame = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      setValue(target * (1 - Math.pow(1 - t, 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, delay, duration]);
  return value;
}

/** A German-formatted figure ("4.648", "1.546,73") counting up from 0, in the same format. */
export function CountUp({ value, delay }: { value: string | number; delay?: number }) {
  // Numbers keep their own decimals; strings are German ("4.648", "1.546,73").
  const text = typeof value === "number" ? String(value).replace(".", ",") : value;
  const decimals = text.includes(",") ? text.split(",")[1].length : 0;
  const target = typeof value === "number" ? value : Number(text.replace(/\./g, "").replace(",", ".")) || 0;
  const now = useTween(target, delay);
  return <>{now.toLocaleString("de-DE", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</>;
}
