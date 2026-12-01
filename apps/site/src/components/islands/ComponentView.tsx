// Component page stage: one big live preview (lazy) with Desktop/Phone, Light/Dark, Reload and a
// Preview/Code toggle. Code is fetched from the preview origin and always copied with its credit header.
import { useEffect, useRef, useState } from "react";
import { FRAME_HEIGHT, MIN_STAGE, VIEW_WIDTH, type CompareEntry } from "@/lib/compare-types";
import { bundleSource, creditHeader, type SourceFile } from "@/lib/credit";
import { copyText, toast } from "@/lib/store";
import { iconButton } from "@/lib/styles";
import { cx } from "@/lib/cx";
import { Icon } from "./Icon";
import { SegmentedControl } from "./SegmentedControl";

type View = "desktop" | "phone";
type Mode = "dark" | "light";
type Tab = "preview" | "code";

export default function ComponentView({ entry: e, previewOrigin }: { entry: CompareEntry; previewOrigin: string }) {
  const [tab, setTab] = useState<Tab>("preview");
  const [view, setView] = useState<View>("desktop");
  const [mode, setMode] = useState<Mode>("dark");
  // Follow the site theme (initially and when it changes).
  useEffect(() => {
    if (document.documentElement.dataset.theme === "light") setMode("light");
    const onTheme = (ev: Event) => setMode((ev as CustomEvent).detail === "light" ? "light" : "dark");
    window.addEventListener("cc:theme", onTheme);
    return () => window.removeEventListener("cc:theme", onTheme);
  }, []);
  const [nonce, setNonce] = useState(0);
  const [live, setLive] = useState(false);
  const [ready, setReady] = useState(false);
  const [height, setHeight] = useState<number>(e.height.desktop);
  const [width, setWidth] = useState(0);
  const [files, setFiles] = useState<SourceFile[] | null>(null);
  const [fileIndex, setFileIndex] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const credit = { library: e.library, author: e.author, licence: e.licence, source: e.homepage, item: e.title };
  const lang = e.adapter === "html" ? "html" : "js";

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([x]) => x.isIntersecting && setLive(true), { rootMargin: "200px" });
    io.observe(el);
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => {
      io.disconnect();
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      if (event.data?.type === "cmp:height") setHeight(event.data.height);
      if (event.data?.type === "cmp:ready") setReady(true);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);
  useEffect(() => setReady(false), [view, mode, nonce]);
  useEffect(() => setHeight(e.height[view]), [view]);

  const loadFiles = async () => {
    if (files) return files;
    const res = await fetch(`${previewOrigin}/${e.sourceFile}`);
    const data = (await res.json()) as { files: SourceFile[] };
    setFiles(data.files);
    return data.files;
  };
  useEffect(() => {
    if (tab === "code") loadFiles().catch(() => toast("Couldn't load the code."));
  }, [tab]);

  const logical = VIEW_WIDTH[view];
  const scale = width ? Math.min(1, (width - 32) / logical) : 1;
  const stageHeight = Math.round(Math.min(FRAME_HEIGHT, Math.max(MIN_STAGE + 120, height + 32)) * scale);
  const src = `${previewOrigin}/${e.path}?mode=${mode}${nonce ? `&r=${nonce}` : ""}`;
  // Small components sit in the middle of the stage instead of hugging the top.
  const top = Math.max(16, Math.round((stageHeight - height * scale) / 2));

  const copyAll = async () => {
    try {
      copyText(bundleSource(credit, await loadFiles(), lang), "Code copied with credit");
    } catch {
      toast("Couldn't load the code.");
    }
  };

  return (
    <div className="overflow-hidden rounded-[var(--radius-stage)] bg-surface shadow-[var(--shadow-tile)]">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-2.5">
        <SegmentedControl label="View" value={tab} onChange={setTab} options={[{ value: "preview", label: "Preview", icon: "eye" }, { value: "code", label: "Code", icon: "code" }]} />
        {tab === "preview" && (
          <>
            <SegmentedControl label="Viewport" value={view} onChange={setView} options={[{ value: "desktop", label: "Desktop", icon: "desktop" }, { value: "phone", label: "Phone", icon: "phone" }]} />
            <div className="ml-auto flex items-center gap-1">
              <button type="button" className={iconButton("ghost", "md")} aria-pressed={mode === "light"} aria-label={mode === "dark" ? "Light mode" : "Dark mode"} title={mode === "dark" ? "Light" : "Dark"} onClick={() => setMode(mode === "dark" ? "light" : "dark")}>
                <Icon name={mode === "dark" ? "sun" : "moon"} size={16} />
              </button>
              <button type="button" className={iconButton("ghost", "md")} aria-label="Reload preview" title="Reload" onClick={() => setNonce((n) => n + 1)}>
                <Icon name="reload" size={16} />
              </button>
              <a className={iconButton("ghost", "md")} href={`${previewOrigin}/${e.path}?mode=${mode}`} target="_blank" rel="noopener" aria-label="Open preview in a new tab" title="Open in new tab">
                <Icon name="external" size={16} />
              </a>
            </div>
          </>
        )}
        {tab === "code" && (
          <button type="button" className={iconButton("ghost", "md", "ml-auto")} aria-label="Copy all files with credit" title="Copy all" onClick={copyAll}>
            <Icon name="copy" size={16} />
          </button>
        )}
      </div>

      <div ref={stageRef} className={cx(tab !== "preview" && "hidden")}>
        <div className="relative overflow-hidden bg-stage transition-[height] duration-300 ease-out motion-reduce:transition-none" style={{ height: stageHeight || 420, backgroundColor: e.tone?.[mode] }}>
          <img
            src={`${previewOrigin}/${view === "phone" ? e.thumbs.phone : e.thumbs[mode]}`}
            alt=""
            className={cx("pointer-events-none absolute left-1/2 max-w-none -translate-x-1/2 transition-opacity duration-300", ready ? "opacity-0" : "opacity-100")}
            style={{ top, width: view === "phone" ? logical * scale : 1024 * scale }}
          />
          {live && (
            <iframe
              key={`${view}-${mode}-${nonce}`}
              ref={frameRef}
              src={src}
              title={`${e.library} ${e.title}, live preview`}
              sandbox="allow-scripts"
              className={cx("absolute origin-top-left border-0 transition-opacity duration-300", ready ? "opacity-100" : "opacity-0")}
              style={{ top, width: logical, height: FRAME_HEIGHT, transform: `scale(${scale})`, left: width ? (width - logical * scale) / 2 : 0 }}
            />
          )}
          <span className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-bg/70 px-2 py-0.5 font-mono text-[10.5px] text-fg-muted backdrop-blur-md">
            {logical}px{scale < 1 ? `  ${Math.round(scale * 100)}%` : ""}
          </span>
        </div>
      </div>

      {tab === "code" && (
        <div className="min-h-[420px] bg-stage">
          {!files && <p className="p-6 text-sm text-fg-subtle">Loading code…</p>}
          {files && (
            <>
              <div className="flex gap-1 overflow-x-auto border-b border-line px-2 pt-2" role="tablist">
                {files.map((f, i) => (
                  <button key={f.path} type="button" role="tab" aria-selected={i === fileIndex} onClick={() => setFileIndex(i)} className={cx("h-8 shrink-0 rounded-t-[8px] px-3 font-mono text-[12px] transition-colors", i === fileIndex ? "bg-surface text-fg" : "text-fg-subtle hover:text-fg-muted")}>
                    {f.path.split("/").pop()}
                  </button>
                ))}
              </div>
              <div className="relative">
                <pre className="max-h-[560px] overflow-auto p-4 font-mono text-[12.5px] leading-relaxed text-fg">
                  <code>
                    <span className="text-fg-subtle">{creditHeader(credit, lang)}</span>
                    {"\n"}
                    {files[fileIndex]?.content}
                  </code>
                </pre>
                <button type="button" className={iconButton("secondary", "sm", "absolute top-3 right-3")} aria-label="Copy this file with credit" onClick={() => copyText(creditHeader(credit, lang) + "\n" + files[fileIndex].content, "File copied with credit")}>
                  <Icon name="copy" size={15} />
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
