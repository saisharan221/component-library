// Component page stage: one big live preview (lazy) with a Phone toggle, Light/Dark, Reload and
// Preview/Code tabs. Code is fetched from the preview origin and always copied with its credit header.
import { useEffect, useRef, useState } from "react";
import { FRAME_HEIGHT, MIN_STAGE, VIEW_WIDTH, type CompareEntry } from "@/lib/compare-types";
import { bundleSource, creditHeader, type SourceFile } from "@/lib/credit";
import { copyText, toast } from "@/lib/store";
import { button, iconButton, toggle } from "@/lib/styles";
import { cx } from "@/lib/cx";
import { Icon } from "./Icon";

type View = "desktop" | "phone";
type Mode = "dark" | "light";
type Tab = "preview" | "code";

export default function ComponentView({ entry: e, previewOrigin }: { entry: CompareEntry; previewOrigin: string }) {
  const [tab, setTab] = useState<Tab>("preview");
  const [view, setView] = useState<View>("desktop");
  // Light previews by default: the components bring the colour to the dark chrome.
  const [mode, setMode] = useState<Mode>("light");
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
  const stageHeight = Math.round(Math.min(FRAME_HEIGHT, Math.max(MIN_STAGE + 140, height + 120)) * scale);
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

  const tabs: { value: Tab; label: string; icon: "eye" | "code" }[] = [
    { value: "preview", label: "Preview", icon: "eye" },
    { value: "code", label: "Code", icon: "code" },
  ];

  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1" role="group" aria-label="View">
          {tabs.map((t) => (
            <button key={t.value} type="button" aria-pressed={tab === t.value} onClick={() => setTab(t.value)} className={cx("inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors", tab === t.value ? "bg-surface-2 text-fg" : "text-fg-muted hover:text-fg")}>
              <Icon name={t.icon} size={15} />
              {t.label}
            </button>
          ))}
        </div>
        {tab === "preview" && (
          <div className="ml-auto flex items-center gap-2">
            <button type="button" className={toggle(view === "phone", "md")} aria-pressed={view === "phone"} onClick={() => setView(view === "phone" ? "desktop" : "phone")} data-tip="Preview at 390px">
              <Icon name="phone" size={15} />
              Phone
            </button>
            <button type="button" className={iconButton(mode === "dark" ? "primary" : "secondary", "md")} aria-pressed={mode === "dark"} aria-label="Dark preview" data-tip={mode === "dark" ? "Dark preview on" : "Dark preview"} onClick={() => setMode(mode === "dark" ? "light" : "dark")}>
              <Icon name="moon" size={16} />
            </button>
            <button type="button" className={iconButton("ghost", "md")} aria-label="Reload preview" data-tip="Reload" onClick={() => setNonce((n) => n + 1)}>
              <Icon name="reload" size={16} />
            </button>
            <a className={iconButton("ghost", "md")} href={`${previewOrigin}/${e.path}?mode=${mode}`} target="_blank" rel="noopener" aria-label="Open preview in a new tab" data-tip="Open in new tab">
              <Icon name="external" size={16} />
            </a>
          </div>
        )}
        {tab === "code" && (
          <button type="button" className={button("secondary", "md", "ml-auto")} onClick={copyAll} data-tip="Every file, with the credit header">
            <Icon name="copy" size={15} />
            Copy all
          </button>
        )}
      </div>

      <div ref={stageRef} className={cx(tab !== "preview" && "hidden")}>
        <div className="group/stage relative overflow-hidden rounded-stage bg-stage shadow-tile transition-[height] duration-300 ease-out motion-reduce:transition-none" style={{ height: stageHeight || 420, backgroundColor: e.tone?.[mode] }}>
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
              // Previews live on their own origin, so allow-same-origin keeps that origin (module scripts,
              // storage, origin-checked height messages) without giving the frame access to this page.
              sandbox="allow-scripts allow-same-origin"
              className={cx("absolute origin-top-left border-0 transition-opacity duration-300", ready ? "opacity-100" : "opacity-0")}
              style={{ top, width: logical, height: FRAME_HEIGHT, transform: `scale(${scale})`, left: width ? (width - logical * scale) / 2 : 0 }}
            />
          )}
          <span className="pointer-events-none absolute right-4 bottom-4 rounded-full bg-bg/75 px-2.5 py-1 font-mono text-2xs text-fg-muted opacity-0 backdrop-blur-md transition-opacity group-hover/stage:opacity-100">
            {logical}px{scale < 1 ? `  ${Math.round(scale * 100)}%` : ""}
          </span>
        </div>
      </div>

      {tab === "code" && (
        <div className="min-h-[420px] overflow-hidden rounded-stage bg-surface">
          {!files && <p className="p-6 text-sm text-fg-subtle">Loading code…</p>}
          {files && (
            <>
              <div className="flex gap-1.5 overflow-x-auto px-3 pt-3 [scrollbar-width:none]" role="group" aria-label="Files">
                {files.map((f, i) => (
                  <button key={f.path} type="button" aria-pressed={i === fileIndex} onClick={() => setFileIndex(i)} className={cx("h-8 shrink-0 rounded-full px-3.5 font-mono text-xs transition-colors", i === fileIndex ? "bg-surface-3 text-fg" : "text-fg-subtle hover:bg-surface-2 hover:text-fg-muted")}>
                    {f.path.split("/").pop()}
                  </button>
                ))}
              </div>
              <div className="relative">
                <pre className="max-h-[560px] overflow-auto p-5 pr-16 font-mono text-meta leading-relaxed text-fg">
                  <code>
                    <span className="text-fg-subtle">{creditHeader(credit, lang)}</span>
                    {"\n"}
                    {files[fileIndex]?.content}
                  </code>
                </pre>
                <button type="button" className={iconButton("secondary", "sm", "absolute top-4 right-4")} aria-label="Copy this file with credit" title="Copy this file" onClick={() => copyText(creditHeader(credit, lang) + "\n" + files[fileIndex].content, "File copied with credit")}>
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
