// One benchmark build, live: the agent's actual HTML in a sandboxed frame, rendered at the width it
// was judged at and scaled to fit. Scripts run (the builds draw their charts and lists with them) but
// the frame has no same-origin access, so it can't reach this page. Until the frame is near the
// viewport and the browser is idle, and without JS, the build's screenshot stands in.
import { cn } from "@cc/ui";
import { useEffect, useRef, useState } from "react";

/** The widths the builds were captured and judged at. */
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

export interface LiveBuildProps {
  src: string;
  /** Screenshots of the build at desktop (1440×900) and phone (390×844) width. */
  poster: { desktop: string; phone: string };
  title: string;
  /** Visible now (the other version of a toggle is kept mounted but hidden). */
  active: boolean;
  /**
   * A palette name for builds that take one (the palette demo): posted into the frame once it
   * has loaded and on every change. The build accepts only its own palette names, from its parent.
   */
  palette?: string;
  className?: string;
}

export function LiveBuild({ src, poster, title, active, palette, className }: LiveBuildProps) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [width, setWidth] = useState(0);
  const [mount, setMount] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Measure the box; below 640px show the build's phone layout instead of a tiny desktop.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Mount the frame once it's close and the main thread is free; the poster covers the wait.
  useEffect(() => {
    const el = box.current;
    if (!el || !active || mount) return;
    let idle = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        io.disconnect();
        const go = () => setMount(true);
        idle =
          typeof window.requestIdleCallback === "function"
            ? window.requestIdleCallback(go, { timeout: 1200 })
            : window.setTimeout(go, 200);
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
    };
  }, [active, mount]);

  // The frame is sandboxed without same-origin access, so the palette goes in as a message.
  useEffect(() => {
    if (loaded && palette)
      frame.current?.contentWindow?.postMessage({ kesaiPalette: palette }, "*");
  }, [loaded, palette]);

  const phone = width > 0 && width < 640;
  const design = phone ? PHONE : DESKTOP;
  const scale = width ? width / design.width : 1;

  return (
    <div
      ref={box}
      aria-hidden={active ? undefined : true}
      className={cn(
        "absolute inset-0 overflow-hidden transition-opacity duration-200 ease-out",
        active ? "opacity-100" : "pointer-events-none opacity-0",
        className,
      )}
    >
      <picture>
        <source media="(max-width: 639px)" srcSet={poster.phone} width={780} height={1688} />
        <img
          src={poster.desktop}
          alt={active ? `${title} (screenshot)` : ""}
          width={DESKTOP.width}
          height={DESKTOP.height}
          decoding="async"
          className={cn(
            "absolute inset-0 size-full object-cover object-left-top",
            loaded && "invisible",
          )}
        />
      </picture>
      {mount && width > 0 && (
        <iframe
          ref={frame}
          src={src}
          title={title}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          loading="lazy"
          tabIndex={active ? 0 : -1}
          onLoad={() => setLoaded(true)}
          className="absolute top-0 left-0 origin-top-left border-0 bg-white"
          style={{
            width: design.width,
            height: design.height,
            transform: `scale(${scale})`,
          }}
        />
      )}
    </div>
  );
}

/** The frame's box ratio for a given box width (desktop 1440×900, phone 390×844). */
export const liveRatio = { desktop: "1440 / 900", phone: "390 / 844" } as const;
