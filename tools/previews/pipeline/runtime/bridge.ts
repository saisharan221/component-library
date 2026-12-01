// Runs inside every preview. Talks to the compare page over postMessage only, because previews
// are sandboxed cross-origin iframes. Messages out: cmp:height, cmp:ready. In: cmp:open, cmp:close.
declare global {
  interface Window {
    __CMP_TRIGGER__?: string;
  }
}

function findTrigger(): HTMLElement | null {
  const custom = window.__CMP_TRIGGER__;
  if (custom) {
    const el = document.querySelector<HTMLElement>(custom);
    if (el) return el;
  }
  return (
    document.querySelector<HTMLElement>("[aria-haspopup]:not([disabled])") ??
    document.querySelector<HTMLElement>('button[aria-expanded="false"]') ??
    document.querySelector<HTMLElement>("main button")
  );
}

// Report the real content height (portals included) so the compare tile can fit it.
let lastHeight = 0;
let pending = false;
function reportHeight() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    let bottom = 0;
    for (const el of document.body.querySelectorAll("*")) {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height || rect.bottom <= bottom) continue;
      // Backdrops and positioners span the whole frame; they are not content.
      if (rect.height >= window.innerHeight * 0.9) continue;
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
