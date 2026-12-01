// The landing page's motion, in one place (Motion, motion.dev). Elements opt in with data attributes
// rendered by React; `useReveal()` on a section arms everything inside it once:
//   data-reveal            rises into place once, the first time it scrolls into view
//   data-reveal="fade"     decoration: fades in place, no travel
//   data-reveal="lead"     the one thing a section is about: travels further, settles slower
//   data-reveal-delay="s"  start offset in seconds
//   data-stagger           its children enter as one wave, with gaps that shrink down the group
//   data-split             a headline (rendered by <SplitText>) whose words rise out of their line
// Timing: strong ease-out, transform/opacity/blur only, one entrance per container, non-uniform
// stagger, nothing replays, and reduced motion gets fades only. Until an element is armed,
// landing.css hides it (only when scripting is on) with a failsafe that shows it after 2.5s.
import { animate, inView } from "motion";
import { type RefObject, useEffect, useRef, useState } from "react";

export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;

export const reduceMotion = (): boolean =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Reactive `prefers-reduced-motion` (false during SSR). */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

/** Once an entrance ends, drop its inline transform/filter: a leftover blur(0) or transform keeps a
 *  compositing layer alive and changes how descendants are positioned and measured. */
const settle = (el: HTMLElement) => () => {
  el.style.transform = "";
  el.style.filter = "";
};

/** Delays that shrink as the group goes on, so a wave reads as organic rather than metronomic. */
export const waveDelay = (i: number, step = 0.085): number => (step * (1 - 0.8 ** i)) / 0.2;

/** Run once, the first time the element is meaningfully in view. Returns a stop function. The
 *  threshold shrinks for elements taller than the screen, which could otherwise never be 20%
 *  visible at once. */
export function onceInView(el: Element, run: () => void, amount = 0.2): () => void {
  const h = el.getBoundingClientRect().height || 1;
  let done = false;
  const stop = inView(
    el,
    () => {
      if (done) return;
      done = true;
      run();
      stop();
    },
    { amount: Math.min(amount, (window.innerHeight * 0.4) / h), margin: "0px 0px -8% 0px" },
  );
  return () => {
    done = true;
    stop();
  };
}

const delayOf = (el: HTMLElement) => Number(el.dataset.revealDelay ?? 0) || 0;

function rise(el: HTMLElement) {
  const kind = el.dataset.reveal;
  const delay = delayOf(el);
  el.style.opacity = "0";
  el.dataset.shown = "";
  if (reduceMotion()) {
    animate(el, { opacity: [0, 1] }, { duration: 0.4, delay });
    return;
  }
  if (kind === "fade") {
    animate(el, { opacity: [0, 1] }, { duration: 0.9, delay, ease: EASE_OUT });
    return;
  }
  const lead = kind === "lead";
  animate(
    el,
    {
      opacity: [0, 1],
      y: [lead ? 40 : 22, 0],
      filter: [`blur(${lead ? 10 : 6}px)`, "blur(0px)"],
    },
    { duration: lead ? 1.1 : 0.8, delay, ease: EASE_OUT },
  ).then(settle(el));
}

function split(el: HTMLElement) {
  const words = [...el.querySelectorAll<HTMLElement>(".split-word")];
  const delay = delayOf(el);
  const reduced = reduceMotion();
  for (const w of words) {
    w.style.opacity = "0";
    if (!reduced) w.style.transform = "translateY(108%)";
  }
  el.dataset.shown = "";
  if (reduced) {
    animate(words, { opacity: 1 }, { duration: 0.4, delay });
    return;
  }
  words.forEach((w, i) => {
    animate(
      w,
      { y: ["108%", "0%"], opacity: [0, 1] },
      { duration: 1, delay: delay + waveDelay(i, 0.065), ease: EASE_OUT },
    ).then(settle(w));
  });
}

/** Roll an <Odometer>'s digit strips (`.odo-strip[data-to]`) from 0 to their value, once. */
export function rollOdometer(el: HTMLElement): void {
  const strips = [...el.querySelectorAll<HTMLElement>(".odo-strip")];
  el.dataset.shown = "";
  strips.forEach((strip, i) => {
    const to = Number(strip.dataset.to ?? 0);
    if (reduceMotion()) {
      strip.style.transform = `translateY(${to}%)`;
      return;
    }
    animate(
      strip,
      { y: ["0%", `${to}%`] },
      { duration: 1.5 + i * 0.12, delay: i * 0.04, ease: EASE_OUT },
    );
  });
}

function stagger(group: HTMLElement) {
  const items = [...group.children] as HTMLElement[];
  const reduced = reduceMotion();
  items.forEach((item, i) => {
    if (i < 12) item.style.opacity = "0";
    item.dataset.shown = "";
    // Only the first dozen move; the rest (long grids) are simply there, at no cost.
    if (i >= 12) return;
    if (reduced) {
      animate(item, { opacity: [0, 1] }, { duration: 0.35 });
      return;
    }
    animate(
      item,
      { opacity: [0, 1], y: [18, 0], filter: ["blur(4px)", "blur(0px)"] },
      { duration: 0.75, delay: waveDelay(Math.min(i, 8)), ease: EASE_OUT },
    ).then(settle(item));
  });
}

/** Arm every opted-in element under `root`. Returns a cleanup that stops pending observers and
 *  disarms what hasn't played, so a remount (or StrictMode's double effect) arms it again. Elements
 *  that have played keep `data-shown` and are never animated twice. */
export function initReveal(root: ParentNode): () => void {
  const stops: Array<() => void> = [];
  const armed: HTMLElement[] = [];
  const arm = (el: HTMLElement, run: () => void, amount: number) => {
    if (el.dataset.armed !== undefined || el.dataset.shown !== undefined) return;
    // Register the observer before marking armed so a setup failure never disables the CSS failsafe.
    const stop = onceInView(el, run, amount);
    el.dataset.armed = "";
    armed.push(el);
    stops.push(stop);
  };
  for (const el of root.querySelectorAll<HTMLElement>("[data-split]")) {
    arm(el, () => split(el), 0.3);
  }
  for (const el of root.querySelectorAll<HTMLElement>("[data-reveal]")) {
    arm(el, () => rise(el), el.dataset.reveal === "lead" ? 0.12 : 0.25);
  }
  for (const el of root.querySelectorAll<HTMLElement>("[data-stagger]")) {
    arm(el, () => stagger(el), 0.1);
  }
  return () => {
    for (const stop of stops) stop();
    for (const el of armed) if (el.dataset.shown === undefined) delete el.dataset.armed;
  };
}

/** Attach to a section: arms its entrances once it has mounted. */
export function useReveal<T extends HTMLElement = HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    return initReveal(ref.current);
  }, []);
  return ref;
}

/** Run `run` once, the first time `ref` is in view (re-armed only if `deps` change). */
export function useOnceInView(
  ref: RefObject<Element | null>,
  run: () => undefined | (() => void),
  amount = 0.2,
): void {
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cleanup: undefined | (() => void);
    const stop = onceInView(
      el,
      () => {
        cleanup = runRef.current();
      },
      amount,
    );
    return () => {
      stop();
      cleanup?.();
    };
  }, [ref, amount]);
}
