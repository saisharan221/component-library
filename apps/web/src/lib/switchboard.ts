// The footer's switchboard: the wordmark spelled by a wall of toggle switches (a 5×7 bitmap face).
// Letter switches boot on in a wave when it scrolls into view; the pointer flips the switches it
// passes, which spring back a moment later; a press sends a ring of flips across the board.
// Canvas 2D, and frames run only while a switch is moving. `mountSwitchboard` returns a cleanup
// that cancels the pending frame and removes every listener and observer.
import { isLight, reducedMotion, rgbCss, tokenRgb } from "./css-color.ts";

const GLYPHS: Record<string, string> = {
  A: ".###.#...##...#######...##...##...#",
  B: "####.#...##...#####.#...##...#####.",
  C: ".###.#...##....#....#....#...#.###.",
  D: "####.#...##...##...##...##...#####.",
  E: "######....#....####.#....#....#####",
  F: "######....#....####.#....#....#....",
  G: ".###.#...##....#.####...##...#.####",
  H: "#...##...##...#######...##...##...#",
  I: ".###...#....#....#....#....#...###.",
  J: "..###...#....#....#....#.#..#..##..",
  K: "#...##..#.#.#..##...#.#..#..#.#...#",
  L: "#....#....#....#....#....#....#####",
  M: "#...###.###.#.##.#.##...##...##...#",
  N: "#...##...###..##.#.##..###...##...#",
  O: ".###.#...##...##...##...##...#.###.",
  P: "####.#...##...#####.#....#....#....",
  Q: ".###.#...##...##...##.#.##..#..##.#",
  R: "####.#...##...#####.#.#..#..#.#...#",
  S: ".#####....#.....###.....#....#####.",
  T: "#####..#....#....#....#....#....#..",
  U: "#...##...##...##...##...##...#.###.",
  V: "#...##...##...##...##...#.#.#...#..",
  W: "#...##...##...##.#.##.#.##.#.#.#.#.",
  X: "#...##...#.#.#...#...#.#.#...##...#",
  Y: "#...##...#.#.#...#....#....#....#..",
  Z: "#####....#...#...#...#...#....#####",
};

export const BOARD_PAD = 2;

/** Grid size for the given words, one word per line (so the server can reserve the space). */
export function boardSize(words: readonly string[]): { cols: number; rows: number } {
  const lines = words.length ? words : [""];
  return {
    cols: Math.max(1, ...lines.map((w) => w.length * 6 - 1)) + BOARD_PAD * 2,
    rows: lines.length * 7 + (lines.length - 1) * 2 + BOARD_PAD * 2,
  };
}

/** Split a camel-cased name into one word per line ("CompareComponents" → two lines). */
export function wordmarkLines(name: string): string[] {
  return name
    .split(/(?<=[a-z])(?=[A-Z])|\s+/)
    .map((w) => w.replace(/[^A-Za-z]/g, ""))
    .filter(Boolean);
}

export type SwitchboardCleanup = () => void;

