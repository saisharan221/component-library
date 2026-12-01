// Registry data for the pipeline: libraries.json + items/<slug>.json in REGISTRY_DATA_DIR.
// src/build.ts fills that directory from `@cc/db` (app.libraries / app.items) when only
// DATABASE_URL is configured, so this module never touches the database itself.
import fs from "node:fs";
import path from "node:path";

let librariesCache = null;
const itemsCache = new Map();

export function registryDataDir() {
  const dir = process.env.REGISTRY_DATA_DIR;
  if (!dir) {
    throw new Error(
      "REGISTRY_DATA_DIR is not set. Run the pipeline through `bun run build-previews` (it exports " +
        "the registry from DATABASE_URL) or point REGISTRY_DATA_DIR at a registry dump " +
        "(libraries.json + items/<slug>.json).",
    );
  }
  return path.resolve(dir);
}

export function loadLibraries() {
  if (librariesCache) return librariesCache;
  const file = path.join(registryDataDir(), "libraries.json");
  if (!fs.existsSync(file)) throw new Error(`Registry data not found: ${file}`);
  librariesCache = JSON.parse(fs.readFileSync(file, "utf8"));
  return librariesCache;
}

export function loadItems(slug) {
  if (itemsCache.has(slug)) return itemsCache.get(slug);
  const file = path.join(registryDataDir(), "items", `${slug}.json`);
  const items = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
  itemsCache.set(slug, items);
  return items;
}

/** One library by slug; falls back to a bare record when the registry is unavailable. */
export function loadLibrary(slug) {
  try {
    return loadLibraries().find((l) => l.slug === slug) ?? { slug, name: slug };
  } catch {
    return { slug, name: slug };
  }
}
