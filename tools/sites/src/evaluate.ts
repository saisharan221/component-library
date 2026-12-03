/**
 * Measure match quality against human judgments, so the similarity weights are chosen on evidence.
 *
 *   bun run src/evaluate.ts --sheets      blind review sheets (candidates in id order, no scores)
 *   bun run src/evaluate.ts               score weight variants against eval/judgments.json
 *
 * A judgment is the three previews a reviewer would show for a part, picked from the blind sheet.
 * The score is overlap@3: how many of the method's top three are in the reviewer's three (0–3),
 * averaged over parts. Random ranking expects 9 / n for n candidates.
 */
import fs from "node:fs";
import path from "node:path";
import { getPublicConfig } from "@cc/config";
import sharp from "sharp";
import { type Candidate, readCandidates } from "./candidates.ts";
import { imageFile, loadSites } from "./content.ts";
import { cropToBuffer, DEFAULT_WEIGHTS, type Weights } from "./image.ts";
import { partFeatures, rankCandidates, ThumbStore } from "./match.ts";
import { CACHE_DIR, flagValue, hasFlag, SITES_DIR } from "./paths.ts";

const JUDGMENTS = path.join(SITES_DIR, "eval", "judgments.json");

export const VARIANTS: Record<string, Weights> = {
  default: DEFAULT_WEIGHTS,
  "first cut": { theme: 0.3, colour: 0.2, density: 0.25, layout: 0.1, shape: 0.15 },
  equal: { theme: 1, colour: 1, density: 1, layout: 1, shape: 1 },
  "theme only": { theme: 1, colour: 0, density: 0, layout: 0, shape: 0 },
  "colour only": { theme: 0, colour: 1, density: 0, layout: 0, shape: 0 },
  "density only": { theme: 0, colour: 0, density: 1, layout: 0, shape: 0 },
  "layout only": { theme: 0, colour: 0, density: 0, layout: 1, shape: 0 },
  "shape only": { theme: 0, colour: 0, density: 0, layout: 0, shape: 1 },
  "no layout": { theme: 0.35, colour: 0.2, density: 0.3, layout: 0, shape: 0.15 },
  "layout heavy": { theme: 0.2, colour: 0.1, density: 0.2, layout: 0.4, shape: 0.1 },
  "shape heavy": { theme: 0.2, colour: 0.15, density: 0.2, layout: 0.1, shape: 0.35 },
  "shape + colour": { theme: 0.15, colour: 0.3, density: 0.15, layout: 0.05, shape: 0.35 },
};

export function overlapAt3(ranked: readonly string[], judged: readonly string[]): number {
  const top = new Set(ranked.slice(0, 3));
  return judged.filter((id) => top.has(id)).length;
}

async function main() {
  const argv = process.argv.slice(2);
  const { candidates } = readCandidates(
    flagValue(argv, "candidates") ?? path.join(CACHE_DIR, "candidates.json"),
  );
  const thumbs = new ThumbStore(flagValue(argv, "origin") ?? getPublicConfig().PREVIEW_ORIGIN);
  const byType = new Map<string, Candidate[]>();
  for (const c of candidates) byType.set(c.type, [...(byType.get(c.type) ?? []), c]);
  const parts = loadSites().flatMap((site) =>
    site.screens.flatMap((screen) =>
      screen.parts.map((part) => ({
        site,
        screen,
        part,
        id: `${site.slug}/${screen.slug}/${part.slug}`,
      })),
    ),
  );

  if (hasFlag(argv, "sheets")) {
    for (const { site, screen, part, id } of parts) {
      const pool = (byType.get(part.type) ?? []).sort((a, b) => a.id.localeCompare(b.id));
      if (pool.length < 5 || !part.box) continue;
      const tile = 280;
      const crop = await cropToBuffer(imageFile(site.slug, screen.slug, "light"), part.box);
      const items = [
        {
          input: await sharp(crop)
            .resize(tile * 2, tile, { fit: "contain", background: "#ff00ff" })
            .png()
            .toBuffer(),
          left: 0,
          top: 0,
        },
      ];
      for (const [i, c] of pool.entries()) {
        const file = c.thumbLight ? await thumbs.fetch(c.thumbLight) : null;
        if (!file) continue;
        const col = i % 4;
        const row = Math.floor(i / 4) + 1;
        items.push({
          input: await sharp(file)
            .resize(tile, tile - 24, { fit: "contain", background: "#888" })
            .png()
            .toBuffer(),
          left: col * tile,
          top: row * tile + 24,
        });
        items.push({
          input: Buffer.from(
            `<svg width="${tile}" height="24"><rect width="100%" height="100%" fill="#000"/><text x="4" y="17" font-size="14" fill="#fff" font-family="sans-serif">${c.id}</text></svg>`,
          ),
          left: col * tile,
          top: row * tile,
        });
      }
      const out = path.join(CACHE_DIR, "blind", `${id.replaceAll("/", "--")}.png`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      await sharp({
        create: {
          width: tile * 4,
          height: tile * (Math.ceil(pool.length / 4) + 1) + 24,
          channels: 3,
          background: "#222",
        },
      })
        .composite(items)
        .png()
        .toFile(out);
      console.log(out);
    }
    return;
  }

  const judgments = JSON.parse(fs.readFileSync(JUDGMENTS, "utf8")) as Record<string, string[]>;
  const rows: { name: string; mean: number }[] = [];
  const judged = parts.filter((p) => judgments[p.id]);
  const features = new Map<string, Awaited<ReturnType<typeof partFeatures>>>();
  for (const p of judged) features.set(p.id, await partFeatures(p.site, p.screen, p.part));
  for (const [name, weights] of Object.entries(VARIANTS)) {
    let total = 0;
    for (const p of judged) {
      const f = features.get(p.id);
      if (!f) continue;
      const ranked = await rankCandidates(f, byType.get(p.part.type) ?? [], thumbs, weights);
      total += overlapAt3(
        ranked.map((m) => m.id),
        judgments[p.id] ?? [],
      );
    }
    rows.push({ name, mean: total / judged.length });
  }
  const random =
    judged.reduce((s, p) => s + 9 / Math.max(3, (byType.get(p.part.type) ?? []).length), 0) /
    judged.length;
  const alphabetical =
    judged.reduce((s, p) => {
      const ids = (byType.get(p.part.type) ?? []).map((c) => c.id).sort();
      return s + overlapAt3(ids, judgments[p.id] ?? []);
    }, 0) / judged.length;
  console.log(`${judged.length} judged parts; overlap@3 (0–3, higher is better)`);
  console.log(`  random (expected)   ${random.toFixed(2)}`);
  console.log(`  catalog order       ${alphabetical.toFixed(2)}`);
  for (const r of rows.sort((a, b) => b.mean - a.mean)) {
    console.log(`  ${r.name.padEnd(18)}  ${r.mean.toFixed(2)}`);
  }
}

if (import.meta.main) await main();
