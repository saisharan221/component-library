import { useEffect, useState } from "react";
import { shortlist } from "@/lib/store";
import { Icon } from "./Icon";
import { button } from "@/lib/styles";

export const shortlistHref = (ids: string[]) => `/shortlist${ids.length ? `?items=${ids.map(encodeURIComponent).join(",")}` : ""}`;

/** Header entry point: star + count. Pulses once when something is added. */
export default function ShortlistButton() {
  const ids = shortlist.use();
  const [bump, setBump] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!mounted) return;
    setBump(true);
    const t = setTimeout(() => setBump(false), 400);
    return () => clearTimeout(t);
  }, [ids.length]);
  const n = mounted ? ids.length : 0;
  return (
    <a href={shortlistHref(ids)} className={button("ghost", "md", "gap-1.5 px-2.5")} aria-label={`Shortlist, ${n} items`}>
      <Icon name="star" size={16} filled={n > 0} className={`${n ? "text-star" : ""} transition-transform duration-300 ${bump ? "scale-125" : ""}`} />
      <span className="font-mono text-xs tabular-nums">{n}</span>
    </a>
  );
}
