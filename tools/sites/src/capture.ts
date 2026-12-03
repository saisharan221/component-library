/**
 * Screenshot public pages for the sites in `content/` and measure each part's box from the DOM.
 *
 *   bun run capture -- --only grafana             capture every screen of one site
 *   bun run capture -- --only grafana --screen explore --variants light,dark
 *   bun run capture -- --only grafana --specs-only   re-measure specs, keep the screenshots
 *
 * Rules this tool enforces, not just documents:
 * - Public pages only: no logins, no cookies carried between pages, a fresh browser context per
 *   variant.
 * - robots.txt is read before the first page of every host; a page disallowed for our token or
 *   for `*` is refused.
 * - Polite: one page at a time, at least 6 seconds between page loads on the same host (longer
 *   if the host asks for a Crawl-delay), and an honest user agent that names us.
 * - No bot-challenge bypassing: a challenge, captcha or 4xx/5xx page stops that site.
 *
 * On the light desktop variant it also reads computed styles of the visible interface (type
 * sizes, spacing, radii, colours, control heights) into `screen.specs`; see specs.ts.
 */
import fs from "node:fs";
import type { PartBox, ScreenSpecs, ScreenVariant } from "@cc/core/sites";
import { normalizeBox } from "@cc/core/sites";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright";
import sharp from "sharp";
import {
  type CaptureConfig,
  type CaptureStep,
  imageFile,
  loadSites,
  type Screen,
  type Site,
  saveSite,
  siteDir,
} from "./content.ts";
import { flagValue, onlyList } from "./paths.ts";
import { allowedForCapture, crawlDelayFor, parseRobots, type RobotsGroup } from "./robots.ts";
import { collectStyleSamples, summarizeSamples } from "./specs.ts";

export const AGENT_TOKEN = "KesaiSites";
const USER_AGENT = `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 ${AGENT_TOKEN}/1.0 (+https://kesai.dev/sites)`;
const MIN_HOST_GAP_MS = 6000;
const PHONE = { width: 390, height: 844 } as const;
/** Desktop screenshots are stored at 1.5× so text stays crisp on high-density screens. */
const DESKTOP_SCALE = 1.5;
const WEBP = { quality: 70, effort: 6 } as const;

export class CaptureRefused extends Error {}

const CHALLENGE_TITLE =
  /just a moment|attention required|access denied|verify you are (a )?human|are you a robot|captcha|security check/i;
const CHALLENGE_FRAME = /challenges\.cloudflare\.com|hcaptcha\.com|recaptcha|perimeterx|datadome/i;

/** True for interstitials we must not get past: Cloudflare, captchas, bot walls. */
export function looksLikeChallenge(title: string, frameUrls: readonly string[]): boolean {
  return CHALLENGE_TITLE.test(title) || frameUrls.some((u) => CHALLENGE_FRAME.test(u));
}

// ---------------------------------------------------------------------------------------------
// Politeness: robots.txt per host and a minimum gap between page loads on the same host.

const robotsCache = new Map<string, RobotsGroup[]>();
const lastLoad = new Map<string, number>();

async function robotsFor(origin: string): Promise<RobotsGroup[]> {
  const cached = robotsCache.get(origin);
  if (cached) return cached;
  const res = await fetch(`${origin}/robots.txt`, {
    headers: { "user-agent": USER_AGENT },
    redirect: "follow",
  });
  // 4xx: no rules (allowed). 5xx or network error: assume disallowed, per RFC 9309.
  if (res.status >= 500) throw new CaptureRefused(`${origin}/robots.txt returned ${res.status}`);
  const text = res.ok ? await res.text() : "";
  // Some hosts answer robots.txt with an HTML page; that carries no rules.
  const groups = /^\s*</.test(text) ? [] : parseRobots(text);
  robotsCache.set(origin, groups);
  return groups;
}

async function politeGoto(page: Page, url: string): Promise<void> {
  const { origin } = new URL(url);
  const groups = await robotsFor(origin);
  if (!allowedForCapture(groups, AGENT_TOKEN, url)) {
    throw new CaptureRefused(`robots.txt disallows ${url}`);
  }
  const gap = Math.max(MIN_HOST_GAP_MS, (crawlDelayFor(groups, AGENT_TOKEN) ?? 0) * 1000);
  const wait = (lastLoad.get(origin) ?? 0) + gap - Date.now();
  if (wait > 0) await page.waitForTimeout(wait);
  lastLoad.set(origin, Date.now());
  const response = await page.goto(url, { waitUntil: "load", timeout: 60_000 });
  const status = response?.status() ?? 0;
  if (status >= 400) throw new CaptureRefused(`${url} returned HTTP ${status}`);
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
  const frames = page.frames().map((f) => f.url());
  if (looksLikeChallenge(await page.title(), frames)) {
    throw new CaptureRefused(`${url} answered with a bot challenge; not bypassing it`);
  }
}

// ---------------------------------------------------------------------------------------------
// One screenshot

