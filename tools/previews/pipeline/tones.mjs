// Per-item stage tones: the background colour each preview paints (light and dark), read from the
// corner pixel of its thumbnails. The site paints the stage behind a preview in that colour, so a
// thumbnail or live frame blends into its tile instead of sitting as a band.
// Writes dist/<lib>/tones.json: { item: { light: "#rrggbb", dark: "#rrggbb" } }.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const DIST = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../dist");
const hex = (b) => `#${[b[0], b[1], b[2]].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
async function corner(file) {
  if (!fs.existsSync(file)) return null;
  const { data } = await sharp(file)
    .extract({ left: 2, top: 2, width: 1, height: 1 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  return hex(data);
}

const manifest = JSON.parse(fs.readFileSync(path.join(DIST, "manifest.json"), "utf8"));
let n = 0;
for (const [lib, m] of Object.entries(manifest.libraries)) {
  const tones = {};
  for (const [name, it] of Object.entries(m.items)) {
    const [light, dark] = await Promise.all([
      corner(path.join(DIST, it.thumbs.light)),
      corner(path.join(DIST, it.thumbs.dark)),
    ]);
    if (light && dark) {
      tones[name] = { light, dark };
      n++;
    }
  }
  if (Object.keys(tones).length)
    fs.writeFileSync(path.join(DIST, lib, "tones.json"), JSON.stringify(tones));
}
console.log(`tones for ${n} previews`);
