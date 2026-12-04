// Render a page in Chromium at each viewport × theme and run Kesai's audit script on it.
// This is what an agent does in its own browser; here it powers the CLI, calibration and benchmark.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { AUDIT_SCRIPT } from "../../../apps/mcp/src/design/audit.ts";

export const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  tablet: { width: 820, height: 1180 },
  phone: { width: 390, height: 844 },
} as const;
export type ViewportName = keyof typeof VIEWPORTS;
export type Theme = "light" | "dark";

export interface Capture {
  viewport: ViewportName;
  theme: Theme;
  audit: string;
  /** Console errors and uncaught exceptions seen while loading this viewport. */
  console: string[];
  screenshot?: string;
}

export function toUrl(target: string): string {
  return /^https?:\/\//.test(target) ? target : pathToFileURL(resolve(target)).toString();
}

export async function capture(
  target: string,
  opts: {
    viewports?: ViewportName[];
    themes?: Theme[];
    screenshotDir?: string;
    name?: string;
  } = {},
): Promise<Capture[]> {
  const viewports = opts.viewports ?? ["desktop", "tablet", "phone"];
  const themes = opts.themes ?? ["light"];
  const browser = await chromium.launch();
  const out: Capture[] = [];
  try {
    for (const viewport of viewports) {
      for (const theme of themes) {
        const page = await browser.newPage({ viewport: VIEWPORTS[viewport], colorScheme: theme });
        const errors: string[] = [];
        page.on("console", (m) => {
          if (m.type() === "error") errors.push(m.text());
        });
        page.on("pageerror", (e) => errors.push(String(e)));
        await page.goto(toUrl(target), { waitUntil: "networkidle" });
        const audit = (await page.evaluate(AUDIT_SCRIPT)) as string;
        let screenshot: string | undefined;
        if (opts.screenshotDir) {
          screenshot = resolve(
            opts.screenshotDir,
            `${opts.name ?? "page"}.${viewport}.${theme}.png`,
          );
          await page.screenshot({ path: screenshot, fullPage: false });
        }
        out.push({ viewport, theme, audit, console: errors, screenshot });
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
  return out;
}
