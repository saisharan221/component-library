// Tiny client stores backed by localStorage, shared across islands through window events.
// Every read and write is guarded: storage can be missing (private mode) and the UI must still work.
import { useSyncExternalStore } from "react";

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function safeWrite(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: state lives for this page only */
  }
}

function createListStore(key: string, event: string, max: number) {
  let cache: string[] | null = null;
  const empty: string[] = [];
  const get = () => (typeof window === "undefined" ? empty : (cache ??= safeRead<string[]>(key, [])));
  const set = (next: string[]) => {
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
  return { get, set, subscribe, use: () => useSyncExternalStore(subscribe, get, () => empty) };
}

/** Shortlisted preview ids ("lib/item"). */
export const shortlist = (() => {
  const store = createListStore("cc:shortlist", "cc:shortlist", 24);
  return {
    ...store,
    has: (id: string) => store.get().includes(id),
    toggle(id: string) {
      const list = store.get();
      const on = !list.includes(id);
      store.set(on ? [...list, id] : list.filter((x) => x !== id));
      return on;
    },
    remove: (id: string) => store.set(store.get().filter((x) => x !== id)),
    replace: (ids: string[]) => store.set([...new Set(ids)]),
  };
})();

/** Recent ⌘K searches (the result ids people opened). */
export const recents = (() => {
  const store = createListStore("cc:recent-search", "cc:recent-search", 6);
  return { ...store, push: (id: string) => store.set([id, ...store.get().filter((x) => x !== id)]) };
})();

export function toast(message: string, tone: "default" | "ok" = "default") {
  window.dispatchEvent(new CustomEvent("cc:toast", { detail: { message, tone } }));
}

export async function copyText(text: string, message = "Copied") {
  try {
    await navigator.clipboard.writeText(text);
    toast(message, "ok");
    return true;
  } catch {
    toast("Couldn't copy. Select the text instead.");
    return false;
  }
}
