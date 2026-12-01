import { useEffect, useState } from "react";
import { Icon } from "./Icon";

interface Item { id: number; message: string; tone: "default" | "ok"; leaving?: boolean }

/** One quiet toast stack, bottom centre. Polite live region so screen readers hear it. */
export default function Toaster() {
  const [items, setItems] = useState<Item[]>([]);
  useEffect(() => {
    let n = 0;
    const onToast = (e: Event) => {
      const { message, tone } = (e as CustomEvent).detail;
      const id = ++n;
      setItems((list) => [...list.slice(-2), { id, message, tone }]);
      setTimeout(() => setItems((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t))), 2200);
      setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 2500);
    };
    window.addEventListener("cc:toast", onToast);
    return () => window.removeEventListener("cc:toast", onToast);
  }, []);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-6 z-[80] flex flex-col items-center gap-2">
      {items.map((t) => (
        <div
          key={t.id}
          className={`flex h-10 items-center gap-2 rounded-full bg-surface-2 px-4 text-[13px] font-medium text-fg shadow-[var(--shadow-pop)] transition-all duration-300 ${t.leaving ? "translate-y-2 opacity-0" : "animate-[toast-in_0.35s_var(--ease-bounce)]"}`}
        >
          {t.tone === "ok" && <Icon name="check" size={15} className="text-ok" />}
          {t.message}
        </div>
      ))}
    </div>
  );
}
