// Built for choosing: a bento, all four ideas visible at once. The big tile is a blue-hour photo
// with a live preview on it that cycles light, dark and phone while in view (until someone picks a
// mode). Beside it: the credit header writes itself, sizes measure themselves, and a full-width
// shortlist strip where stars land and one button copies the share link. Everything works for real
// (clipboard, shortlist store), and each tile plays once, the first time it is seen.
import { bundleSource, type CreditInfo, creditHeader } from "@cc/core";
import { button, cn, Icon, toggle } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { animate } from "motion";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { EASE_OUT, onceInView, reduceMotion, useReveal, waveDelay } from "../../lib/reveal.ts";
import { site } from "../../lib/site.ts";
import { copyText, shortlist, toast } from "../../lib/store.ts";
import { ComponentLink, initials, isPreviewUrl, SplitText, safeImage } from "./primitives.tsx";
import type { FeatureTourCredit, FeatureTourData } from "./types.ts";

export interface FeaturesProps {
  data: FeatureTourData;
  /** The compare set the facts table measures. */
  factsType?: string;
  factsLabel?: string;
}

const STEP = 2.6; // seconds each view (light, dark, phone) stays on show while the viewer cycles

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
  const viewsRef = useRef<HTMLDivElement>(null);
  const creditRef = useRef<HTMLDivElement>(null);
  const factsRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<ViewMode>("light");
  const [copying, setCopying] = useState(false);
  // The viewer cycles light → dark → phone on its own while in view, until someone picks a mode.
  const touched = useRef(false);
  const picked = shortlist.use();

  useEffect(() => {
    const tile = viewsRef.current;
    if (!tile || reduceMotion()) return;
    let timer = 0;
    const order: ViewMode[] = ["light", "dark", "phone"];
    const io = new IntersectionObserver(
      ([e]) => {
        window.clearInterval(timer);
        if (!e?.isIntersecting || touched.current) return;
        timer = window.setInterval(() => {
          if (touched.current) return window.clearInterval(timer);
          setMode((m) => order[(order.indexOf(m) + 1) % order.length] ?? "light");
        }, STEP * 1000);
      },
      { threshold: 0.5 },
    );
    io.observe(tile);
    return () => {
      io.disconnect();
      window.clearInterval(timer);
    };
  }, []);

  // Each tile plays its idea once, the first time it is seen: code writes itself, bars measure,
  // stars land. Transform, opacity and clip only, on the house ease-out.
  useEffect(() => {
    if (reduceMotion()) return;
    const stops: (() => void)[] = [];
    const credit = creditRef.current;
    if (credit)
      stops.push(
        onceInView(credit, () =>
          credit.querySelectorAll<HTMLElement>(".code-line").forEach((l, i) => {
            animate(
              l,
              { clipPath: ["inset(0 100% 0 0)", "inset(0 0% 0 0)"] },
              { duration: 0.5, delay: 0.1 + i * 0.07, ease: EASE_OUT },
            );
          }),
        ),
      );
    const facts = factsRef.current;
    if (facts)
      stops.push(
        onceInView(facts, () =>
          facts.querySelectorAll<HTMLElement>(".fact-bar").forEach((bar, i) => {
            animate(
              bar,
              { scaleX: [0, 1] },
              { type: "spring", duration: 0.9, bounce: 0.15, delay: 0.1 + waveDelay(i, 0.07) },
            );
          }),
        ),
      );
    const list = listRef.current;
    if (list)
      stops.push(
        onceInView(list, () =>
          list
            .querySelectorAll<HTMLElement>('.tour-star[aria-pressed="true"]')
            .forEach((star, i) => {
              animate(
                star,
                { scale: [0.6, 1], rotate: [-25, 0] },
                { type: "spring", duration: 0.6, bounce: 0.45, delay: 0.2 + i * 0.15 },
              );
            }),
        ),
      );
    return () => {
      for (const stop of stops) stop();
    };
  }, []);

  const { viewer, credit, facts, shortlist: shortlistItems } = data;

  // ---------- Credit ----------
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

  // ---------- Facts ----------
  const maxKb = Math.max(1, ...facts.map((f) => f.kb ?? 0));
  const sized = facts.filter((f) => f.kb);
  const minKb = sized.length ? Math.min(...sized.map((f) => f.kb ?? Infinity)) : null;

  // ---------- Shortlist ----------
  const toggleStar = (id: string, name: string) => {
    const on = shortlist.toggle(id);
    if (on && !shortlist.has(id)) toast("Shortlist is full. Remove one to add another.");
    else
      toast(
        on ? `${name} added to your shortlist` : `${name} removed from your shortlist`,
        on ? "ok" : "default",
      );
  };

  return (
    <section
      ref={ref}
      className="landing-defer frame py-16 [--cis:60rem] md:py-28"
      aria-labelledby="features-title"
    >
      <SplitText
        id="features-title"
        className="section-title mb-12 max-w-[12ch]"
        lines={["Built for choosing."]}
      />

      <div className="grid gap-4 lg:grid-cols-6" data-stagger="">
        {/* Light, dark and phone: the one big tile, a live preview on a photograph. */}
        <article
          ref={viewsRef}
          className="bento-photo theme-dark relative isolate overflow-hidden rounded-stage lg:col-span-4 lg:row-span-2"
          aria-labelledby="feat-views"
        >
          <img
            src="/media/dunes.webp"
            alt=""
            loading="lazy"
            decoding="async"
            width={1600}
            height={900}
            className="absolute inset-0 -z-10 size-full object-cover"
          />
          <div className="bento-photo-shade absolute inset-0 -z-10" aria-hidden="true" />
          <div className="flex h-full flex-col p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h3 id="feat-views" className="text-xl font-medium tracking-[-0.02em] text-fg">
                  {TABS[0].title}
                </h3>
                <p className="mt-1.5 text-ui text-fg-muted">{TABS[0].copy}</p>
              </div>
              {viewer && isPreviewUrl(viewer.light) && (
                <fieldset className="tour-glass m-0 flex shrink-0 gap-1 border-0 p-1">
                  <legend className="sr-only">Preview as</legend>
                  {(["light", "dark", "phone"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={mode === m}
                      onClick={() => {
                        touched.current = true;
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
              )}
            </div>
            {viewer && isPreviewUrl(viewer.light) ? (
              <ComponentLink
                id={viewer.id}
                className="mt-8 block flex-1"
                aria-label={`Open ${viewer.title} from ${viewer.library}`}
              >
                <ViewerShots viewer={viewer} mode={mode} />
                <span className="mt-4 block text-center text-meta text-fg-muted">
                  {viewer.title} <span className="text-fg-subtle">from {viewer.library}</span>
                </span>
              </ComponentLink>
            ) : (
              <div className="mt-8">
                <EmptyGlass
                  text="Previews are checked in light, dark and phone views once they're published."
                  to="/compare"
                  cta="Browse comparisons"
                />
              </div>
            )}
          </div>
        </article>

        {/* Credited on every copy: the header writes itself. */}
        <article
          ref={creditRef}
          className="bento-tile flex flex-col rounded-stage bg-surface p-6 lg:col-span-2"
          aria-labelledby="feat-credit"
        >
          <h3 id="feat-credit" className="text-lg font-medium tracking-[-0.02em] text-fg">
            {TABS[1].title}
          </h3>
          <p className="mt-1.5 text-meta text-fg-muted">{TABS[1].copy}</p>
          {credit ? (
            <>
              <pre className="mt-5 flex-1 overflow-hidden rounded-tile bg-stage p-4 font-mono text-2xs leading-relaxed whitespace-pre-wrap">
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
                </code>
              </pre>
              <button
                type="button"
                className={button("primary", "sm", "mt-4 self-start")}
                onClick={copyWithCredit}
                disabled={copying}
                aria-busy={copying}
              >
                <Icon name="copy" size={14} />
                {copying ? "Copying…" : "Copy with credit"}
              </button>
            </>
          ) : (
            <p className="mt-5 text-meta text-fg-subtle">
              Every copy carries the library, author and licence in a header.
            </p>
          )}
        </article>

        {/* Measured, not marketed: sizes measure themselves. */}
        <article
          ref={factsRef}
          className="bento-tile flex flex-col rounded-stage bg-surface p-6 lg:col-span-2"
          aria-labelledby="feat-facts"
        >
          <h3 id="feat-facts" className="text-lg font-medium tracking-[-0.02em] text-fg">
            {TABS[2].title}
          </h3>
          <p className="mt-1.5 text-meta text-fg-muted">{TABS[2].copy}</p>
          {facts.length ? (
            <>
              <ul className="mt-5 flex flex-1 flex-col justify-center gap-3">
                {facts.slice(0, 4).map((f) => (
                  <li
                    key={f.library}
                    className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3"
                  >
                    <span className="truncate text-meta text-fg">{f.library}</span>
                    <span className="h-2 rounded-full bg-surface-3">
                      <span
                        className={cn(
                          "fact-bar block h-2 rounded-full",
                          f.kb != null && f.kb === minKb ? "bg-accent" : "bg-fg-subtle",
                        )}
                        style={
                          { "--w": `${Math.max(4, ((f.kb ?? 0) / maxKb) * 100)}%` } as CSSProperties
                        }
                      />
                    </span>
                    <span className="w-14 text-right font-mono text-2xs text-fg-muted tabular-nums">
                      {f.kb ? `${f.kb} KB` : "n/a"}
                    </span>
                  </li>
                ))}
              </ul>
              <Link
                to="/compare/$type"
                params={{ type: factsType }}
                className="group mt-4 inline-flex items-center gap-1 self-start text-meta text-fg-muted transition-colors hover:text-fg"
              >
                {factsLabel} sizes, side by side
                <Icon
                  name="arrowRight"
                  size={13}
                  className="transition-transform duration-200 group-hover:translate-x-0.5"
                />
              </Link>
            </>
          ) : (
            <p className="mt-5 text-meta text-fg-subtle">
              Files, packages, size and the primitive each one is built on, measured from source.
            </p>
          )}
        </article>

        {/* Shortlist and share: a full-width strip, stars land, one link. */}
        <article
          ref={listRef}
          className="flex flex-col gap-5 rounded-stage bg-surface p-6 lg:col-span-6 lg:flex-row lg:items-center lg:gap-8"
          aria-labelledby="feat-list"
        >
          <div className="lg:w-64 lg:shrink-0">
            <h3 id="feat-list" className="text-lg font-medium tracking-[-0.02em] text-fg">
              {TABS[3].title}
            </h3>
            <p className="mt-1.5 text-meta text-fg-muted">{TABS[3].copy}</p>
          </div>
          {shortlistItems.length ? (
            <>
              <ul className="flex min-w-0 flex-1 flex-wrap gap-2">
                {shortlistItems.map((l) => {
                  const on = picked.includes(l.id);
                  const logo = safeImage(l.logo);
                  return (
                    <li
                      key={l.id}
                      className="flex h-12 items-center gap-2.5 rounded-full bg-stage pr-1 pl-1.5"
                    >
                      {logo ? (
                        <img
                          src={logo}
                          alt=""
                          width={32}
                          height={32}
                          loading="lazy"
                          decoding="async"
                          className="size-8 rounded-full bg-surface-3 object-cover"
                        />
                      ) : (
                        <span className="flex size-8 items-center justify-center rounded-full bg-surface-3 text-2xs font-semibold text-fg-muted">
                          {initials(l.name)}
                        </span>
                      )}
                      <ComponentLink
                        id={l.id}
                        className="max-w-44 truncate text-meta font-medium hover:underline"
                      >
                        {l.name}
                      </ComponentLink>
                      <button
                        type="button"
                        className="tour-star flex size-10 items-center justify-center rounded-full text-fg-subtle transition-colors hover:text-fg"
                        aria-pressed={on}
                        aria-label={
                          on
                            ? `Remove ${l.name} ${l.title} from shortlist`
                            : `Shortlist ${l.name} ${l.title}`
                        }
                        onClick={() => toggleStar(l.id, `${l.name} ${l.title}`)}
                      >
                        <Icon name="star" size={16} filled />
                      </button>
                    </li>
                  );
                })}
              </ul>
              <button
                type="button"
                className={button("primary", "md", "shrink-0 self-start lg:self-auto")}
                disabled={picked.length === 0}
                onClick={() =>
                  copyText(
                    new URL(itemsHref(picked), window.location.origin).toString(),
                    "Shortlist link copied",
                  )
                }
              >
                <Icon name="link" size={15} />
                {picked.length ? `Copy link to ${picked.length}` : "Star one to share"}
              </button>
            </>
          ) : (
            <Link to="/shortlist" className={button("primary", "md", "self-start")}>
              Open your shortlist
              <Icon name="arrowRight" size={15} />
            </Link>
          )}
        </article>
      </div>
    </section>
  );
}

function ViewerShots({
  viewer,
  mode,
}: {
  viewer: NonNullable<FeatureTourData["viewer"]>;
  mode: ViewMode;
}) {
  const dark = isPreviewUrl(viewer.dark) ? viewer.dark : viewer.light;
  const phone = isPreviewUrl(viewer.phone) ? viewer.phone : null;
  return (
    <span className="viewer-stage" data-mode={phone || mode !== "phone" ? mode : "light"}>
      <span className="viewer-desk">
        <img
          src={viewer.light}
          alt=""
          loading="lazy"
          decoding="async"
          className="viewer-img"
          data-shot="light"
          style={{ background: viewer.toneLight }}
        />
        <img
          src={dark}
          alt=""
          loading="lazy"
          decoding="async"
          className="viewer-img"
          data-shot="dark"
          style={{ background: viewer.toneDark }}
        />
      </span>
      {phone ? (
        <span className="viewer-phone" style={{ background: viewer.toneLight }}>
          <img src={phone} alt="" loading="lazy" decoding="async" className="w-full" />
        </span>
      ) : null}
    </span>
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
