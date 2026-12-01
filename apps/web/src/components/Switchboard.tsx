// The wordmark as a wall of live toggle switches (lib/switchboard.ts). The canvas reserves its
// aspect ratio on the server, mounts on the client and cleans up on unmount.
import { cn } from "@cc/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { site } from "../lib/site.ts";
import { boardSize, mountSwitchboard, wordmarkLines } from "../lib/switchboard.ts";

export function Switchboard({
  words: wordsProp,
  className,
}: {
  /** One word per line; defaults to the site name split at camel-case ("KESAI"). */
  words?: readonly string[];
  className?: string;
}) {
  const key = (wordsProp?.length ? wordsProp : wordmarkLines(site.SITE_NAME)).join("|") || "KESAI";
  const words = useMemo(() => key.split("|"), [key]);
  const board = boardSize(words);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [flipped, setFlipped] = useState(0);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    return mountSwitchboard(el, words, setFlipped);
  }, [words]);

  const total = board.cols * board.rows;
  return (
    <div className={cn("switchboard-wrap", className)}>
      <div className="mb-4 flex items-baseline justify-between gap-4 px-0.5">
        <p className="meta-label">Every switch is live</p>
        <p className="meta-label tabular-nums" aria-live="polite">
          {flipped
            ? `${flipped.toLocaleString("en")} flipped`
            : `${total.toLocaleString("en")} switches`}
        </p>
      </div>
      <canvas
        ref={canvas}
        className="block w-full cursor-pointer touch-none"
        style={{ aspectRatio: `${board.cols} / ${board.rows}` }}
        role="img"
        aria-label={`${words.join(" ")} spelled in toggle switches`}
      />
    </div>
  );
}
