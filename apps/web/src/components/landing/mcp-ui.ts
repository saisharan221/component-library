// Small shared behaviour for the MCP surfaces (hero quick-connect, #mcp setup and showcase).
import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import { copyText } from "../../lib/store.ts";

/** Copy with a short-lived checkmark. `copied` holds the key of the last thing copied. */
export function useCopied(ms = 1600) {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = useCallback(
    async (key: string, text: string, message: string) => {
      const ok = await copyText(text, message);
      if (!ok) return;
      setCopied(key);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(null), ms);
    },
    [ms],
  );
  return { copied, copy, reset: () => setCopied(null) };
}

/** Roving selection for a tablist: arrows move and select, Home/End jump to the ends. */
export function tabKeys<T extends string>(
  e: KeyboardEvent<HTMLElement>,
  ids: readonly T[],
  current: T,
  select: (id: T) => void,
): void {
  const i = ids.indexOf(current);
  const next =
    e.key === "ArrowRight" || e.key === "ArrowDown"
      ? ids[(i + 1) % ids.length]
      : e.key === "ArrowLeft" || e.key === "ArrowUp"
        ? ids[(i - 1 + ids.length) % ids.length]
        : e.key === "Home"
          ? ids[0]
          : e.key === "End"
            ? ids[ids.length - 1]
            : undefined;
  if (next === undefined) return;
  e.preventDefault();
  select(next);
  const list = e.currentTarget;
  requestAnimationFrame(() => {
    list.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus();
  });
}
