// The landing page's motion, in one place (Motion, motion.dev). Elements opt in with data attributes
// rendered by React; `useReveal()` on a section arms everything inside it once:
//   data-reveal            rises into place once, the first time it scrolls into view
//   data-reveal="fade"     decoration: fades in place, no travel
//   data-reveal="lead"     the one thing a section is about: travels a little further
//   data-reveal-delay="s"  start offset in seconds (compressed, so nothing waits long)
//   data-stagger           its children enter as one quick wave
//   data-split             a headline (rendered by <SplitText>) whose words rise out of their line
// Timing: short, crisp ease-out on compositor-only properties (opacity + translate3d; never filter,
// which repaints whole subtrees every frame and stutters scrolling). Entrances fire early (before
// the element reaches the viewport) and anything the reader scrolls past without it ever being in
// view is shown at once, so a fast scroll or an anchor jump never leaves an empty void behind.
// Nothing replays, and reduced motion gets short fades only. Until an element is armed, landing.css
// hides it (only when scripting is on) with a failsafe that shows it after 2.5s.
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

/** Once an entrance ends, drop its inline transform: a leftover transform keeps a compositing layer
 *  alive and changes how descendants are positioned and measured. */
const settle = (el: HTMLElement) => () => {
  el.style.transform = "";
};

/** A vertical offset as a GPU-only transform keyframe. */
const lift = (y: number | string): string =>
  `translate3d(0, ${typeof y === "number" ? `${y}px` : y}, 0)`;
const REST = "translate3d(0, 0, 0)";

/** Delays that shrink as the group goes on, so a wave reads as organic rather than metronomic. */
export const waveDelay = (i: number, step = 0.085): number => (step * (1 - 0.8 ** i)) / 0.2;

/** Entrances start this far below the viewport, so they are already moving when they arrive. */
const EARLY_MARGIN = "0px 0px 40px 0px";
/** Share of an entrance's box that must be (nearly) in view before it plays. */
const REVEAL_AMOUNT = 0.06;

/** Run once, the first time the element is meaningfully in view. Returns a stop function. A large
 *  threshold shrinks for elements taller than the screen, which could otherwise never be that
 *  visible at once (small thresholds skip the measurement entirely). */
export function onceInView(el: Element, run: () => void, amount = REVEAL_AMOUNT): () => void {
  let threshold = amount;
  if (amount > 0.1) {
    const h = el.getBoundingClientRect().height || 1;
    threshold = Math.min(amount, (window.innerHeight * 0.4) / h);
  }
  let done = false;
  const stop = inView(
    el,
    () => {
      if (done) return;
      done = true;
      run();
      stop();
    },
    { amount: threshold, margin: EARLY_MARGIN },
  );
  return () => {
    done = true;
    stop();
  };
}

/** Authored delays, compressed and capped: a reader scrolling past should never wait on them. */
const delayOf = (el: HTMLElement) => Math.min(Number(el.dataset.revealDelay ?? 0) || 0, 0.8) * 0.6;

function rise(el: HTMLElement) {
  const kind = el.dataset.reveal;
  const delay = delayOf(el);
  el.style.opacity = "0";
  el.dataset.shown = "";
  if (reduceMotion()) {
    animate(el, { opacity: [0, 1] }, { duration: 0.3, delay });
    return;
  }
  if (kind === "fade") {
    animate(el, { opacity: [0, 1] }, { duration: 0.45, delay, ease: EASE_OUT });
    return;
  }
  const lead = kind === "lead";
  animate(
    el,
    { opacity: [0, 1], transform: [lift(lead ? 16 : 10), REST] },
    { duration: lead ? 0.5 : 0.42, delay, ease: EASE_OUT },
  ).then(settle(el));
}

function split(el: HTMLElement) {
  const words = [...el.querySelectorAll<HTMLElement>(".split-word")];
  const delay = delayOf(el);
  const reduced = reduceMotion();
  for (const w of words) {
    w.style.opacity = "0";
    if (!reduced) w.style.transform = lift("40%");
  }
  el.dataset.shown = "";
  if (reduced) {
    animate(words, { opacity: 1 }, { duration: 0.3, delay });
    return;
  }
  words.forEach((w, i) => {
    animate(
      w,
      { opacity: [0, 1], transform: [lift("40%"), REST] },
      { duration: 0.48, delay: delay + waveDelay(i, 0.035), ease: EASE_OUT },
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
      { transform: [lift("0%"), lift(`${to}%`)] },
      { duration: 1.1 + i * 0.08, delay: i * 0.03, ease: EASE_OUT },
    );
  });
}

