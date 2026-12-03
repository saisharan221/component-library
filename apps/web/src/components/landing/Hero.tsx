// Hero: the library as one image. Copy on the left; on the right a wall of real component previews,
// tilted into a plane and drifting slowly, with a glossy fluid tile in alternate columns. Its edges
// dissolve in gradual blur. Hovering stops the drift and names the library under the pointer, and
// every preview tile is a link to its component page. With no previews yet, quiet architectural
// blocks hold the wall's shape. The copy layer passes the pointer through, so visible tiles respond.
// Under the CTAs, one quiet line for agent users that leads to the setup in #mcp.
import { button, buttonRow, cn, Icon } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import type { McpClientId } from "../../lib/mcp-clients.ts";
import { useReveal } from "../../lib/reveal.ts";
import { ClientMark } from "./ClientMark.tsx";
import { ComponentLink, isPreviewUrl, SplitText } from "./primitives.tsx";
import type { HeroTile } from "./types.ts";

export interface HeroProps {
  tiles: HeroTile[];
  /** Libraries indexed, with or without live previews. */
  libraryCount: number;
  previewCount: number;
  /** Distinct libraries with at least one live preview. */
  previewLibraryCount: number;
}

const fmt = (n: number) => n.toLocaleString("en");

/** The subtitle never claims more than the catalog holds: live previews and the index apart. */
export function heroSubtitle({
  libraryCount,
  previewCount,
  previewLibraryCount,
}: Pick<HeroProps, "libraryCount" | "previewCount" | "previewLibraryCount">): string {
  if (previewCount > 0 && previewLibraryCount > 0) {
    const libs = previewLibraryCount === 1 ? "library" : "libraries";
    const indexed = libraryCount > 0 ? `, plus ${fmt(libraryCount)} indexed` : "";
    return `${fmt(previewCount)} live ${previewCount === 1 ? "preview" : "previews"} from ${fmt(previewLibraryCount)} ${libs}${indexed}. Browse free, or ask your AI agent.`;
  }
  if (libraryCount > 0) {
    return `${fmt(libraryCount)} open-source UI ${libraryCount === 1 ? "library" : "libraries"} indexed, in one place. Browse free without an account.`;
  }
  return "Live previews from open-source UI libraries, in one place. Browse free without an account.";
}

// Five columns of exactly eight tiles each (equal lengths, so every column loops seamlessly at the
// same percentage), filled round-robin; three fluid tiles take a slot in alternate columns so two
// are never neighbours. Each column is drawn three times for the loop.
const COLS = 5;
const PER_COL = 8;
const FLUID: ReadonlyArray<readonly [col: number, row: number]> = [
  [0, 1],
  [2, 5],
  [4, 3],
];

type WallTile =
  | { kind: "ui"; tile: HeroTile }
  | { kind: "ghost"; seed: number }
  | { kind: "fluid"; src: string };

function buildColumns(tiles: HeroTile[]): WallTile[][] {
  const usable = tiles.filter((t) => isPreviewUrl(t.cardLight));
  const columns: WallTile[][] = Array.from({ length: COLS }, (_, c) =>
    Array.from({ length: PER_COL }, (_, r): WallTile => {
      const t = usable.length ? usable[(r * COLS + c) % usable.length] : undefined;
      return t ? { kind: "ui", tile: t } : { kind: "ghost", seed: r * COLS + c };
    }),
  );
  FLUID.forEach(([c, at], k) => {
    const col = columns[c];
    if (col) col[at] = { kind: "fluid", src: `/media/fluid-${k + 1}.webp` };
  });
  return columns;
}

/** The agents the hero names; every client and its setup is in #mcp. */
const AGENT_MARKS: McpClientId[] = ["cursor", "claude-code", "codex", "vscode"];