async function runStep(page: Page, step: CaptureStep): Promise<void> {
  const timeout = 15_000;
  switch (step.do) {
    case "click":
      await page.locator(step.selector).first().click({ timeout });
      break;
    case "hover":
      await page.locator(step.selector).first().hover({ timeout });
      break;
    case "focus":
      await page.locator(step.selector).first().focus({ timeout });
      break;
    case "fill":
      await page.locator(step.selector).first().fill(step.text, { timeout });
      break;
    case "press":
      await page.keyboard.press(step.key);
      break;
    case "wait":
      await page.waitForTimeout(step.ms);
      break;
    case "waitFor":
      await page.locator(step.selector).first().waitFor({ state: "visible", timeout });
      break;
    case "scroll":
      await page.evaluate((y) => window.scrollTo(0, y), step.y);
      break;
  }
}

/** A still frame: no running animations, transitions or blinking carets in the screenshot. */
const FREEZE_CSS =
  "*,*::before,*::after{animation-play-state:paused!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}";

/**
 * Hide and blur through the CSSOM (allowed under a strict style-src CSP, unlike a <style> tag);
 * the freeze stylesheet is best effort on top of reduced motion and Playwright's own freezing.
 */
async function prepare(page: Page, config: CaptureConfig): Promise<void> {
  await page.addStyleTag({ content: FREEZE_CSS }).catch(() => {});
  await page.evaluate(
    ({ hide, redact }) => {
      for (const sel of hide) {
        for (const el of document.querySelectorAll<HTMLElement>(sel)) {
          el.style.setProperty("display", "none", "important");
        }
      }
      for (const sel of redact) {
        for (const el of document.querySelectorAll<HTMLElement>(sel)) {
          el.style.setProperty("filter", "blur(7px)", "important");
        }
      }
      for (const animation of document.getAnimations()) animation.pause();
    },
    { hide: config.hide, redact: config.redact },
  );
}

async function measure(page: Page, selector: string, pad: number): Promise<PartBox | null> {
  const locator = page.locator(selector).first();
  if (!(await locator.isVisible().catch(() => false))) return null;
  const rect = await locator.boundingBox();
  if (!rect) return null;
  const vp = page.viewportSize();
  if (!vp) return null;
  const left = Math.max(0, rect.x - pad);
  const top = Math.max(0, rect.y - pad);
  const right = Math.min(vp.width, rect.x + rect.width + pad);
  const bottom = Math.min(vp.height, rect.y + rect.height + pad);
  if (right - left < 4 || bottom - top < 4) return null;
  return normalizeBox({
    x: left / vp.width,
    y: top / vp.height,
    w: (right - left) / vp.width,
    h: (bottom - top) / vp.height,
  });
}

interface Shot {
  width: number;
  height: number;
  boxes: Map<string, PartBox | null>;
  /** Measured on the light desktop variant only. */
  specs?: ScreenSpecs;
}

async function shoot(
  browser: Browser,
  site: Site,
  screen: Screen,
  variant: ScreenVariant,
  options: { specsOnly?: boolean } = {},
): Promise<Shot> {
  const config = screen.capture;
  const phone = variant === "phone";
  const viewport = phone ? PHONE : config.viewport;
  const url = variant === "dark" && typeof config.dark === "object" ? config.dark.url : screen.url;
  const context: BrowserContext = await browser.newContext({
    viewport,
    deviceScaleFactor: phone ? 2 : DESKTOP_SCALE,
    isMobile: phone,
    hasTouch: phone,
    colorScheme: variant === "dark" ? "dark" : "light",
    reducedMotion: "reduce",
    userAgent: USER_AGENT,
    locale: "en-GB",
    timezoneId: "UTC",
    serviceWorkers: "block",
    javaScriptEnabled: true,
  });
  try {
    const page = await context.newPage();
    await politeGoto(page, url);
    if (config.waitFor) {
      await page.locator(config.waitFor).first().waitFor({ state: "visible", timeout: 30_000 });
    }
    // Hide banners first so steps click the real page, then again in case steps re-render.
    await prepare(page, config);
    for (const step of config.steps) await runStep(page, step);
    await prepare(page, config);
    await page.evaluate(() => document.fonts?.ready);
    await page.waitForTimeout(config.settleMs);

    // Computed styles of what is on screen, read once on the light desktop page (read-only).
    const specs =
      variant === "light" ? summarizeSamples(await page.evaluate(collectStyleSamples)) : undefined;
    if (options.specsOnly) {
      console.log(`[capture] ${site.slug}/${screen.slug}: specs measured, screenshot kept`);
      return { width: viewport.width, height: viewport.height, boxes: new Map(), specs };
    }

    const boxes = new Map<string, PartBox | null>();
    for (const part of screen.parts) {
      const selector = phone ? part.phoneSelector : part.selector;
      if (selector) boxes.set(part.slug, await measure(page, selector, part.pad));
    }
    const png = await page.screenshot({ type: "png", animations: "disabled", caret: "hide" });
    const out = imageFile(site.slug, screen.slug, variant);
    const info = await sharp(png).webp(WEBP).toFile(out);
    console.log(
      `[capture] ${site.slug}/${screen.slug} ${variant}: ${info.width}×${info.height}, ${(info.size / 1024).toFixed(0)} KB`,
    );
    return { width: viewport.width, height: viewport.height, boxes, specs };
  } finally {
    await context.close();
  }
}