/** Only the first dozen children of a stagger group move; the rest (long grids) are simply there. */
const STAGGER_MAX = 12;

function stagger(group: HTMLElement) {
  const items = [...group.children] as HTMLElement[];
  const reduced = reduceMotion();
  // The group is marked too, so a remount never re-arms (and replays) a wave that already played.
  group.dataset.shown = "";
  items.forEach((item, i) => {
    if (i < STAGGER_MAX) item.style.opacity = "0";
    item.dataset.shown = "";
    if (i >= STAGGER_MAX) return;
    if (reduced) {
      animate(item, { opacity: [0, 1] }, { duration: 0.3 });
      return;
    }
    animate(
      item,
      { opacity: [0, 1], transform: [lift(10), REST] },
      { duration: 0.4, delay: waveDelay(Math.min(i, 8), 0.04), ease: EASE_OUT },
    ).then(settle(item));
  });
}

/** Show an entrance in its final state with no motion (it was scrolled past unseen). */
function showNow(el: HTMLElement, kind: "split" | "reveal" | "stagger") {
  if (kind === "split") {
    for (const w of el.querySelectorAll<HTMLElement>(".split-word")) {
      w.style.opacity = "";
      w.style.transform = "";
    }
  } else if (kind === "stagger") {
    for (const item of el.children as HTMLCollectionOf<HTMLElement>) {
      item.style.opacity = "";
      item.dataset.shown = "";
    }
  } else {
    el.style.opacity = "";
  }
  el.dataset.shown = "";
}

interface Pending {
  el: HTMLElement;
  kind: "split" | "reveal" | "stagger";
  stop: () => void;
}

/** Every armed entrance on the page that hasn't played yet, across all sections. */
const pending = new Set<Pending>();

/** Once scrolling settles, anything still waiting that is now above the viewport was scrolled past
 *  without ever being seen (a fast fling, an anchor jump, restored scroll): show it at once, so
 *  scrolling back up never finds a hole that only then starts to fade in. The scroll listener is
 *  passive, does nothing per event but reset a timer, and exists only while entrances are pending;
 *  layout is read once per pending element when the scroll ends, never inside a scroll loop. */
let sweepTimer = 0;
let watching = false;

function sweep() {
  for (const p of pending) {
    if (p.el.getBoundingClientRect().bottom > 0) continue;
    pending.delete(p);
    p.stop();
    showNow(p.el, p.kind);
  }
  unwatchIfIdle();
}

const onScroll = () => {
  clearTimeout(sweepTimer);
  sweepTimer = window.setTimeout(sweep, 120);
};

function watchScroll() {
  if (watching) return;
  watching = true;
  window.addEventListener("scroll", onScroll, { passive: true });
}

function unwatchIfIdle() {
  if (!watching || pending.size > 0) return;
  watching = false;
  clearTimeout(sweepTimer);
  window.removeEventListener("scroll", onScroll);
}

/** Arm every opted-in element under `root`. Returns a cleanup that stops pending observers and
 *  disarms what hasn't played, so a remount (or StrictMode's double effect) arms it again. Elements
 *  that have played keep `data-shown` and are never animated twice. */
export function initReveal(root: ParentNode): () => void {
  const mine: Pending[] = [];
  const arm = (el: HTMLElement, kind: Pending["kind"], run: () => void) => {
    if (el.dataset.armed !== undefined || el.dataset.shown !== undefined) return;
    const entry: Pending = { el, kind, stop: () => {} };
    // Register the observer before marking armed so a setup failure never disables the CSS failsafe.
    entry.stop = onceInView(el, () => {
      pending.delete(entry);
      unwatchIfIdle();
      run();
    });
    el.dataset.armed = "";
    pending.add(entry);
    mine.push(entry);
    watchScroll();
  };
  for (const el of root.querySelectorAll<HTMLElement>("[data-split]")) {
    arm(el, "split", () => split(el));
  }
  for (const el of root.querySelectorAll<HTMLElement>("[data-reveal]")) {
    arm(el, "reveal", () => rise(el));
  }
  for (const el of root.querySelectorAll<HTMLElement>("[data-stagger]")) {
    arm(el, "stagger", () => stagger(el));
  }
  return () => {
    for (const entry of mine) {
      entry.stop();
      pending.delete(entry);
      if (entry.el.dataset.shown === undefined) delete entry.el.dataset.armed;
    }
    unwatchIfIdle();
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
