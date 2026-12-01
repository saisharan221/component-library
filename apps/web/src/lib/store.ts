// Tiny client stores backed by localStorage, shared across components through window events.
// Every read and write is guarded: storage can be missing (private mode) and the UI must still work.
import { useSyncExternalStore } from "react";
import { MAX_SHORTLIST } from "./limits.ts";

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable: state lives for this page only.
  }
}

const EMPTY: string[] = [];

function createListStore(key: string, event: string, max: number) {
  let cache: string[] | null = null;
  const get = (): string[] => {
    if (typeof window === "undefined") return EMPTY;
    if (cache === null) {
      const stored = safeRead<unknown>(key, []);
      cache = Array.isArray(stored)
        ? stored.filter((x): x is string => typeof x === "string").slice(0, max)
        : [];
    }
    return cache;
  };
  const set = (next: string[]): void => {
    cache = next.slice(0, max);
    safeWrite(key, cache);
    window.dispatchEvent(new CustomEvent(event, { detail: cache }));
  };
  const subscribe = (cb: () => void) => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) {
        cache = null;
        cb();
      }
    };
    window.addEventListener(event, cb);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(event, cb);
      window.removeEventListener("storage", onStorage);
    };
  };
  const use = () => useSyncExternalStore(subscribe, get, () => EMPTY);
  return { get, set, subscribe, use };
}

/** Shortlisted preview ids (`lib/item`). */
export const shortlist = (() => {
  const store = createListStore("cc:shortlist", "cc:shortlist", MAX_SHORTLIST);
  return {
    ...store,
    has: (id: string) => store.get().includes(id),
    toggle(id: string): boolean {
      const list = store.get();
      const on = !list.includes(id);
      store.set(on ? [...list, id] : list.filter((x) => x !== id));
      return on;
    },
    remove: (id: string) => store.set(store.get().filter((x) => x !== id)),
    replace: (ids: string[]) => store.set([...new Set(ids)]),
  };
})();

/** Recent ⌘K search terms, newest first. */
export const recents = (() => {
  const store = createListStore("cc:recent-search", "cc:recent-search", 6);
  return {
    ...store,
    push(term: string) {
      const clean = term.trim();
      if (!clean) return;
      store.set([clean, ...store.get().filter((x) => x.toLowerCase() !== clean.toLowerCase())]);
    },
  };
})();

export type ToastTone = "default" | "ok";

export function toast(message: string, tone: ToastTone = "default"): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("cc:toast", { detail: { message, tone } }));
}

export async function copyText(text: string, message = "Copied"): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    toast(message, "ok");
    return true;
  } catch {
    toast("Couldn't copy. Select the text instead.");
    return false;
  }
}

/** `/shortlist?items=a/b,c/d` for a set of preview ids. */
export function shortlistSearch(ids: readonly string[]): { items?: string } {
  return ids.length ? { items: ids.join(",") } : {};
}