export function Hero({ tiles, libraryCount, previewCount, previewLibraryCount }: HeroProps) {
  const ref = useReveal<HTMLElement>();
  const wallRef = useRef<HTMLDivElement>(null);
  const columns = buildColumns(tiles);

  // The drift runs only while the wall is on screen.
  useEffect(() => {
    const wall = wallRef.current;
    if (!wall || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => {
      wall.toggleAttribute("data-paused", !e?.isIntersecting);
    });
    io.observe(wall);
    return () => io.disconnect();
  }, []);

  return (
    <section
      ref={ref}
      className="hero relative isolate overflow-hidden"
      aria-labelledby="hero-title"
    >
      {/* Decorative for assistive tech and the keyboard (the same previews are a click away in the
          sections below); for the pointer, every preview tile is a live link. */}
      <div className="hero-wall" ref={wallRef} aria-hidden="true">
        <div className="hero-wall-plane">
          {columns.map((col, c) => (
            <div
              key={c}
              className="hero-wall-col"
              style={
                {
                  "--dur": `${110 + c * 12}s`,
                  "--offset": `${c % 2 ? -14 : 0}%`,
                } as React.CSSProperties
              }
            >
              {[0, 1, 2].map((copy) =>
                col.map((t, r) => {
                  const key = `${copy}-${r}`;
                  if (t.kind === "fluid") {
                    return (
                      <div key={key} className="hero-wall-tile hero-wall-tile-fluid">
                        <img
                          src={t.src}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          width={320}
                          height={200}
                        />
                      </div>
                    );
                  }
                  if (t.kind === "ghost") {
                    return <div key={key} className="hero-wall-tile hero-wall-tile-ghost" />;
                  }
                  return (
                    <ComponentLink
                      key={key}
                      id={t.tile.id}
                      className="hero-wall-tile"
                      style={{ background: t.tile.toneLight || "#fff" }}
                      tabIndex={-1}
                    >
                      <img
                        src={t.tile.cardLight}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        width={320}
                        height={200}
                      />
                      <span className="hero-wall-cap">{t.tile.library}</span>
                    </ComponentLink>
                  );
                }),
              )}
            </div>
          ))}
        </div>
        <div className="hero-wall-blur hero-wall-blur-1" aria-hidden="true" />
        <div className="hero-wall-blur hero-wall-blur-2" aria-hidden="true" />
      </div>

      <div className="frame pointer-events-none relative z-10">
        <div className="hero-copy pointer-events-auto flex w-fit max-w-full flex-col items-start">
          <SplitText
            as="h1"
            id="hero-title"
            className="hero-title"
            delay={0.15}
            lines={[
              { text: "Every component,", className: "whitespace-nowrap" },
              { text: "compared side by side.", className: "lg:whitespace-nowrap" },
            ]}
          />
          <p
            className="mt-7 max-w-[26rem] text-lg leading-relaxed text-fg-muted"
            data-reveal=""
            data-reveal-delay="0.45"
          >
            {heroSubtitle({ libraryCount, previewCount, previewLibraryCount })}
          </p>
          <div className={cn("mt-10", buttonRow)} data-reveal="" data-reveal-delay="0.6">
            <Link to="/compare" className={button("primary", "xl")}>
              Start comparing
              <Icon name="arrowRight" size={18} />
            </Link>
            <Link to="/libraries" className={button("secondary", "xl")}>
              Browse libraries
            </Link>
          </div>
          {/* One quiet line for agent users; the full setup for every client lives in #mcp. */}
          <a
            href="#mcp"
            className="group mt-8 inline-flex items-center gap-3 text-meta text-fg-muted transition-colors hover:text-fg"
            data-reveal=""
            data-reveal-delay="0.72"
          >
            <span className="flex items-center gap-2 text-fg-subtle" aria-hidden="true">
              {AGENT_MARKS.map((id) => (
                <ClientMark key={id} id={id} size={14} />
              ))}
            </span>
            Use it from your AI agent
            <Icon
              name="arrowRight"
              size={13}
              className="transition-transform duration-200 group-hover:translate-x-0.5"
            />
          </a>
        </div>
      </div>
    </section>
  );
}
