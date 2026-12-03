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

const usable = (el: HTMLElement) => {
  if (el.matches(":disabled, [aria-disabled='true'], [inert] *")) return false;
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
  ]);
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
      bottom = rect.bottom;
    }
    const height = Math.ceil(bottom + window.scrollY);
    if (Math.abs(height - lastHeight) > 2) {
      lastHeight = height;
      window.parent.postMessage({ type: "cmp:height", height }, "*");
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
    window.parent.postMessage({ type: "cmp:ready" }, "*");
  });

  window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.source === window) return;
    const type = event.data?.type;
    if (type === "cmp:open") {
      const trigger = findTrigger();
      if (trigger && trigger.getAttribute("aria-expanded") !== "true") trigger.click();
    } else if (type === "cmp:close") {
      const target = document.activeElement ?? document.body;
      target.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }),
      );
    }
  });
}
