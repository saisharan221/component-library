// The site's motion, in one place (Motion, motion.dev). Elements opt in with data attributes:
//   data-reveal            rises into place once, the first time it scrolls into view
//   data-reveal="fade"     decoration: fades in place, no travel
//   data-reveal="lead"     the one thing a section is about: travels further, settles slower
//   data-stagger           its children enter as one wave, with gaps that shrink down the group
//   data-split             a headline whose words rise out of their own line, one after another
//   data-odometer          a number whose digits roll into place
// Timing follows Emil Kowalski's rules: strong ease-out, transform/opacity/blur only, one entrance
// per container, non-uniform stagger, nothing replays, and reduced motion gets fades only.
// Until this runs, global.css hides opted-in elements under `html.js`; Base.astro drops that class
// if the module never arrives, so content can't stay hidden.
import { animate, inView } from "motion";

export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export const EASE_IN_OUT = [0.77, 0, 0.175, 1] as const;
export const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Once an entrance ends, drop its inline transform/filter: a leftover blur(0) or transform keeps a
 *  compositing layer alive and changes how descendants are positioned and measured. */
const settle = (el: HTMLElement) => () => {
  el.style.transform = "";
  el.style.filter = "";
};

/** Delays that shrink as the group goes on, so a wave reads as organic rather than metronomic. */
export const waveDelay = (i: number, step = 0.085) => (step * (1 - Math.pow(0.8, i))) / 0.2;

/** Run once, the first time the element is meaningfully in view. The threshold shrinks for elements
 *  taller than the screen, which could otherwise never be 20% visible at once. */
export const onceInView = (el: Element, run: () => void, amount = 0.2) => {
  const h = el.getBoundingClientRect().height || 1;
  const stop = inView(el, () => { run(); stop(); }, { amount: Math.min(amount, (innerHeight * 0.4) / h), margin: "0px 0px -8% 0px" });
};

function rise(el: HTMLElement, delay = 0) {
  const kind = el.dataset.reveal;
  el.dataset.shown = "";
  if (reduceMotion()) return void animate(el, { opacity: [0, 1] }, { duration: 0.4, delay });
  if (kind === "fade") return void animate(el, { opacity: [0, 1] }, { duration: 0.9, delay, ease: EASE_OUT });
  const lead = kind === "lead";
  animate(el, { opacity: [0, 1], y: [lead ? 40 : 22, 0], filter: [`blur(${lead ? 10 : 6}px)`, "blur(0px)"] }, { duration: lead ? 1.1 : 0.8, delay, ease: EASE_OUT }).then(settle(el));
}

function split(el: HTMLElement) {
  // Wrap each word in a clipping box so it can rise from below its own baseline. Text nodes only,
  // so inline structure (spans, line breaks) survives and the heading reads the same.
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);
  const words: HTMLElement[] = [];
  for (const node of nodes) {
    const frag = document.createDocumentFragment();
    for (const part of node.textContent!.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) { frag.append(part); continue; }
      const clip = document.createElement("span");
      clip.className = "split-clip";
      const word = document.createElement("span");
      word.className = "split-word";
      word.textContent = part;
      if (!reduceMotion()) word.style.transform = "translateY(108%)";
      word.style.opacity = "0";
      clip.append(word);
      frag.append(clip);
      words.push(word);
    }
    node.replaceWith(frag);
  }
  el.dataset.splitReady = "";
  const delay = Number(el.dataset.revealDelay ?? 0);
  onceInView(el, () => {
    if (reduceMotion()) return void animate(words, { opacity: 1 }, { duration: 0.4 });
    words.forEach((w, i) => animate(w, { y: "0%", opacity: 1 }, { duration: 1, delay: delay + waveDelay(i, 0.065), ease: EASE_OUT }).then(settle(w)));
  }, 0.3);
}

function odometer(el: HTMLElement) {
  // Each digit is a column that spins once through 0–9 and lands on its value; commas and suffixes
  // stay put. The real text stays in aria-label.
  const text = el.textContent ?? "";
  el.setAttribute("aria-label", text);
  el.textContent = "";
  const strips: { strip: HTMLElement; to: number }[] = [];
  for (const ch of text) {
    if (!/\d/.test(ch)) {
      const s = document.createElement("span");
      s.className = "odo-sep";
      s.textContent = ch;
      s.setAttribute("aria-hidden", "true");
      el.append(s);
      continue;
    }
    const col = document.createElement("span");
    col.className = "odo-col";
    col.setAttribute("aria-hidden", "true");
    const strip = document.createElement("span");
    strip.className = "odo-strip";
    for (let k = 0; k < 20; k++) {
      const d = document.createElement("span");
      d.textContent = String(k % 10);
      strip.append(d);
    }
    col.append(strip);
    el.append(col);
    strips.push({ strip, to: -(10 + Number(ch)) * 5 });
  }
  el.dataset.shown = "";
  if (reduceMotion()) return strips.forEach(({ strip, to }) => (strip.style.transform = `translateY(${to}%)`));
  onceInView(el, () => strips.forEach(({ strip, to }, i) => animate(strip, { y: ["0%", `${to}%`] }, { duration: 1.5 + i * 0.12, delay: i * 0.04, ease: EASE_OUT })), 0.4);
}

export function initReveal(root: ParentNode = document) {
  for (const el of root.querySelectorAll<HTMLElement>("[data-split]:not([data-split-ready])")) split(el);
  for (const el of root.querySelectorAll<HTMLElement>("[data-odometer]:not([data-shown])")) odometer(el);
  for (const el of root.querySelectorAll<HTMLElement>("[data-reveal]:not([data-shown])")) {
    onceInView(el, () => rise(el, Number(el.dataset.revealDelay ?? 0)), el.dataset.reveal === "lead" ? 0.12 : 0.25);
  }
  for (const group of root.querySelectorAll<HTMLElement>("[data-stagger]:not([data-armed])")) {
    group.dataset.armed = "";
    const items = [...group.children] as HTMLElement[];
    onceInView(group, () => {
      items.forEach((item, i) => {
        item.dataset.shown = "";
        // Only the first dozen move; the rest (long grids) are simply there, at no cost.
        if (i >= 12) return;
        if (reduceMotion()) return void animate(item, { opacity: [0, 1] }, { duration: 0.35 });
        animate(item, { opacity: [0, 1], y: [18, 0], filter: ["blur(4px)", "blur(0px)"] }, { duration: 0.75, delay: waveDelay(Math.min(i, 8)), ease: EASE_OUT }).then(settle(item));
      });
    }, 0.1);
  }
  (window as { __reveal?: boolean }).__reveal = true;
}
