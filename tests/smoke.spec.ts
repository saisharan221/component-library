import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const root = path.resolve(import.meta.dirname, "..");
const libraries = JSON.parse(fs.readFileSync(path.join(root, "packages/registry/data/libraries.json"), "utf8"));
const compare = JSON.parse(fs.readFileSync(path.join(root, "packages/registry/data/compare.json"), "utf8"));
const liveFrames = (page: Page) => page.locator("iframe[src]").count();

test.describe("landing", () => {
  test("renders the hero, real numbers and a reactive floating tile", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("compared side by side");
    await expect(page.locator('[data-stat="Libraries indexed"] [data-value]')).toHaveAttribute("data-value", String(libraries.length));
    await expect(page.locator('[data-stat="Compare pages"] [data-value]')).toHaveAttribute("data-value", String(compare.sets.length));
    const tile = page.locator('[data-tile="date"]').first();
    await expect(tile).toHaveAttribute("data-state", "idle");
    await tile.hover();
    await expect(tile).toHaveAttribute("data-state", "active");
  });

  test("stage Open all brings at least 3 date pickers live", async ({ page }) => {
    await page.goto("/");
    const open = page.locator("[data-open-all]").first();
    await open.scrollIntoViewIfNeeded();
    await open.click();
    await expect.poll(() => liveFrames(page), { timeout: 15_000 }).toBeGreaterThanOrEqual(3);
    expect(await liveFrames(page)).toBeLessThanOrEqual(4);
    await expect(open).toHaveAttribute("aria-pressed", "true");
  });
});

test.describe("compare/date-picker", () => {
  test("facts and install commands are in the server HTML", async ({ request }) => {
    const html = await (await request.get("/compare/date-picker")).text();
    const set = compare.sets.find((s: { type: string }) => s.type === "date-picker");
    expect(set.entries.length).toBeGreaterThanOrEqual(8);
    expect(set.adapters.length).toBeGreaterThanOrEqual(3);
    expect((html.match(/npx shadcn@latest add|npm i /g) ?? []).length).toBeGreaterThanOrEqual(8);
    expect(html).toContain("About this comparison");
  });

  test("Desktop/Phone, preview mode, filters and the live budget", async ({ page }) => {
    await page.goto("/compare/date-picker");
    const firstTile = page.locator("[data-entry]").first();
    await firstTile.hover();
    await expect(firstTile).toContainText("768px");
    await page.getByRole("radio", { name: "Phone" }).first().click();
    await expect(page).toHaveURL(/view=phone/);
    await firstTile.hover();
    await expect(firstTile).toContainText("390px");
    await page.getByRole("button", { name: /^View/ }).click();
    await page.getByRole("radio", { name: /Previews in light mode/ }).click();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/mode=light/);
    await expect.poll(async () => (await page.locator("iframe[src]").first().getAttribute("src")) ?? "").toContain("mode=light");
    const all = await page.locator("[data-entry]").count();
    await page.getByRole("button", { name: /^npm package/ }).click();
    const npm = await page.locator("[data-entry]").count();
    expect(npm).toBeGreaterThan(0);
    expect(npm).toBeLessThan(all);
    await page.getByRole("button", { name: /^All/ }).click();
    for (let y = 0; y < 6000; y += 700) {
      await page.mouse.wheel(0, 700);
      await page.waitForTimeout(250);
      expect(await liveFrames(page)).toBeLessThanOrEqual(4);
    }
  });

  test("Open all opens at least 3 visible previews", async ({ page }) => {
    await page.goto("/compare/date-picker");
    await page.locator("[data-open-all]").first().click();
    await expect.poll(() => liveFrames(page), { timeout: 15_000 }).toBeGreaterThanOrEqual(3);
    expect(await liveFrames(page)).toBeLessThanOrEqual(4);
  });

  test("shortlist URL round-trips", async ({ page, context }) => {
    await page.goto("/compare/date-picker");
    const tile = page.locator("[data-entry]").first();
    const id = await tile.getAttribute("data-entry");
    await tile.getByRole("button", { name: /^Shortlist / }).click();
    await expect(page).toHaveURL(new RegExp(`pick=${encodeURIComponent(id!).replace(/%/g, "%")}`));
    const shared = page.url();
    const fresh = await context.browser()!.newContext();
    const other = await fresh.newPage();
    await other.goto(shared);
    await expect(other.locator(`[data-entry="${id}"]`).getByRole("button", { name: /Remove .* from shortlist/ })).toHaveAttribute("aria-pressed", "true");
    await other.getByRole("button", { name: /^View/ }).click();
    await other.getByRole("dialog", { name: "View settings" }).getByText("Shortlist only").click();
    await expect(other.locator("[data-entry]")).toHaveCount(1);
    await fresh.close();
  });

  test("keyboard: tiles are focusable, Esc closes all", async ({ page }) => {
    await page.goto("/compare/date-picker");
    const tile = page.locator("[data-entry]").first();
    await tile.focus();
    await expect(tile).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("[data-entry]").nth(1)).toBeFocused();
    await page.locator("[data-open-all]").first().click();
    await expect(page.locator("[data-open-all]").first()).toHaveAttribute("aria-pressed", "true");
    await page.locator("[data-entry]").first().focus();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-open-all]").first()).toHaveAttribute("aria-pressed", "false");
  });
});

test("/libraries filters sync to the URL", async ({ page }) => {
  await page.goto("/libraries");
  await expect(page.locator("[data-lib]")).toHaveCount(libraries.length);
  const before = Number(await page.locator("#lib-count").textContent());
  await page.locator('input[data-filter="adapter"][value="npm"]').check();
  await expect(page).toHaveURL(/adapter=npm/);
  const after = Number(await page.locator("#lib-count").textContent());
  expect(after).toBeGreaterThan(0);
  expect(after).toBeLessThan(before);
  await page.reload();
  await expect(page.locator('input[data-filter="adapter"][value="npm"]')).toBeChecked();
});

test("library and component pages; copied code starts with the credit header", async ({ page }) => {
  await page.goto("/libraries/magicui");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Magic UI");
  await page.locator('a[href^="/c/magicui/"]').first().click();
  await expect(page).toHaveURL(/\/c\/magicui\//);
  await page.getByRole("button", { name: "More copy options" }).click();
  await page.getByRole("menuitem", { name: "Copy code" }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText()), { timeout: 10_000 }).toMatch(/^\/\*\n \* .+ from Magic UI/);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("Licence: MIT");
});

test("⌘K finds date picker, Aceternity and MUI", async ({ page }) => {
  await page.goto("/compare");
  for (const [q, expected] of [["date picker", /Date picker/i], ["Aceternity", /Aceternity/], ["MUI", /MUI/]] as const) {
    await page.keyboard.press("ControlOrMeta+k");
    const input = page.getByRole("combobox");
    await expect(input).toBeVisible();
    await input.fill(q);
    await expect(page.getByRole("option").first()).toContainText(expected, { timeout: 10_000 });
    await page.keyboard.press("Escape");
  }
});

test("blog list and a post", async ({ page }) => {
  await page.goto("/blog");
  const first = page.locator('a[href^="/blog/"]').filter({ hasNot: page.locator('[href="/blog/rss.xml"]') }).first();
  await first.click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const ld = await page.locator('script[type="application/ld+json"]').evaluateAll((els) => els.map((e) => e.textContent ?? ""));
  expect(ld.some((t) => t.includes('"BlogPosting"'))).toBe(true);
  expect(await page.locator('meta[name="robots"]').count()).toBe(0);
});

test("404", async ({ page }) => {
  const res = await page.goto("/this-page-does-not-exist");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nothing here");
});
