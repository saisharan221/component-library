// Budget for live iframes across the whole page. Tiles ask to go live; when the budget is full,
// the live tile furthest from the viewport centre is sent back to its thumbnail.
// Browser-only at call time (uses getBoundingClientRect / innerHeight), but safe to import anywhere.

export const MAX_LIVE = 4;

/** Anything with a bounding box: an HTMLElement in practice, a stub in tests. */
export interface Measurable {
  getBoundingClientRect(): { top: number; bottom: number; height: number };
}

type Release = () => void;

interface Slot {
  id: string;
  el: Measurable;
  release: Release;
  pinned: boolean;
}

const slots = new Map<string, Slot>();
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

function viewportHeight(): number {
  const height = (globalThis as { innerHeight?: unknown }).innerHeight;
  return typeof height === "number" ? height : 0;
}

/** Distance from the viewport centre; off-screen tiles always rank furthest. */
function distance(el: Measurable): number {
  const rect = el.getBoundingClientRect();
  const height = viewportHeight();
  const mid = height / 2;
  const elMid = rect.top + rect.height / 2;
  return Math.abs(elMid - mid) + (rect.bottom < 0 || rect.top > height ? 100_000 : 0);
}

/** Claim a live slot. Returns false if no slot can be freed (every live tile is pinned). */
export function acquire(id: string, el: Measurable, release: Release, pinned = false): boolean {
  const existing = slots.get(id);
  if (existing) {
    existing.pinned ||= pinned;
    return true;
  }
  while (slots.size >= MAX_LIVE) {
    let evict: Slot | undefined;
    let furthest = -1;
    for (const slot of slots.values()) {
      if (slot.pinned) continue;
      const d = distance(slot.el);
      if (d > furthest) {
        furthest = d;
        evict = slot;
      }
    }
    if (!evict) return false;
    slots.delete(evict.id);
    evict.release();
  }
  slots.set(id, { id, el, release, pinned });
  notify();
  return true;
}

export function releaseSlot(id: string): void {
  if (slots.delete(id)) notify();
}

export function unpinAll(): void {
  for (const slot of slots.values()) slot.pinned = false;
}

export function liveCount(): number {
  return slots.size;
}

export function isLive(id: string): boolean {
  return slots.has(id);
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Drop every slot without calling release. For tests and full-page teardown. */
export function resetLiveFrames(): void {
  slots.clear();
  notify();
}
