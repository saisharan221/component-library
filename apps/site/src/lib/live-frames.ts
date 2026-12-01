// Budget for live iframes across the whole page. Tiles ask to go live; when the budget is full,
// the live tile furthest from the viewport centre is sent back to its thumbnail.
export const MAX_LIVE = 4;

type Release = () => void;
interface Slot {
  id: string;
  el: HTMLElement;
  release: Release;
  pinned: boolean;
}

const slots = new Map<string, Slot>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

function distance(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  const mid = window.innerHeight / 2;
  const elMid = r.top + r.height / 2;
  return Math.abs(elMid - mid) + (r.bottom < 0 || r.top > window.innerHeight ? 100_000 : 0);
}

/** Claim a live slot. Returns false if no slot can be freed (every live tile is pinned). */
export function acquire(id: string, el: HTMLElement, release: Release, pinned = false): boolean {
  const existing = slots.get(id);
  if (existing) {
    existing.pinned ||= pinned;
    return true;
  }
  while (slots.size >= MAX_LIVE) {
    const evict = [...slots.values()].filter((s) => !s.pinned).sort((a, b) => distance(b.el) - distance(a.el))[0];
    if (!evict) return false;
    slots.delete(evict.id);
    evict.release();
  }
  slots.set(id, { id, el, release, pinned });
  notify();
  return true;
}

export function releaseSlot(id: string) {
  if (slots.delete(id)) notify();
}

export function unpinAll() {
  for (const s of slots.values()) s.pinned = false;
}

export const liveCount = () => slots.size;
export function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
