// The selected part, answered at once: the real part and its closest live component side by side
// at the same size, with the install command one click away and "Build it like this" as the one
// primary action. The product's own implementation and the visible style sit under the real part;
// the runner-up components sit under the match.
import { acquire, type CompareEntry, releaseSlot, THUMB_CAPTURE_WIDTH } from "@cc/core";
import { BUILT_WITH_LABELS, type BuiltWithClaim, buildPartPrompt } from "@cc/core/sites";
import { button, cn, Icon, iconButton } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { PREVIEW_SANDBOX } from "../../lib/preview-sandbox.ts";
import { canonicalUrl } from "../../lib/seo.ts";
import { site as siteConfig } from "../../lib/site.ts";
import type { MatchEntry, PartView } from "../../lib/sites.server.ts";
import { sitePath } from "../../lib/sites.ts";
import { copyText } from "../../lib/store.ts";
import { LibMark, previewSrc } from "../CompareGrid.tsx";
import { CropStage } from "./Crop.tsx";

const EVIDENCE_TIP: Record<BuiltWithClaim["tag"], string> = {
  confirmed: "From a primary source: the product's own code, design system or blog",
  likely: "From indirect evidence, such as class names in the page or older open code",
  own: "Designed in house, with no public code",
};

const EVIDENCE_TONE: Record<BuiltWithClaim["tag"], string> = {
  confirmed: "text-accent-ink",
  likely: "text-fg-muted",
  own: "text-fg-subtle",
};

/** "@grafana/ui  Confirmed": the name links to the evidence; the word says how sure we are. */
export function Claim({ claim, size = "sm" }: { claim: BuiltWithClaim; size?: "sm" | "meta" }) {
  const name = (
    <span className={cn("font-medium text-fg", size === "sm" ? "text-sm" : "text-meta")}>
      {claim.name}
    </span>
  );
  return (
    <span className="inline-flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
      {claim.url ? (
        <a
          href={claim.url}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex min-w-0 items-baseline gap-1 underline decoration-transparent underline-offset-4 transition-colors hover:decoration-line-strong"
          title={`Source: ${claim.url}`}
        >
          {name}
          <Icon name="arrowUpRight" size={12} className="shrink-0 self-center text-fg-subtle" />
        </a>
      ) : (
        name
      )}
      <span className={cn("text-meta", EVIDENCE_TONE[claim.tag])} title={EVIDENCE_TIP[claim.tag]}>
        {BUILT_WITH_LABELS[claim.tag]}
      </span>
    </span>
  );
}

function useDocumentTheme(): "light" | "dark" {
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  useEffect(() => {
    const read = () =>
      setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);
  return theme;
}

/** Thumbnail first; the live preview loads only when asked, inside the shared live-frame budget. */
function MatchStage({ entry: e }: { entry: MatchEntry }) {
  const ref = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const [ready, setReady] = useState(false);
  const [width, setWidth] = useState(0);
  const theme = useDocumentTheme();
  const slot = `site:${e.id}`;
  const src = previewSrc(e.path, { mode: theme });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    setLive(false);
    setReady(false);
    return () => releaseSlot(slot);
  }, [slot]);

  const goLive = () => {
    if (!ref.current || !src) return;
    const ok = acquire(
      slot,
      ref.current,
      () => {
        setLive(false);
        setReady(false);
      },
      true,
    );
    if (ok) setLive(true);
  };
  const scale = width ? width / THUMB_CAPTURE_WIDTH : 0;
  const thumb = theme === "light" ? e.card.light : e.card.dark || e.card.light;
  const tone = e.tone
    ? ({ "--tone-dark": e.tone.dark, "--tone-light": e.tone.light } as CSSProperties)
    : undefined;

  return (
    <div
      ref={ref}
      className="tone-stage relative aspect-[16/10] overflow-hidden rounded-card bg-stage shadow-tile dark:shadow-[0_0_0_1px_var(--line),var(--shadow-tile)]"
      style={tone}
    >
      {thumb && (
        <img
          src={thumb}
          alt={`${e.library} ${e.title}`}
          width={1280}
          height={800}
          decoding="async"
          className={cn(
            "absolute inset-0 size-full object-cover text-transparent transition-opacity duration-300",
            ready && "opacity-0",
          )}
        />
      )}
      {live && src && scale > 0 && (
        <iframe
          src={src}
          title={`${e.library} ${e.title}, live preview`}
          sandbox={PREVIEW_SANDBOX}
          onLoad={() => setReady(true)}
          className={cn(
            "absolute top-0 left-0 origin-top-left border-0 transition-opacity duration-300",
            ready ? "opacity-100" : "opacity-0",
          )}
          style={{
            width: THUMB_CAPTURE_WIDTH,
            height: Math.round(THUMB_CAPTURE_WIDTH * 0.625),
            transform: `scale(${scale})`,
          }}
        />
      )}
      {src && !live && (
        <button
          type="button"
          onClick={goLive}
          className="absolute right-3 bottom-3 inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 text-meta font-medium text-primary-fg shadow-tile transition-colors hover:bg-primary/88 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          title="Load the real component here and try it"
        >
          <Icon name="play" size={12} />
          Try live
        </button>
      )}
      {live && !ready && (
        <span className="absolute right-3 bottom-3 inline-flex h-8 items-center rounded-full bg-surface-2 px-3 text-meta text-fg-muted shadow-tile">
          Loading live
        </span>
      )}
    </div>
  );
}