export function mountSwitchboard(
  canvas: HTMLCanvasElement,
  words: readonly string[],
  onFlips?: (total: number) => void,
): SwitchboardCleanup {
  const maybeCtx = canvas.getContext("2d");
  if (!maybeCtx) return () => {};
  const ctx: CanvasRenderingContext2D = maybeCtx;
  const { cols, rows } = boardSize(words);
  const n = cols * rows;
  const base = new Uint8Array(n);
  words.forEach((word, line) => {
    const w = word.length * 6 - 1;
    const x0 = BOARD_PAD + Math.floor((cols - BOARD_PAD * 2 - w) / 2);
    const y0 = BOARD_PAD + line * 9;
    [...word.toUpperCase()].forEach((ch, k) => {
      const g = GLYPHS[ch];
      if (!g) return;
      for (let i = 0; i < 35; i++) {
        if (g[i] === "#") base[(y0 + Math.floor(i / 5)) * cols + x0 + k * 6 + (i % 5)] = 1;
      }
    });
  });

  const still = reducedMotion();
  const pos = new Float32Array(n);
  const bootAt = new Float64Array(n).fill(Number.POSITIVE_INFINITY);
  const flipFrom = new Float64Array(n);
  const flipTo = new Float64Array(n);
  let booted = false;
  let disposed = false;
  let flips = 0;
  let raf = 0;
  let last = 0;
  let dpr = 1;
  let pitch = 0;
  let pal = { off: "", on: "", knobOff: "", knobOn: "" };

  const target = (i: number, now: number): number => {
    const lit = base[i] === 1 && now >= (bootAt[i] ?? Number.POSITIVE_INFINITY);
    const flipped = now >= (flipFrom[i] ?? 0) && now < (flipTo[i] ?? 0);
    return lit !== flipped ? 1 : 0;
  };

  const colors = () => {
    const light = isLight();
    pal = {
      off: rgbCss(tokenRgb(light ? "--surface-2" : "--surface")),
      on: rgbCss(tokenRgb("--accent")),
      knobOff: rgbCss(tokenRgb("--fg-subtle"), light ? 0.28 : 0.24),
      knobOn: rgbCss(tokenRgb("--accent-fg")),
    };
  };

  // Settled switches are batched into four paths (off/on tracks and knobs); moving ones are drawn
  // one by one with blended colours.
  const draw = () => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!pitch) return;
    const tiny = pitch < 10;
    const tw = pitch * (tiny ? 0.78 : 0.8);
    const th = tiny ? tw : pitch * 0.46;
    const r = tiny ? tw * 0.22 : th / 2;
    const kr = th * 0.36;
    const paths = {
      off: new Path2D(),
      on: new Path2D(),
      knobOff: new Path2D(),
      knobOn: new Path2D(),
    };
    const moving: number[] = [];
    for (let i = 0; i < n; i++) {
      const p = pos[i] ?? 0;
      if (p > 0.02 && p < 0.98) {
        moving.push(i);
        continue;
      }
      const x = (i % cols) * pitch + (pitch - tw) / 2;
      const y = Math.floor(i / cols) * pitch + (pitch - th) / 2;
      const on = p >= 0.98;
      (on ? paths.on : paths.off).roundRect(x, y, tw, th, r);
      if (!tiny) {
        const kx = on ? x + tw - th / 2 : x + th / 2;
        const k = on ? paths.knobOn : paths.knobOff;
        k.moveTo(kx + kr, y + th / 2);
        k.arc(kx, y + th / 2, kr, 0, Math.PI * 2);
      }
    }
    ctx.fillStyle = pal.off;
    ctx.fill(paths.off);
    ctx.fillStyle = pal.on;
    ctx.fill(paths.on);
    ctx.fillStyle = pal.knobOff;
    ctx.fill(paths.knobOff);
    ctx.fillStyle = pal.knobOn;
    ctx.fill(paths.knobOn);
    for (const i of moving) {
      const p = pos[i] ?? 0;
      const x = (i % cols) * pitch + (pitch - tw) / 2;
      const y = Math.floor(i / cols) * pitch + (pitch - th) / 2;
      ctx.beginPath();
      ctx.roundRect(x, y, tw, th, r);
      ctx.fillStyle = pal.off;
      ctx.globalAlpha = 1;
      ctx.fill();
      ctx.fillStyle = pal.on;
      ctx.globalAlpha = p;
      ctx.fill();
      ctx.globalAlpha = 1;
      if (!tiny) {
        const kx = x + th / 2 + p * (tw - th);
        ctx.beginPath();
        ctx.arc(kx, y + th / 2, kr, 0, Math.PI * 2);
        ctx.fillStyle = pal.knobOff;
        ctx.fill();
        ctx.fillStyle = pal.knobOn;
        ctx.globalAlpha = p;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  };

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    pitch = w / cols;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(pitch * rows * dpr);
    draw();
  };

  const frame = (now: number) => {
    if (disposed) return;
    const k = Math.min(1, ((now - last) / 1000) * 16);
    last = now;
    let busy = false;
    for (let i = 0; i < n; i++) {
      const t = target(i, now);
      const d = t - (pos[i] ?? 0);
      if (Math.abs(d) > 0.004) {
        pos[i] = (pos[i] ?? 0) + d * k;
        busy = true;
      } else pos[i] = t;
      if (now < (flipTo[i] ?? 0) || (base[i] && now < (bootAt[i] ?? 0))) busy = true;
    }
    draw();
    raf = busy ? requestAnimationFrame(frame) : 0;
  };

  const wake = () => {
    if (disposed) return;
    if (flips) onFlips?.(flips);
    if (still) {
      const now = performance.now();
      for (let i = 0; i < n; i++) pos[i] = target(i, now);
      draw();
      return;
    }
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };

  const cellAt = (e: PointerEvent): readonly [number, number] => {
    const rect = canvas.getBoundingClientRect();
    return [(e.clientX - rect.left) / pitch, (e.clientY - rect.top) / pitch];
  };

  // A sweep flips the switches near the pointer; each springs back after a beat.
  const onMove = (e: PointerEvent) => {
    if (!booted || !pitch) return;
    const [cx, cy] = cellAt(e);
    const now = performance.now();
    const R = 1.7;
    for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(rows - 1, Math.ceil(cy + R)); y++) {
      for (
        let x = Math.max(0, Math.floor(cx - R));
        x <= Math.min(cols - 1, Math.ceil(cx + R));
        x++
      ) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d > R) continue;
        const i = y * cols + x;
        if (now >= (flipTo[i] ?? 0)) {
          flipFrom[i] = now + d * 25;
          flips++;
        }
        flipTo[i] = Math.max(flipTo[i] ?? 0, now + 650 + d * 90);
      }
    }
    wake();
  };

  // A press sends a ring of flips outward across the whole board.
  const onDown = (e: PointerEvent) => {
    if (!booted || !pitch) return;
    const [cx, cy] = cellAt(e);
    const now = performance.now();
    for (let i = 0; i < n; i++) {
      const d = Math.hypot((i % cols) + 0.5 - cx, Math.floor(i / cols) + 0.5 - cy);
      const from = now + d * 22;
      flipFrom[i] = from;
      flipTo[i] = from + 260;
    }
    flips += n;
    wake();
  };

  const recolor = () => {
    if (disposed) return;
    colors();
    draw();
  };

  colors();
  resize();
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerdown", onDown);
  window.addEventListener("cc:theme", recolor);
  window.addEventListener("resize", resize);

  const resizeObserver = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
  resizeObserver?.observe(canvas);

  // The theme can also change without the event (another tab, devtools): watch data-theme.
  const themeObserver =
    typeof MutationObserver === "function" ? new MutationObserver(recolor) : null;
  themeObserver?.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });

  const boot = () => {
    if (booted || disposed) return;
    const now = performance.now();
    for (let i = 0; i < n; i++) {
      if (base[i]) bootAt[i] = still ? 0 : now + (i % cols) * 16 + Math.floor(i / cols) * 10;
    }
    booted = true;
    wake();
  };
  let io: IntersectionObserver | null = null;
  if (typeof IntersectionObserver === "function") {
    io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        io?.disconnect();
        boot();
      },
      { threshold: 0.35 },
    );
    io.observe(canvas);
  } else boot();

  return () => {
    disposed = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    canvas.removeEventListener("pointermove", onMove);
    canvas.removeEventListener("pointerdown", onDown);
    window.removeEventListener("cc:theme", recolor);
    window.removeEventListener("resize", resize);
    resizeObserver?.disconnect();
    themeObserver?.disconnect();
    io?.disconnect();
  };
}
