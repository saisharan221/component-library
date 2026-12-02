// Card thumbnails: the gate's thumbnails keep the preview's geometry (the compare stage overlays
// them on the live iframe), so small components sit in a band of empty background. Cards crop to
// the content (sharp.trim against the background) and pad it into a 16:10 frame.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const W = 1280;
const H = 800;

export async function makeCard(src, out) {
  if (typeof src === "string" && !fs.existsSync(src)) return false;
  const base = sharp(src);
  const { data: corner } = await base
    .clone()
    .extract({ left: 0, top: 0, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const background = { r: corner[0], g: corner[1], b: corner[2], alpha: 1 };
  let trimmed;
  try {
    trimmed = await base
      .clone()
      .trim({ background, threshold: 18 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    trimmed = await base.clone().toBuffer({ resolveWithObject: true });
  }
  const { width = W, height = H } = trimmed.info;
  // Leave air around the content; cap upscaling at 1.5x so small controls stay crisp on HiDPI screens.
  const scale = Math.min(1.5, (W * 0.86) / width, (H * 0.8) / height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const content = await sharp(trimmed.data)
    .resize(w, h, { kernel: sharp.kernel.lanczos3 })
    .toBuffer();
  await sharp({ create: { width: W, height: H, channels: 4, background } })
    .composite([{ input: content, left: Math.round((W - w) / 2), top: Math.round((H - h) / 2) }])
    .webp({ quality: 88, smartSubsample: true })
    .toFile(out);
  return true;
}

/** Make cards for every thumbnail under dist that lacks one. Returns the number created. */
export async function makeAllCards(distDir) {
  let made = 0;
  for (const lib of fs.readdirSync(distDir)) {
    const dir = path.join(distDir, lib, "thumbs");
    if (!fs.existsSync(dir)) continue;
    let files = [];
    try {
      files = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const f of files) {
      const m = f.match(/^(.*)-(light|dark)\.webp$/);
      if (!m || f.includes("-card-")) continue;
      const out = path.join(dir, `${m[1]}-card-${m[2]}.webp`);
      if (
        !process.argv.includes("--force") &&
        fs.existsSync(out) &&
        fs.statSync(out).mtimeMs >= fs.statSync(path.join(dir, f)).mtimeMs
      )
        continue;
      try {
        if (await makeCard(path.join(dir, f), out)) made++;
      } catch {
        // The folder can be rebuilt while we run (another builder owns it); the next pass catches up.
      }
    }
  }
  return made;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dist = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../dist");
  console.log(`cards made: ${await makeAllCards(dist)}`);
}
