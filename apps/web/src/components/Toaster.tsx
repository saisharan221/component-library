import { cn, Icon } from "@cc/ui";
import { useEffect, useState } from "react";
import type { ToastTone } from "../lib/store.ts";

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  leaving?: boolean;
}

/** One quiet toast stack, bottom centre. Polite live region so screen readers hear it. */
export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    let n = 0;
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (fn: () => void, ms: number) => {
      const t = setTimeout(() => {
        timers.delete(t);
        fn();
      }, ms);
      timers.add(t);
    };
    const onToast = (event: Event) => {
      const detail = (event as CustomEvent<{ message: string; tone: ToastTone }>).detail;
      if (!detail?.message) return;
      n += 1;
      const id = n;
      setItems((list) => [...list.slice(-2), { id, message: detail.message, tone: detail.tone }]);
      later(
        () => setItems((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t))),
        2200,
      );
      later(() => setItems((list) => list.filter((t) => t.id !== id)), 2500);
    };
    window.addEventListener("cc:toast", onToast);
    return () => {
      window.removeEventListener("cc:toast", onToast);
      for (const t of timers) clearTimeout(t);
    };
  }, []);
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-[80] flex flex-col items-center gap-2"
    >
      {items.map((t) => (
        <div
          key={t.id}
          className={cn(
            "flex h-10 items-center gap-2 rounded-full bg-surface-2 px-4 text-meta font-medium text-fg shadow-pop transition-all duration-300",
            t.leaving ? "translate-y-2 opacity-0" : "animate-[toast-in_0.35s_var(--ease-bounce)]",
          )}
        >
          {t.tone === "ok" && <Icon name="check" size={15} className="text-ok" />}
          {t.message}
        </div>
      ))}
    </div>
  );
}
