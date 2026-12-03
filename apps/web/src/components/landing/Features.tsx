// Built for choosing: four things the site does, listed on the left, and one stage on the right (a
// blue-hour photograph) where the selected feature works for real. The first is the live component
// itself, switching light, dark and phone; then the credit header that travels with copied code,
// measured sizes, and the shortlist with a share link. The tour moves on by itself (a soft fill
// sweeps the active feature) until the reader picks one.
import { bundleSource, type CreditInfo, creditHeader } from "@cc/core";
import { button, cn, Icon, toggle } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { animate } from "motion";
import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { PREVIEW_SANDBOX } from "../../lib/preview-sandbox.ts";
import { EASE_OUT, onceInView, reduceMotion, useReveal, waveDelay } from "../../lib/reveal.ts";
import { site } from "../../lib/site.ts";
import { copyText, shortlist, shortlistSearch, toast } from "../../lib/store.ts";
import { ComponentLink, initials, isPreviewUrl, SplitText, safeImage } from "./primitives.tsx";
import type { FeatureTourCredit, FeatureTourData } from "./types.ts";

export interface FeaturesProps {
  data: FeatureTourData;
  /** The compare set the facts table measures. */
  factsType?: string;
  factsLabel?: string;
}

const STEP = 6.5; // seconds each feature stays on show while the tour runs on its own

const TABS = [
  { id: "views", title: "Light, dark and phone", copy: "Every preview, checked all three ways." },
  {
    id: "credit",
    title: "Credited on every copy",
    copy: "Library, author and licence travel with the code.",
  },
  {
    id: "facts",
    title: "Measured, not marketed",
    copy: "What it's built on, what it adds, and its size.",
  },
  { id: "shortlist", title: "Shortlist and share", copy: "Star a few. Send one link." },
] as const;
type TabId = (typeof TABS)[number]["id"];
type ViewMode = "light" | "dark" | "phone";

const creditInfo = (c: FeatureTourCredit): CreditInfo => ({
  library: c.library,
  author: c.author,
  licence: c.licence,
  source: c.sourceUrl,
  item: c.title,
});
const langOf = (c: FeatureTourCredit) => (c.adapter === "html" ? "html" : "js");

function itemsHref(ids: readonly string[]): string {
  return ids.length ? `/shortlist?items=${ids.map(encodeURIComponent).join(",")}` : "/shortlist";
}

