// Small building blocks shared by the landing sections: split headlines, odometer numbers, links to
// component pages, and preview-origin URL checks.
import { cn } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef } from "react";
import { onceInView, rollOdometer } from "../../lib/reveal.ts";
import { site } from "../../lib/site.ts";

const PREVIEW_ORIGIN = (() => {
  try {
    return new URL(site.PREVIEW_ORIGIN).origin;
  } catch {
    return "";
  }
})();

/** The preview origin's normalised origin ("" when misconfigured). */
export const previewOrigin = (): string => PREVIEW_ORIGIN;

/** True only for http(s) URLs served from the preview origin. */
export function isPreviewUrl(url: string | null | undefined): url is string {
  if (!url || !PREVIEW_ORIGIN) return false;
  try {
    const u = new URL(url);
    return (u.protocol === "https:" || u.protocol === "http:") && u.origin === PREVIEW_ORIGIN;
  } catch {
    return false;
  }
}

/** Thumbnails/logos: preview-origin URLs, or same-site absolute paths. */
export function safeImage(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  if (isPreviewUrl(url)) return url;
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Split `lib/item/with/slashes` into the `/c/$lib/$` route params. */
export function componentParams(id: string): { lib: string; _splat: string } | null {
  const at = id.indexOf("/");
  if (at <= 0 || at === id.length - 1) return null;
  return { lib: id.slice(0, at), _splat: id.slice(at + 1) };
}

/** A router link to a component page by preview id; a plain span when the id can't be routed. */
export function ComponentLink({
  id,
  className,
  children,
  ...rest
}: {
  id: string;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
  tabIndex?: number;
  style?: React.CSSProperties;
}) {
  const params = componentParams(id);
  if (!params) {
    return (
      <span className={className} style={rest.style}>
        {children}
      </span>
    );
  }
  return (
    <Link to="/c/$lib/$" params={params} className={className} {...rest}>
      {children}
    </Link>
  );
}

/** A headline whose words rise out of their own line (armed by `useReveal`). Each entry of `lines`
 *  is a block line (with optional classes, e.g. `lg:whitespace-nowrap`). */
export function SplitText({
  as: Tag = "h2",
  lines,
  delay,
  id,
  className,
}: {
  as?: "h1" | "h2" | "h3" | "p";
  lines: Array<string | { text: string; className?: string }>;
  delay?: number;
  id?: string;
  className?: string;
}) {
  return (
    <Tag id={id} className={className} data-split="" data-reveal-delay={delay}>
      {lines.map((line, li) => {
        const text = typeof line === "string" ? line : line.text;
        const cls = typeof line === "string" ? undefined : line.className;
        const words = text.split(/\s+/).filter(Boolean);
        return (
          <span key={`${li}-${text}`} className={cn(lines.length > 1 && "block", cls)}>
            {words.map((w, wi) => (
              <span key={`${wi}-${w}`}>
                <span className="split-clip">
                  <span className="split-word">{w}</span>
                </span>
                {wi < words.length - 1 ? " " : null}
              </span>
            ))}
          </span>
        );
      })}
    </Tag>
  );
}

/** A number whose digits roll into place the first time it's seen. The real text is the label. */
export function Odometer({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // New digits after the roll get fresh strips (keys change), which sit on their value via CSS.
    if (el.dataset.shown !== undefined) return;
    el.dataset.armed = "";
    const stop = onceInView(el, () => rollOdometer(el), 0.4);
    return () => {
      stop();
      if (el.dataset.shown === undefined) delete el.dataset.armed;
    };
  }, []);
  const chars = [...text];
  return (
    <span ref={ref} className={cn("odo", className)}>
      <span className="sr-only">{text}</span>
      {chars.map((ch, i) => {
        const key = `${i}-${ch}`;
        if (!/\d/.test(ch)) {
          return (
            <span key={key} className="odo-sep" aria-hidden="true">
              {ch}
            </span>
          );
        }
        const to = -(10 + Number(ch)) * 5;
        return (
          <span key={key} className="odo-col" aria-hidden="true">
            <span
              className="odo-strip"
              data-to={to}
              style={{ "--to": `${to}%` } as React.CSSProperties}
            >
              {Array.from({ length: 20 }, (_, k) => (
                <span key={k}>{k % 10}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** Initials for a library without a mark. */
export function initials(name: string): string {
  return (
    name
      .replace(/[^A-Za-z0-9 ]/g, "")
      .split(/\s+/)
      .map((w) => w[0] ?? "")
      .join("")
      .slice(0, 2)
      .toUpperCase() || "·"
  );
}