function CopyInstall({ entry: e, compact = false }: { entry: CompareEntry; compact?: boolean }) {
  if (!e.install) return null;
  const copy = () => copyText(e.install, "Install command copied");
  if (compact) {
    return (
      <button
        type="button"
        className={iconButton("ghost", "sm")}
        aria-label={`Copy install command for ${e.library} ${e.title}`}
        title={e.install}
        onClick={copy}
      >
        <Icon name="copy" size={14} />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={copy}
      title="Copy install command"
      className="group/install flex h-10 w-full min-w-0 items-center gap-3 rounded-full bg-surface-2 pr-2 pl-4 text-left transition-colors hover:bg-surface-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <code className="min-w-0 flex-1 truncate font-mono text-2xs text-fg-muted">{e.install}</code>
      <span className="inline-flex shrink-0 items-center gap-1.5 text-meta font-medium text-fg">
        <Icon name="copy" size={14} />
        Copy
      </span>
    </button>
  );
}

function MatchName({ entry: e, sub }: { entry: CompareEntry; sub: string }) {
  return (
    <Link
      to="/c/$lib/$"
      params={{ lib: e.lib, _splat: e.item }}
      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-item outline-none focus-visible:ring-2 focus-visible:ring-accent"
      title={`Open ${e.library} ${e.title}`}
    >
      <LibMark name={e.library} logo={e.logo} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ui font-medium text-fg">{e.library}</span>
        <span className="block truncate text-meta text-fg-subtle">{sub}</span>
      </span>
    </Link>
  );
}

function Label({ children }: { children: string }) {
  return <h3 className="mb-2.5 text-meta font-medium text-fg-subtle">{children}</h3>;
}

export interface InspectorProps {
  siteSlug: string;
  siteName: string;
  siteUrl: string;
  part: PartView;
}

export function Inspector({ siteSlug, siteName, siteUrl, part }: InspectorProps) {
  const [best, ...rest] = part.matches;
  const prompt = () =>
    buildPartPrompt({
      site: siteName,
      siteUrl,
      label: part.label,
      componentType: part.type,
      notes: part.notes,
      builtWith: part.builtWith,
      matches: part.matches.map((m) => ({
        library: m.library,
        title: m.title,
        install: m.install || null,
        licence: m.licence,
      })),
      kesaiUrl: canonicalUrl(siteConfig.SITE_URL, sitePath(siteSlug, part.key)),
    });

  return (
    <section aria-labelledby="part-title" className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <Link
            to="/compare/$type"
            params={{ type: part.type }}
            className="text-meta text-fg-subtle hover:text-fg"
            title={`Compare every ${part.typeLabel.toLowerCase()}`}
          >
            {part.typeLabel}
          </Link>
          <h2
            id="part-title"
            className="mt-0.5 text-2xl leading-tight font-medium tracking-[-0.03em] text-fg"
          >
            {part.label}
          </h2>
        </div>
        <button
          type="button"
          className={button("accent", "md")}
          title="Copy a prompt for Claude or Cursor: this part, the closest component with its install command, and the visible style"
          onClick={() => copyText(prompt(), "Prompt copied")}
        >
          <Icon name="sparkle" size={15} />
          Build it like this
        </button>
      </header>

      <div className="grid gap-x-6 gap-y-10 md:grid-cols-2">
        <div className="min-w-0">
          <Label>{`In ${siteName}`}</Label>
          {part.crop ? (
            <CropStage
              crop={part.crop}
              alt={`${siteName}: ${part.label}`}
              eager
              className="aspect-[16/10] shadow-tile dark:shadow-[0_0_0_1px_var(--line),var(--shadow-tile)]"
            />
          ) : (
            <div className="aspect-[16/10] rounded-card bg-surface" />
          )}
          <dl className="mt-5 flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <dt className="text-meta text-fg-subtle">{`How ${siteName} builds it`}</dt>
              <dd>
                {part.builtWith ? (
                  <Claim claim={part.builtWith} />
                ) : (
                  <span className="text-sm text-fg-muted">Not traced to a component yet</span>
                )}
                {part.builtWith?.note && (
                  <p className="mt-1 text-meta text-fg-muted">{part.builtWith.note}</p>
                )}
              </dd>
            </div>
            {part.notes && (
              <div className="flex flex-col gap-1">
                <dt className="text-meta text-fg-subtle">What you see</dt>
                <dd className="text-sm leading-relaxed text-fg-muted">{part.notes}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="min-w-0">
          <Label>Closest component</Label>
          {best ? (
            <>
              <MatchStage key={best.id} entry={best} />
              <div className="mt-5 flex items-center gap-3">
                <MatchName entry={best} sub={`${best.title}, ${best.licence}`} />
              </div>
              <div className="mt-3">
                <CopyInstall entry={best} />
              </div>
              {rest.length > 0 && (
                <div className="mt-6">
                  <h4 className="mb-2 text-meta text-fg-subtle">Also close</h4>
                  <ul className="flex flex-col gap-1">
                    {rest.map((e) => (
                      <li key={e.id} className="flex items-center gap-2">
                        <MatchName entry={e} sub={`${e.title}, ${e.licence}`} />
                        <CopyInstall entry={e} compact />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <Link
                to="/compare/$type"
                params={{ type: part.type }}
                className="mt-5 inline-flex items-center gap-1.5 text-meta font-medium text-fg-muted hover:text-fg"
              >
                Every {part.typeLabel.toLowerCase()} compared
                <Icon name="arrowRight" size={13} />
              </Link>
            </>
          ) : (
            <div className="flex aspect-[16/10] flex-col items-start justify-end gap-2 rounded-card bg-surface p-6">
              <p className="text-sm text-fg-muted">
                No live {part.typeLabel.toLowerCase()} previews yet.
              </p>
              <Link to="/compare" className={button("secondary", "sm")}>
                Browse comparisons
              </Link>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
