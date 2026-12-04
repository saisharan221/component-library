// "On this page" tracking shared by the long reference pages (/about/methodology, /design/tells):
// the id of the section crossing a band near the top of the viewport.
import { useEffect, useState } from "react";

export function useActiveId(ids: readonly string[], rootMargin = "-20% 0px -70% 0px"): string {
  const [active, setActive] = useState<string>(ids[0] ?? "");
  const key = ids.join(",");
  useEffect(() => {
    if (typeof IntersectionObserver !== "function") return;
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        if (hit) setActive(hit.target.id);
      },
      { rootMargin },
    );
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [key, rootMargin]);
  return active;
}
