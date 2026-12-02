// Hero: the library as one image. Copy on the left; on the right a wall of real component previews,
// tilted into a plane and drifting slowly, with a glossy fluid tile in alternate columns. Its edges
// dissolve in gradual blur. Hovering stops the drift and names the library under the pointer, and
// every preview tile is a link to its component page. With no previews yet, quiet architectural
// blocks hold the wall's shape. The copy layer passes the pointer through, so visible tiles respond.
import { button, buttonRow, cn, Icon } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useReveal } from "../../lib/reveal.ts";
import { site } from "../../lib/site.ts";
import { copyText } from "../../lib/store.ts";
import { ComponentLink, isPreviewUrl, SplitText } from "./primitives.tsx";
import type { HeroTile } from "./types.ts";

export interface HeroProps {
  tiles: HeroTile[];
  libraryCount: number;
  previewCount: number;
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

export function Hero({ tiles, libraryCount, previewCount }: HeroProps) {
  const ref = useReveal<HTMLElement>();
  const wallRef = useRef<HTMLDivElement>(null);
  const [copiedMcp, setCopiedMcp] = useState(false);
  const columns = buildColumns(tiles);
  const mcpCommand = `claude mcp add --transport http kesai ${site.MCP_URL}`;

  const onCopyMcp = () => {
    copyText(mcpCommand, "MCP command copied");
    setCopiedMcp(true);
    window.setTimeout(() => setCopiedMcp(false), 1800);
  };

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
          <Link
            to="/compare"
            className="group mb-8 inline-flex h-9 items-center gap-2 rounded-full bg-surface pr-3 pl-4 text-meta font-medium text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
            data-reveal="fade"
            data-reveal-delay="0.1"
          >
            <span>
              {previewCount > 0 ? (
                <>
                  <span className="text-fg tabular-nums">{previewCount.toLocaleString("en")}</span>{" "}
                  live previews
                </>
              ) : (
                "Live previews, side by side"
              )}
            </span>
            <Icon
              name="arrowRight"
              size={13}
              className="transition-transform duration-200 group-hover:translate-x-0.5"
            />
          </Link>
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
            {libraryCount > 0
              ? `Live previews from ${libraryCount.toLocaleString("en")} ${libraryCount === 1 ? "library" : "libraries"}, in one place. Free, no signup.`
              : "Live previews from open-source libraries, in one place. Free, no signup."}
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
          <div className="mt-7 w-full max-w-[34rem]" data-reveal="" data-reveal-delay="0.72">
            <div className="flex items-center gap-2 rounded-tile border border-line/70 bg-surface/90 p-1.5 pl-3 backdrop-blur-md">
              <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-accent-ink">
                <Icon name="terminal" size={13} />
                MCP
              </span>
              <button
                type="button"
                onClick={onCopyMcp}
                title="Copy Claude Code MCP command"
                className="min-w-0 flex-1 truncate text-left font-mono text-xs text-fg-muted transition-colors hover:text-fg"
              >
                {mcpCommand}
              </button>
              <button
                type="button"
                onClick={onCopyMcp}
                className={button("secondary", "sm", "shrink-0")}
                aria-label="Copy MCP install command"
              >
                <Icon name={copiedMcp ? "check" : "copy"} size={13} />
                {copiedMcp ? "Copied" : "Copy"}
              </button>
              <a href="#mcp" className={button("ghost", "sm", "hidden shrink-0 sm:inline-flex")}>
                Setup
                <Icon name="arrowRight" size={13} />
              </a>
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 pl-1 text-xs text-fg-subtle">
              <span>Works with Claude Code, Cursor, Codex &amp; VS Code</span>
              <span aria-hidden="true">·</span>
              <span>Free Clerk OAuth sign-in</span>
              <a
                href="#mcp"
                className="text-fg-muted underline decoration-line underline-offset-4 hover:text-fg sm:hidden"
              >
                All clients
              </a>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