export function Features({
  data,
  factsType = "date-picker",
  factsLabel = "Date picker",
}: FeaturesProps) {
  const ref = useReveal<HTMLElement>();
  const stageRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef(new Map<TabId, HTMLButtonElement>());
  const panelRefs = useRef(new Map<TabId, HTMLDivElement>());
  const [current, setCurrent] = useState<TabId>("views");
  const [leaving, setLeaving] = useState<TabId | null>(null);
  const [mode, setMode] = useState<ViewMode>("light");
  const [copying, setCopying] = useState(false);
  const currentRef = useRef<TabId>("views");
  const autoRef = useRef(true);
  // Mirrors the auto-advance timer so the active tab can show how long it stays on.
  const [running, setRunning] = useState(false);
  const visibleRef = useRef(false);
  const timer = useRef(0);
  const timeouts = useRef<number[]>([]);
  const picked = shortlist.use();

  const goRef = useRef<(id: TabId, focus?: boolean) => void>(() => {});

  // What each panel does when it comes on: the feature, playing once.
  const play = useCallback((id: TabId) => {
    const p = panelRefs.current.get(id);
    if (!p) return;
    const later = (fn: () => void, ms: number) => {
      timeouts.current.push(window.setTimeout(fn, ms));
    };
    if (id === "views") {
      setMode("light");
      if (!autoRef.current) return;
      later(() => currentRef.current === "views" && autoRef.current && setMode("dark"), 2000);
      later(() => currentRef.current === "views" && autoRef.current && setMode("phone"), 4200);
      return;
    }
    if (reduceMotion()) return;
    if (id === "credit") {
      p.querySelectorAll<HTMLElement>(".code-line").forEach((l, i) => {
        animate(
          l,
          { clipPath: ["inset(0 100% 0 0)", "inset(0 0% 0 0)"] },
          { duration: 0.5, delay: 0.15 + i * 0.08, ease: EASE_OUT },
        );
      });
    } else if (id === "facts") {
      p.querySelectorAll<HTMLElement>(".fact-bar").forEach((b, i) => {
        animate(
          b,
          { scaleX: [0, 1] },
          { type: "spring", duration: 0.9, bounce: 0.15, delay: 0.15 + waveDelay(i, 0.07) },
        );
      });
    } else if (id === "shortlist") {
      p.querySelectorAll<HTMLElement>('.tour-star[aria-pressed="true"]').forEach((s, i) => {
        animate(
          s,
          { scale: [0.6, 1], rotate: [-25, 0] },
          { type: "spring", duration: 0.6, bounce: 0.45, delay: 0.25 + i * 0.18 },
        );
      });
    }
  }, []);

  // While the tour is in view and untouched, it moves on every STEP seconds. Picking a feature
  // stops it for good, so it never takes the panel away from someone reading it.
  const runAuto = useCallback(() => {
    clearTimeout(timer.current);
    const on = autoRef.current && visibleRef.current;
    setRunning(on);
    if (!on) return;
    timer.current = window.setTimeout(() => {
      const i = TABS.findIndex((t) => t.id === currentRef.current);
      const next = TABS[(i + 1) % TABS.length];
      if (next) goRef.current(next.id);
    }, STEP * 1000);
  }, []);

  const go = (id: TabId, focus = false) => {
    const prev = currentRef.current;
    if (focus) tabRefs.current.get(id)?.focus();
    if (id !== prev) {
      currentRef.current = id;
      setCurrent(id);
      const prevEl = panelRefs.current.get(prev);
      const nextEl = panelRefs.current.get(id);
      if (!reduceMotion() && prevEl && nextEl) {
        setLeaving(prev);
        // Opacity and transform only: the panels sit on glass (backdrop-filter), so animating a
        // filter here would re-blur the stage every frame.
        animate(
          prevEl,
          { opacity: 0, transform: "translate3d(0, -8px, 0)" },
          { duration: 0.2, ease: EASE_OUT },
        ).then(() => {
          prevEl.style.transform = "";
          setLeaving((l) => (l === prev ? null : l));
        });
        animate(
          nextEl,
          { opacity: [0, 1], transform: ["translate3d(0, 12px, 0)", "translate3d(0, 0, 0)"] },
          { duration: 0.42, delay: 0.08, ease: EASE_OUT },
        ).then(() => {
          nextEl.style.transform = "";
        });
      } else if (nextEl) {
        nextEl.style.opacity = "1";
      }
    }
    play(id);
    runAuto();
  };
  goRef.current = go;

  // Any choice by the reader ends the tour: from then on it's theirs.
  const stopAuto = () => {
    if (!autoRef.current) return;
    autoRef.current = false;
    runAuto();
  };

  useEffect(() => {
    if (reduceMotion()) autoRef.current = false;
    const stage = stageRef.current;
    const section = ref.current;
    if (!stage || !section) return;
    // The tour only runs while it can be seen; it starts by playing the first feature.
    const io = new IntersectionObserver(
      ([e]) => {
        const was = visibleRef.current;
        visibleRef.current = Boolean(e?.isIntersecting);
        if (visibleRef.current && !was) runAuto();
        if (!visibleRef.current) {
          clearTimeout(timer.current);
        }
      },
      { threshold: 0.4 },
    );
    io.observe(stage);
    const stop = onceInView(section, () => play(currentRef.current), 0.4);
    return () => {
      io.disconnect();
      stop();
      clearTimeout(timer.current);
      for (const t of timeouts.current) clearTimeout(t);
      timeouts.current = [];
    };
  }, [play, runAuto, ref]);

  const { viewer, credit, facts, shortlist: shortlistItems } = data;

  // ---------- Credit panel ----------
  const header = credit ? creditHeader(creditInfo(credit), site.SITE_NAME, langOf(credit)) : "";
  const copyWithCredit = async () => {
    if (!credit || copying) return;
    setCopying(true);
    try {
      let text = "";
      if (isPreviewUrl(credit.sourceFile)) {
        try {
          const res = await fetch(credit.sourceFile);
          if (res.ok) {
            const json = (await res.json()) as {
              files?: Array<{ path?: unknown; content?: unknown }>;
            };
            const files = (json.files ?? [])
              .filter(
                (f): f is { path: string; content: string } =>
                  typeof f.path === "string" && typeof f.content === "string",
              )
              .slice(0, 40);
            if (files.length)
              text = bundleSource(creditInfo(credit), files, site.SITE_NAME, langOf(credit));
          }
        } catch {
          // Fall through to the header + install command.
        }
      }
      if (text) {
        await copyText(text, "Source copied with credit");
      } else {
        await copyText(`${header}\n${credit.install}\n`, "Credit header and install copied");
      }
    } finally {
      setCopying(false);
    }
  };

  // ---------- Facts panel ----------
  const maxKb = Math.max(1, ...facts.map((f) => f.kb ?? 0));
  const sized = facts.filter((f) => f.kb);
  const minKb = sized.length ? Math.min(...sized.map((f) => f.kb ?? Infinity)) : null;

  // ---------- Shortlist panel ----------
  const tourIds = shortlistItems.map((s) => s.id);
  const starredHere = picked.filter((id) => tourIds.includes(id));
  const toggleStar = (id: string, name: string) => {
    const on = shortlist.toggle(id);
    if (on && !shortlist.has(id)) toast("Shortlist is full. Remove one to add another.");
    else
      toast(
        on ? `${name} added to your shortlist` : `${name} removed from your shortlist`,
        on ? "ok" : "default",
      );
  };

  const panelProps = (id: TabId) => ({
    ref: (el: HTMLDivElement | null) => {
      if (el) panelRefs.current.set(id, el);
      else panelRefs.current.delete(id);
    },
    id: `tour-panel-${id}`,
    role: "tabpanel" as const,
    "aria-labelledby": `tour-tab-${id}`,
    className: "tour-panel",
    hidden: id !== current && id !== leaving,
    onPointerDown: stopAuto,
  });

  return (
    <section
      ref={ref}
      className="landing-defer frame py-16 [--cis:60rem] md:py-28"
      aria-labelledby="features-title"
    >
      <SplitText
        id="features-title"
        className="section-title mb-14 max-w-[12ch]"
        lines={["Built for choosing."]}
      />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] lg:gap-12">
        <div
          className="flex flex-col gap-1.5"
          role="tablist"
          data-running={running ? "true" : undefined}
          style={{ "--tour-step": `${STEP}s` } as CSSProperties}
          aria-label="Features"
          aria-orientation="vertical"
          data-stagger=""
        >
          {TABS.map((t, i) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              ref={(el) => {
                if (el) tabRefs.current.set(t.id, el);
              }}
              id={`tour-tab-${t.id}`}
              aria-controls={`tour-panel-${t.id}`}
              aria-selected={t.id === current}
              tabIndex={t.id === current ? 0 : -1}
              className="tour-tab"
              onClick={() => {
                stopAuto();
                go(t.id);
              }}
              onKeyDown={(e) => {
                const to = (
                  { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: TABS.length - 1 } as Record<
                    string,
                    number
                  >
                )[e.key];
                if (to === undefined) return;
                e.preventDefault();
                stopAuto();
                const next = TABS[(to + TABS.length) % TABS.length];
                if (next) go(next.id, true);
              }}
            >
              <span className="min-w-0 text-left">
                <span className="block text-lg font-medium tracking-[-0.02em] text-fg">
                  {t.title}
                </span>
                <span className="tour-copy text-ui leading-snug">
                  <span className="min-h-0">{t.copy}</span>
                </span>
              </span>
            </button>
          ))}
        </div>

        <div ref={stageRef} className="tour-stage theme-dark" data-reveal="lead">
          <img
            src="/media/dunes.webp"
            alt=""
            loading="lazy"
            decoding="async"
            width={2400}
            height={1350}
            className="tour-photo"
          />
          <div className="tour-shade" aria-hidden="true" />

          {/* Light, dark and phone */}
          <div {...panelProps("views")}>
            {viewer && isPreviewUrl(viewer.light) ? (
              <>
                <div className="tour-glass flex items-center justify-between gap-3 px-4 py-3">
                  <ComponentLink
                    id={viewer.id}
                    className="min-w-0 truncate text-meta text-fg-muted transition-colors hover:text-fg"
                  >
                    {viewer.title} <span className="text-fg-subtle">from {viewer.library}</span>
                  </ComponentLink>
                  <fieldset className="m-0 flex shrink-0 gap-1.5 border-0 p-0">
                    <legend className="sr-only">Preview as</legend>
                    {(["light", "dark", "phone"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={mode === m}
                        onClick={() => {
                          stopAuto();
                          setMode(m);
                        }}
                        className={toggle(mode === m, "sm", "capitalize")}
                      >
                        <Icon
                          name={m === "light" ? "sun" : m === "dark" ? "moon" : "phone"}
                          size={13}
                        />
                        <span className="max-sm:sr-only">{m}</span>
                      </button>
                    ))}
                  </fieldset>
                </div>
                <div className="mt-3">
                  <LiveViewer viewer={viewer} mode={mode} />
                </div>
              </>
            ) : (
              <EmptyGlass
                text="Previews are checked in light, dark and phone views once they're published."
                to="/compare"
                cta="Browse comparisons"
              />
            )}
          </div>

          {/* Credited on every copy */}
          <div {...panelProps("credit")}>
            {credit ? (
              <>
                <div className="tour-glass p-5 sm:p-6">
                  <pre className="overflow-hidden font-mono text-meta leading-relaxed whitespace-pre-wrap text-fg-muted">
                    <code>
                      {header
                        .trimEnd()
                        .split("\n")
                        .map((line, i) => (
                          <span
                            key={i}
                            className={cn(
                              "code-line block",
                              /Licence:/.test(line) ? "text-fg" : "text-fg-subtle",
                            )}
                          >
                            {line || " "}
                          </span>
                        ))}
                      <span className="code-line mt-3 block">
                        <span className="text-accent-ink">$</span>{" "}
                        <span className="text-fg">{credit.install}</span>
                      </span>
                    </code>
                  </pre>
                </div>
                <div className="tour-glass mt-3 flex flex-wrap items-center gap-2 p-2 pl-4">
                  <code
                    className="min-w-0 flex-1 truncate font-mono text-xs text-fg-muted"
                    title={credit.install}
                  >
                    {credit.install}
                  </code>
                  <button
                    type="button"
                    className={button("secondary", "sm")}
                    onClick={() => copyText(credit.install, "Install command copied")}
                  >
                    <Icon name="terminal" size={14} />
                    Copy install
                  </button>
                  <button
                    type="button"
                    className={button("primary", "sm")}
                    onClick={copyWithCredit}
                    disabled={copying}
                    aria-busy={copying}
                  >
                    <Icon name="copy" size={14} />
                    {copying ? "Copying…" : "Copy with credit"}
                  </button>
                </div>
                <ComponentLink
                  id={credit.id}
                  className={button(
                    "secondary",
                    "md",
                    "mt-3 bg-black/35 text-white backdrop-blur-xl hover:bg-black/50",
                  )}
                >
                  View {credit.title} from {credit.library}
                  <Icon name="arrowRight" size={15} />
                </ComponentLink>
              </>
            ) : (
              <EmptyGlass
                text="Every copy carries the library, author and licence in a header."
                to="/libraries"
                cta="Browse libraries"
              />
            )}
          </div>

          {/* Measured, not marketed */}
          <div {...panelProps("facts")}>
            {facts.length ? (
              <>
                <div className="tour-glass overflow-x-auto p-5 sm:p-6">
                  <table className="w-full min-w-[30rem] text-left text-sm">
                    <thead>
                      <tr className="meta-label">
                        <th className="pb-3 font-normal">{factsLabel}</th>
                        <th className="pb-3 font-normal">Built on</th>
                        <th className="pb-3 text-right font-normal">Files</th>
                        <th className="w-[36%] pb-3 pl-6 font-normal">Size, gzipped</th>
                      </tr>
                    </thead>
                    <tbody>
                      {facts.map((f) => (
                        <tr key={f.library}>
                          <td className="py-2 font-medium text-fg">{f.library}</td>
                          <td className="py-2 text-fg-muted">{f.built}</td>
                          <td className="py-2 text-right text-fg-muted tabular-nums">{f.files}</td>
                          <td className="py-2 pl-6">
                            <div className="flex items-center gap-3">
                              <div className="h-2 flex-1 rounded-full bg-white/8">
                                <div
                                  className={cn(
                                    "fact-bar h-2 rounded-full",
                                    f.kb != null && f.kb === minKb ? "bg-accent" : "bg-fg-subtle",
                                  )}
                                  style={
                                    {
                                      "--w": `${Math.max(4, ((f.kb ?? 0) / maxKb) * 100)}%`,
                                    } as React.CSSProperties
                                  }
                                />
                              </div>
                              <span className="w-14 text-right font-mono text-xs text-fg-muted tabular-nums">
                                {f.kb ? `${f.kb} KB` : "n/a"}
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Link
                  to="/compare/$type"
                  params={{ type: factsType }}
                  className={button(
                    "secondary",
                    "md",
                    "mt-3 bg-black/35 text-white backdrop-blur-xl hover:bg-black/50",
                  )}
                >
                  See all {factsLabel.toLowerCase()}s
                  <Icon name="arrowRight" size={15} />
                </Link>
              </>
            ) : (
              <EmptyGlass
                text="Files, packages, size and the primitive each one is built on, measured from source."
                to="/compare"
                cta="Browse comparisons"
              />
            )}
          </div>

          {/* Shortlist and share */}
          <div {...panelProps("shortlist")}>
            {shortlistItems.length ? (
              <>
                <ul className="tour-glass space-y-1.5 p-2">
                  {shortlistItems.map((l) => {
                    const on = picked.includes(l.id);
                    const logo = safeImage(l.logo);
                    return (
                      <li
                        key={l.id}
                        className="flex h-14 items-center gap-3 rounded-tile pr-2 pl-2 transition-colors hover:bg-white/5"
                      >
                        {logo ? (
                          <img
                            src={logo}
                            alt=""
                            width={36}
                            height={36}
                            loading="lazy"
                            decoding="async"
                            className="size-9 rounded-full bg-surface-3 object-cover"
                          />
                        ) : (
                          <span className="flex size-9 items-center justify-center rounded-full bg-surface-3 text-xs font-semibold text-fg-muted">
                            {initials(l.name)}
                          </span>
                        )}
                        <ComponentLink
                          id={l.id}
                          className="min-w-0 flex-1 truncate text-sm font-medium hover:underline"
                        >
                          {l.name} <span className="text-fg-subtle">{l.title}</span>
                        </ComponentLink>
                        <button
                          type="button"
                          className="tour-star flex size-9 items-center justify-center rounded-full text-fg-subtle transition-colors hover:text-fg"
                          aria-pressed={on}
                          aria-label={
                            on
                              ? `Remove ${l.name} ${l.title} from shortlist`
                              : `Shortlist ${l.name} ${l.title}`
                          }
                          onClick={() => toggleStar(l.id, `${l.name} ${l.title}`)}
                        >
                          <Icon name="star" size={17} filled />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <div className="tour-glass mt-3 flex flex-wrap items-center gap-2 p-2 pl-4">
                  <Icon name="link" size={14} className="text-fg-subtle" />
                  <Link
                    to="/shortlist"
                    search={shortlistSearch(picked)}
                    className="min-w-0 flex-1 truncate font-mono text-xs text-fg-muted hover:text-fg"
                  >
                    /shortlist?items=<span className="text-fg">{picked.length}</span>
                    {starredHere.length !== picked.length && picked.length > 0 ? (
                      <span className="text-fg-subtle"> ({starredHere.length} from here)</span>
                    ) : null}
                  </Link>
                  <button
                    type="button"
                    className={button("primary", "sm")}
                    disabled={picked.length === 0}
                    onClick={() =>
                      copyText(
                        new URL(itemsHref(picked), window.location.origin).toString(),
                        "Shortlist link copied",
                      )
                    }
                  >
                    <Icon name="copy" size={14} />
                    Copy shortlist link
                  </button>
                </div>
              </>
            ) : (
              <EmptyGlass
                text="Star components on any compare page, then send one link with all of them."
                to="/shortlist"
                cta="Open your shortlist"
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/** The preview URL with its mode set (the preview origin's own query contract). */
function previewSrc(path: string, params: Record<string, string>): string {
  try {
    const url = new URL(path);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    return url.toString();
  } catch {
    return "";
  }
}

/**
 * The real component, live. Three frames load once, when the stage is near the viewport: light and
 * dark at desktop width (1024px), and light at phone width (390px), so switching never reloads a
 * page. Light and dark crossfade in place; phone is its own device frame that rises in while the
 * desktop one eases back. Only opacity and transform animate, on the house ease-out, so the switch
 * stays smooth. Each frame shows its screenshot until it has loaded.
 */
function LiveViewer({
  viewer,
  mode,
}: {
  viewer: NonNullable<FeatureTourData["viewer"]>;
  mode: ViewMode;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e?.isIntersecting) return;
        setNear(true);
        io.disconnect();
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  const live = near && isPreviewUrl(viewer.path);
  const phoneW = Math.min(box.w, 224);
  const deskScale = box.w ? box.w / 1024 : 0;
  const phoneScale = phoneW ? phoneW / 390 : 0;
  // Each frame fits its component's own height (plus breathing room), never taller than the box.
  const fit = (own: number, scale: number) =>
    scale && own ? Math.min(box.h, Math.round((own + 40) * scale)) : box.h;
  const deskH = fit(viewer.height.desktop, deskScale);
  const phoneH = fit(viewer.height.phone, phoneScale);
  const shown = (key: string) => (ready[key] ? "opacity-0" : "");

  const frame = (key: "light" | "dark" | "phone", logical: number, scale: number, h: number) =>
    live && scale > 0 ? (
      <iframe
        src={previewSrc(viewer.path, { mode: key === "dark" ? "dark" : "light" })}
        title={`${viewer.title} from ${viewer.library}, ${key === "phone" ? "phone" : key} preview`}
        sandbox={PREVIEW_SANDBOX}
        loading="lazy"
        tabIndex={-1}
        onLoad={() => window.setTimeout(() => setReady((r) => ({ ...r, [key]: true })), 120)}
        className={cn("live-iframe", ready[key] ? "opacity-100" : "opacity-0")}
        style={{ width: logical, height: h / scale, transform: `scale(${scale})` }}
      />
    ) : null;

  return (
    <div ref={boxRef} className="live-viewer" data-mode={mode}>
      <div className="live-desk" style={{ height: deskH || undefined }}>
        <div className="live-layer" data-shot="light" style={{ background: viewer.toneLight }}>
          <img
            src={viewer.light}
            alt=""
            loading="lazy"
            decoding="async"
            className={cn("live-thumb", shown("light"))}
          />
          {frame("light", 1024, deskScale, deskH)}
        </div>
        <div className="live-layer" data-shot="dark" style={{ background: viewer.toneDark }}>
          <img
            src={isPreviewUrl(viewer.dark) ? viewer.dark : viewer.light}
            alt=""
            loading="lazy"
            decoding="async"
            className={cn("live-thumb", shown("dark"))}
          />
          {frame("dark", 1024, deskScale, deskH)}
        </div>
      </div>
      <div
        className="live-phone"
        style={{
          width: phoneW || undefined,
          height: phoneH || undefined,
          background: viewer.toneLight,
        }}
      >
        {isPreviewUrl(viewer.phone) && (
          <img
            src={viewer.phone}
            alt=""
            loading="lazy"
            decoding="async"
            className={cn("live-thumb", shown("phone"))}
          />
        )}
        {frame("phone", 390, phoneScale, phoneH)}
      </div>
    </div>
  );
}

function EmptyGlass({
  text,
  to,
  cta,
}: {
  text: string;
  to: "/compare" | "/libraries" | "/shortlist";
  cta: string;
}) {
  return (
    <div className="tour-glass flex flex-col items-start gap-4 p-6">
      <p className="text-ui text-fg-muted">{text}</p>
      <Link to={to} className={button("primary", "sm")}>
        {cta}
        <Icon name="arrowRight" size={14} />
      </Link>
    </div>
  );
}
