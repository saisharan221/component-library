// What a selected part is and how to build it: the closest live components (the first one large
// with an on-demand live preview, the rest compact), what the product itself uses with evidence,
// and a prompt for a coding agent. Without a selection it lists the screen's parts.
import { acquire, type CompareEntry, releaseSlot, THUMB_CAPTURE_WIDTH } from "@cc/core";
import { BUILT_WITH_LABELS, type BuiltWithClaim, buildPartPrompt } from "@cc/core/sites";
import { badge, button, cn, Icon, iconButton } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { PREVIEW_SANDBOX } from "../../lib/preview-sandbox.ts";
import { canonicalUrl } from "../../lib/seo.ts";
import { site as siteConfig } from "../../lib/site.ts";
import type { PartView } from "../../lib/sites.server.ts";
import { sitePath } from "../../lib/sites.ts";
import { copyText } from "../../lib/store.ts";
import { LibMark, previewSrc } from "../CompareGrid.tsx";

const EVIDENCE_CLASS: Record<BuiltWithClaim["tag"], string> = {
  confirmed: "bg-accent-soft text-accent-ink",
  likely: "bg-surface-2 text-fg",
  own: "bg-surface-2 text-fg-muted",
};

export function EvidenceBadge({ tag }: { tag: BuiltWithClaim["tag"] }) {
  const tip: Record<BuiltWithClaim["tag"], string> = {
    confirmed: "From a primary source: the product's own code, design system or blog",
    likely: "From indirect evidence, such as class names in the page or older open code",
    own: "Designed in house, with no public code",
  };
  return (
    <span className={cn(badge, EVIDENCE_CLASS[tag])} title={tip[tag]}>
      {BUILT_WITH_LABELS[tag]}
    </span>
  );
}

/** One built-with claim: what it is, how sure, and where that comes from. */
export function Claim({ claim }: { claim: BuiltWithClaim }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <EvidenceBadge tag={claim.tag} />
        {claim.url ? (
          <a
            href={claim.url}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex min-w-0 items-center gap-1 text-sm font-medium text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg"
          >
            <span className="truncate">{claim.name}</span>
            <Icon name="arrowUpRight" size={13} className="shrink-0 text-fg-subtle" />
          </a>
        ) : (
          <span className="text-sm font-medium text-fg">{claim.name}</span>
        )}
      </div>
      {claim.note && <p className="text-meta text-fg-muted">{claim.note}</p>}
    </div>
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
function MatchStage({ entry: e }: { entry: CompareEntry }) {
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
  const thumb = theme === "light" ? e.thumbs.light : e.thumbs.dark || e.thumbs.light;
  const tone = e.tone
    ? ({ "--tone-dark": e.tone.dark, "--tone-light": e.tone.light } as Record<string, string>)
    : undefined;

  return (
    <div
      ref={ref}
      className="tone-stage relative aspect-[16/10] overflow-hidden rounded-card bg-stage shadow-tile"
      style={tone}
    >
      {thumb && (
        <img
          src={thumb}
          alt={`${e.library} ${e.title}`}
          width={1280}
          height={800}
          loading="lazy"
          decoding="async"
          className={cn(
            "absolute inset-0 size-full object-cover object-top text-transparent transition-opacity duration-300",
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

function InstallRow({ entry: e }: { entry: CompareEntry }) {
  if (!e.install) return null;
  return (
    <div className="flex items-center gap-2">
      <code
        className="min-w-0 flex-1 truncate rounded-full bg-surface-2 px-3.5 py-2 font-mono text-2xs text-fg-muted"
        title={e.install}
      >
        {e.install}
      </code>
      <button
        type="button"
        className={iconButton("secondary", "sm")}
        aria-label={`Copy install command for ${e.library} ${e.title}`}
        title="Copy install command"
        onClick={() => copyText(e.install, "Install command copied")}
      >
        <Icon name="copy" size={14} />
      </button>
    </div>
  );
}

function MatchName({ entry: e, sub }: { entry: CompareEntry; sub?: string }) {
  return (
    <Link
      to="/c/$lib/$"
      params={{ lib: e.lib, _splat: e.item }}
      className="flex min-w-0 items-center gap-2.5 rounded-item outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <LibMark name={e.library} logo={e.logo} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ui font-medium text-fg">{e.library}</span>
        <span className="block truncate text-meta text-fg-subtle">{sub ?? e.title}</span>
      </span>
    </Link>
  );
}

function Matches({ part }: { part: PartView }) {
  const [best, ...rest] = part.matches;
  if (!best) {
    return (
      <p className="text-meta text-fg-muted">
        No live {part.typeLabel.toLowerCase()} previews yet.{" "}
        <Link to="/compare" className="text-fg underline decoration-line-strong underline-offset-4">
          Browse comparisons
        </Link>
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <MatchStage entry={best} />
        <MatchName entry={best} sub={`${best.title}, ${best.licence}`} />
        <InstallRow entry={best} />
      </div>
      {rest.length > 0 && (
        <ul className="flex flex-col gap-4">
          {rest.map((e) => (
            <li key={e.id} className="flex flex-col gap-2.5">
              <MatchName entry={e} sub={`${e.title}, ${e.licence}`} />
              <InstallRow entry={e} />
            </li>
          ))}
        </ul>
      )}
      <Link
        to="/compare/$type"
        params={{ type: part.type }}
        className="inline-flex items-center gap-1.5 self-start text-meta font-medium text-fg-muted hover:text-fg"
      >
        Every {part.typeLabel.toLowerCase()} compared
        <Icon name="arrowRight" size={13} />
      </Link>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-meta font-medium text-fg-subtle">{title}</h3>
      {children}
    </section>
  );
}

export interface PartPanelProps {
  siteSlug: string;
  siteName: string;
  siteUrl: string;
  part: PartView;
  onClose: () => void;
}

export function PartPanel({ siteSlug, siteName, siteUrl, part, onClose }: PartPanelProps) {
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
    <div className="flex flex-col gap-7">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <Link
            to="/compare/$type"
            params={{ type: part.type }}
            className="text-meta text-fg-subtle hover:text-fg"
          >
            {part.typeLabel}
          </Link>
          <h2
            id="site-part-title"
            tabIndex={-1}
            className="mt-1 text-2xl font-semibold tracking-[-0.03em] text-fg outline-none"
          >
            {part.label}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className={iconButton("ghost", "sm")}
          aria-label="Close part"
          title="Close (Esc)"
        >
          <Icon name="x" size={16} />
        </button>
      </header>

      <Section title="Closest components">
        <Matches part={part} />
      </Section>

      <Section title={`How ${siteName} builds it`}>
        {part.builtWith ? (
          <Claim claim={part.builtWith} />
        ) : (
          <p className="text-meta text-fg-muted">
            Not traced to a specific component yet. See the site-wide evidence above.
          </p>
        )}
      </Section>

      {part.notes && (
        <Section title="What you see">
          <p className="text-sm leading-relaxed text-fg-muted">{part.notes}</p>
        </Section>
      )}

      <button
        type="button"
        className={button("accent", "md", "self-start")}
        title="Copy a prompt for Claude or Cursor: the part, the closest component with its install command, and the visible style"
        onClick={() => copyText(prompt(), "Prompt copied")}
      >
        <Icon name="sparkle" size={15} />
        Build it like this
      </button>
    </div>
  );
}
