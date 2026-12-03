/**
 * Labelling helper: open one public page under the same rules as capture (robots.txt, polite
 * gap, no challenge bypass), save a screenshot to `.cache/probe/`, and list the landmarks and
 * labelled controls with a selector for each, so parts can be written as selectors.
 *
 *   bun run src/probe.ts https://play.grafana.org/d/000000012 [--dark] [--phone] [--steps '<json>']
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { AGENT_TOKEN } from "./capture.ts";
import { type CaptureStep, captureStepSchema } from "./content.ts";
import { CACHE_DIR, flagValue, hasFlag } from "./paths.ts";
import { allowedForCapture, parseRobots } from "./robots.ts";

async function main() {
  const argv = process.argv.slice(2);
  const url = argv.find((a) => /^https:\/\//.test(a));
  if (!url) throw new Error("Pass an https:// URL");
  const robots = await fetch(new URL("/robots.txt", url)).then((r) => (r.ok ? r.text() : ""));
  if (!allowedForCapture(parseRobots(/^\s*</.test(robots) ? "" : robots), AGENT_TOKEN, url)) {
    throw new Error(`robots.txt disallows ${url}`);
  }
  const steps = captureStepSchema.array().parse(JSON.parse(flagValue(argv, "steps") ?? "[]"));
  const phone = hasFlag(argv, "phone");
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: phone,
    colorScheme: hasFlag(argv, "dark") ? "dark" : "light",
    userAgent: `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 ${AGENT_TOKEN}/1.0 (+https://kesai.dev/sites)`,
    locale: "en-GB",
    timezoneId: "UTC",
  });
  const page = await context.newPage();
  const res = await page.goto(url, { waitUntil: "load", timeout: 60_000 });
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
  for (const step of steps as CaptureStep[]) {
    if (step.do === "click") await page.locator(step.selector).first().click();
    if (step.do === "wait") await page.waitForTimeout(step.ms);
    if (step.do === "press") await page.keyboard.press(step.key);
    if (step.do === "hover") await page.locator(step.selector).first().hover();
  }
  await page.waitForTimeout(2500);
  const out = path.join(CACHE_DIR, "probe");
  fs.mkdirSync(out, { recursive: true });
  const file = path.join(out, `${new URL(url).hostname}${phone ? "-phone" : ""}.png`);
  await page.screenshot({ path: file });
  const found = await page.evaluate(() => {
    const pick = (el: Element) => {
      const testid = el.getAttribute("data-testid");
      if (testid) return `[data-testid="${testid}"]`;
      if (el.id && !/\d{3,}/.test(el.id)) return `#${CSS.escape(el.id)}`;
      const label = el.getAttribute("aria-label");
      if (label) return `${el.tagName.toLowerCase()}[aria-label="${label}"]`;
      const cls = [...el.classList].filter((c) => !/\d{3,}|^css-|^_/.test(c)).slice(0, 2);
      return cls.length ? `${el.tagName.toLowerCase()}.${cls.join(".")}` : el.tagName.toLowerCase();
    };
    const sel =
      "header,nav,aside,main,footer,[role=navigation],[role=tablist],[role=table],table,[role=grid],[role=dialog],[role=search],[role=toolbar],[role=menu],button,[role=button],input,select,textarea,[role=combobox],[role=switch],[role=checkbox],[role=tab],[data-testid],[aria-label]";
    return [...document.querySelectorAll(sel)]
      .map((el) => {
        const r = el.getBoundingClientRect();
        return {
          sel: pick(el),
          tag: el.tagName.toLowerCase(),
          role: el.getAttribute("role"),
          text: (el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40),
          box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
        };
      })
      .filter(
        ({ box: [x = 0, y = 0, w = 0, h = 0] }) =>
          w > 8 && h > 8 && y < innerHeight && x < innerWidth,
      )
      .slice(0, 400);
  });
  const anchor = flagValue(argv, "ancestors");
  if (anchor) {
    const chain = await page.evaluate((sels) => {
      const out: string[] = [];
      for (const sel of sels.split(" || ")) {
        out.push(`--- ${sel}`);
        let depth = 0;
        for (
          let el = document.querySelector(sel);
          el && el !== document.body && depth++ < 6;
          el = el.parentElement
        ) {
          const r = el.getBoundingClientRect();
          const cls = [...el.classList].slice(0, 3).join(".");
          const attrs = [...el.attributes]
            .filter((a) => /^(id|role|aria-|data-)/.test(a.name))
            .map((a) => `${a.name}="${a.value.slice(0, 40)}"`)
            .join(" ");
          out.push(
            `${[r.x, r.y, r.width, r.height].map(Math.round).join(",")}  <${el.tagName.toLowerCase()}${cls ? `.${cls}` : ""}> ${attrs}`,
          );
        }
      }
      return out;
    }, anchor);
    console.log(chain.join("\n"));
  }
  console.log(`HTTP ${res?.status()} · ${await page.title()} · ${file}`);
  for (const f of found) {
    console.log(
      `${f.box.join(",").padEnd(20)} ${f.sel.slice(0, 80).padEnd(80)} ${f.role ?? ""} ${f.text}`,
    );
  }
  await browser.close();
}

await main();