/** Mean grey-level difference between the light and dark captures, 0–1. */
export async function lookDifference(a: string | Buffer, b: string | Buffer): Promise<number> {
  const grey = (input: string | Buffer) =>
    sharp(input).resize(64, 40, { fit: "fill" }).greyscale().raw().toBuffer();
  const [x, y] = await Promise.all([grey(a), grey(b)]);
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += Math.abs((x[i] ?? 0) - (y[i] ?? 0));
  return sum / x.length / 255;
}

async function sameLook(site: string, screen: string): Promise<boolean> {
  const light = imageFile(site, screen, "light");
  const dark = imageFile(site, screen, "dark");
  if (!fs.existsSync(light) || !fs.existsSync(dark)) return false;
  return (await lookDifference(light, dark)) < 0.04;
}

function boxesDiffer(a: PartBox, b: PartBox): boolean {
  return (
    Math.abs(a.x - b.x) > 0.01 ||
    Math.abs(a.y - b.y) > 0.01 ||
    Math.abs(a.w - b.w) > 0.01 ||
    Math.abs(a.h - b.h) > 0.01
  );
}

export async function captureSite(
  browser: Browser,
  site: Site,
  options: { screen?: string; variants?: ScreenVariant[]; specsOnly?: boolean } = {},
): Promise<Site> {
  fs.mkdirSync(siteDir(site.slug), { recursive: true });
  const screens: Screen[] = [];
  for (const screen of site.screens) {
    if (options.screen && screen.slug !== options.screen) {
      screens.push(screen);
      continue;
    }
    if (options.specsOnly) {
      // Re-measure styles on the same page and steps; screenshots, boxes and dates stay as reviewed.
      const shot = await shoot(browser, site, screen, "light", { specsOnly: true });
      screens.push(shot.specs ? { ...screen, specs: shot.specs } : screen);
      continue;
    }
    const wanted: ScreenVariant[] = ["light"];
    if (screen.capture.dark) wanted.push("dark");
    if (screen.capture.phone) wanted.push("phone");
    const variants = options.variants
      ? wanted.filter((v) => options.variants?.includes(v))
      : wanted;
    const next: Screen = { ...screen, parts: screen.parts.map((p) => ({ ...p })) };
    const done = new Set(screen.variants);
    for (const variant of variants) {
      const shot = await shoot(browser, site, screen, variant);
      if (variant === "dark" && (await sameLook(site.slug, screen.slug))) {
        // The site ignored the dark preference: a "dark" copy of the light page is not a variant.
        fs.rmSync(imageFile(site.slug, screen.slug, "dark"), { force: true });
        done.delete("dark");
        console.warn(`[capture] ${site.slug}/${screen.slug}: no dark theme served; dark dropped`);
        continue;
      }
      done.add(variant);
      if (shot.specs) next.specs = shot.specs;
      if (variant === "phone") {
        next.phoneWidth = shot.width;
        next.phoneHeight = shot.height;
      } else {
        next.width = shot.width;
        next.height = shot.height;
      }
      for (const part of next.parts) {
        if (!shot.boxes.has(part.slug)) continue;
        const box = shot.boxes.get(part.slug) ?? undefined;
        if (variant === "phone") {
          part.boxPhone = box;
        } else if (variant === "light") {
          if (!box)
            console.warn(`[capture] ${screen.slug}/${part.slug}: "${part.selector}" not found`);
          part.box = box;
        } else if (box && part.box && boxesDiffer(box, part.box)) {
          console.warn(`[capture] ${screen.slug}/${part.slug}: dark layout differs from light`);
        }
      }
    }
    next.variants = (["light", "dark", "phone"] as const).filter((v) => done.has(v));
    next.capturedAt = new Date().toISOString();
    screens.push(next);
  }
  return { ...site, screens };
}

async function main() {
  const argv = process.argv.slice(2);
  const only = onlyList(argv);
  if (!only.length)
    throw new Error("Pass --only <site,...>: capture is deliberate, one site at a time");
  const screen = flagValue(argv, "screen");
  const variants = flagValue(argv, "variants")?.split(",") as ScreenVariant[] | undefined;
  const specsOnly = argv.includes("--specs-only");
  const sites = loadSites(undefined, only);
  const browser = await chromium.launch();
  let failed = 0;
  try {
    for (const site of sites) {
      try {
        const captured = await captureSite(browser, site, { screen, variants, specsOnly });
        saveSite(captured);
      } catch (error) {
        failed++;
        console.error(`[capture] ${site.slug}: ${error instanceof Error ? error.message : error}`);
      }
    }
  } finally {
    await browser.close();
  }
  if (failed) process.exit(1);
}

if (import.meta.main) {
  try {
    await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
