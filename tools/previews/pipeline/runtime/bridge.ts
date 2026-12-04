// Runs inside every preview. Talks to the compare page over postMessage only, because previews
// are sandboxed cross-origin iframes. Messages out: cmp:height, cmp:ready. In: cmp:open, cmp:close.
declare global {
  interface Window {
    __CMP_TRIGGER__?: string;
  }
}

// Open modal content. Libraries put the role on different layers (the panel, or a full-frame
// positioner around it); a box that fills the whole frame is a positioner, not content.
const MODAL_SELECTOR = '[role="dialog"], [role="alertdialog"], dialog[open]';

// Buttons inside a field that clear or remove its value: clicking one would erase the demo state.
const NOT_A_TRIGGER = /\b(clear|close|remove|reset)\b/i;

const usable = (el: HTMLElement) => {
  if (el.matches(":disabled, [aria-disabled='true'], [inert] *")) return false;
  if (NOT_A_TRIGGER.test(el.getAttribute("aria-label") ?? "")) return false;
  const rect = el.getBoundingClientRect();
  if (!rect.width || !rect.height) return false;
  const style = getComputedStyle(el);
  return style.visibility !== "hidden" && style.display !== "none";
};

function firstUsable(selectors: string[]): HTMLElement | null {
  for (const selector of selectors) {
    for (const el of document.querySelectorAll<HTMLElement>(selector)) if (usable(el)) return el;
  }
  return null;
}

/**
 * The control that opens the preview's overlay: an explicit selector, then a popup trigger
 * (Radix/Ark/React Aria set aria-haspopup or aria-expanded), then the first button in the demo
 * (MUI, Mantine, Ant Design and Headless UI open their modals from a plain button). A button
 * popup trigger wins over other popup triggers: Base UI comboboxes mark both the input and the
 * chevron button, and only the button opens on click.
 */
function findTrigger(): HTMLElement | null {
  const custom = window.__CMP_TRIGGER__;
  if (custom) {
    const el = document.querySelector<HTMLElement>(custom);
    if (el) return el;
  }
  return firstUsable([
    'main button[aria-haspopup]:not([aria-haspopup="false"])',
    'main [aria-haspopup]:not([aria-haspopup="false"])',
    '[aria-haspopup]:not([aria-haspopup="false"])',
    'main button[aria-expanded="false"]',
    'button[aria-expanded="false"]',
    "main button",
    'main [role="button"]',
    // Pickers and selects that open from the field itself (Ant Design).
    'main [role="combobox"]',
    'main input:not([type="hidden"])',
  ]);
}

/** Open the overlay: a click, then a pointer press if the click opened nothing (Radix triggers
 * and MUI Select open on pointerdown/mousedown, not click). */
function press(trigger: HTMLElement) {
  const nodes = () => document.body.getElementsByTagName("*").length;
  const before = nodes();
  trigger.click();
  setTimeout(() => {
    if (trigger.getAttribute("aria-expanded") === "true" || nodes() !== before) return;
    const init = {
      bubbles: true,
      cancelable: true,
      button: 0,
      pointerType: "mouse",
      isPrimary: true,
    };
    trigger.dispatchEvent(new PointerEvent("pointerdown", { ...init, buttons: 1 }));
    trigger.dispatchEvent(new MouseEvent("mousedown", { ...init, buttons: 1 }));
    trigger.dispatchEvent(new PointerEvent("pointerup", init));
    trigger.dispatchEvent(new MouseEvent("mouseup", init));
  }, 80);
}

/** Where an element stops being visible: scroll and overflow-hidden ancestors cut it off (a
 * calendar's collapsed year grid, a scrolled list), so content below their edge doesn't count. */
function clippedBottom(el: Element, bottom: number): number {
  for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
    const { overflowY, position } = getComputedStyle(a);
    if (position === "fixed") break; // fixed layers are positioned against the frame
    if (overflowY !== "visible") bottom = Math.min(bottom, a.getBoundingClientRect().bottom);
  }
  return bottom;
}

const ALLOWED_PARENT_ORIGINS = new Set([
  "https://kesai.dev",
  "https://www.kesai.dev",
  "http://localhost:3000",
]);

function parentOrigin(): string {
  try {
    if (document.referrer) {
      const origin = new URL(document.referrer).origin;
      if (ALLOWED_PARENT_ORIGINS.has(origin) || origin === window.location.origin) {
        return origin;
      }
    }
  } catch {
    // Ignore malformed referrer; fall back to canonical Kesai origin.
  }
  return "https://kesai.dev";
}

// Report the real content height (portals included) so the compare tile can fit it.
let lastHeight = 0;
let pending = false;
function reportHeight() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    const fullHeight = window.innerHeight * 0.9;
    const fullWidth = window.innerWidth * 0.9;
    let bottom = 0;
    for (const el of document.body.querySelectorAll("*")) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height || rect.bottom <= bottom) continue;
      if (rect.height >= fullHeight) {
        // Backdrops and positioners span the whole frame; they are not content. An open modal
        // or drawer panel can be as tall as the frame, though, and must still count.
        if (!el.matches(MODAL_SELECTOR) || rect.width >= fullWidth) continue;
      }
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.opacity === "0") continue;
      const visible = clippedBottom(el, rect.bottom);
      if (visible > bottom) bottom = visible;
    }
    const height = Math.ceil(bottom + window.scrollY);
    if (Math.abs(height - lastHeight) > 2) {
      lastHeight = height;
      window.parent.postMessage({ type: "cmp:height", height }, parentOrigin());
    }
  });
}

export function startBridge() {
  // Demos aren't wired to a server. A submit the demo didn't handle itself would reload the frame
  // (or leave it), wiping the state someone was testing. Window listeners run after React's root
  // listener, so the demo's own onSubmit (validation, success state) has already run.
  window.addEventListener("submit", (event) => {
    if (!event.defaultPrevented) event.preventDefault();
  });

  new MutationObserver(reportHeight).observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
  });
  new ResizeObserver(reportHeight).observe(document.documentElement);
  window.addEventListener("load", reportHeight);
  document.addEventListener("transitionend", reportHeight, true);
  document.addEventListener("animationend", reportHeight, true);
  document.fonts?.ready.then(() => {
    reportHeight();
    window.parent.postMessage({ type: "cmp:ready" }, parentOrigin());
  });

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.source === window) return;
    const type = event.data?.type;
    if (type === "cmp:open") {
      const trigger = findTrigger();
      if (trigger && trigger.getAttribute("aria-expanded") !== "true") press(trigger);
    } else if (type === "cmp:close") {
      const target = document.activeElement ?? document.body;
      target.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }),
      );
    }
  });
}
