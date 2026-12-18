"use client";
import { LazyMotion, MotionConfig, domAnimation, m, useInView, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Lazy-loads only the DOM animation features; honours prefers-reduced-motion. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}

export function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  return (
    <m.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </m.div>
  );
}

export function CountUp({ to, suffix = "" }: { to: number; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  // Server and first client render both show the final value (no hydration mismatch, readable without JS).
  const [value, setValue] = useState(to);
  const started = useRef(false);

  // Before first paint, rewind to 0 so it can count up when scrolled into view (skipped for reduced motion).
  useIsoLayoutEffect(() => { if (!reduce) setValue(0); }, [reduce]);

  useEffect(() => {
    if (!inView || reduce || started.current) return;
    started.current = true;
    const start = performance.now();
    const duration = 1200;
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min((now - start) / duration, 1);
      setValue(Math.round(to * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [inView, reduce, to]);

  return <span ref={ref}>{value}{suffix}</span>;
}

export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <m.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: "easeOut" }}>
      {children}
    </m.div>
  );
}

export function HoverLift({ children, className }: { children: React.ReactNode; className?: string }) {
  return <m.div className={className} whileHover={{ y: -6 }} transition={{ type: "spring", stiffness: 300, damping: 22 }}>{children}</m.div>;
}
