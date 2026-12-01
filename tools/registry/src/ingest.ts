/**
 * Registry ingest: resolve the curated list + shadcn's registry index, fetch every usable registry
 * index, resolve GitHub repos + licences, classify items, compute ranking scores, and upsert
 * `app.libraries` + `app.items` in Postgres via `@cc/db` (idempotent `ON CONFLICT DO UPDATE`).
 *
 * Usage:
 *   bun run ingest [--dry-run] [--only=slug1,slug2] [--out=<dir>]
 *
 *   --dry-run   Fetch + normalise, print a summary, write nothing to the database.
 *   --only      Restrict to these libraries (slug, slugified name, or namespace).
 *   --out       Also dump libraries.json / items/<slug>.json / taxonomy.json / summary.json there.
 *
 * Every network response is cached under `.cache/registry/`, so a warm rerun takes seconds.
 */
import fs from "node:fs";
import path from "node:path";
import { and, eq, inArray, items, libraries, not, withDbClient } from "@cc/db";
import { chunk, makeLogger, parseArgs, requireDatabaseUrl, writeJson } from "./lib/cli.ts";
import {
  classifyLicenceText,
  licenceClassOf,
  licenceFromSpdx,
  resolveAllowlist,
} from "./lib/licence.ts";
import { get, getJson, gh, isGitHubError, TOOL_ROOT } from "./lib/net.ts";
import { TYPE_LABELS, TYPES } from "./lib/taxonomy.ts";
import { excludedSet } from "./lib/upsert.ts";
import {
  type CuratedEntry,
  type CuratedFile,
  type ExpansionFile,
  guessPricing,
  hostOf,
  type IndexEntry,
  type ItemRecord,
  isIngestable,
  isPreviewable,
  type KnownFile,
  type LibraryRecord,
  matchesOnly,
  normalizeItems,
  registryIndexCandidates,
  repoCandidates,
  slugify,
  toItemRows,
  toLibraryRow,
} from "./normalize.ts";

const args = parseArgs(process.argv.slice(2));
const log = makeLogger("ingest");
const DATA = path.join(TOOL_ROOT, "data");
const readJson = <T>(file: string): T =>
  JSON.parse(fs.readFileSync(path.join(DATA, file), "utf8")) as T;

const curatedFile = readJson<CuratedFile>("curated.json");
const known = readJson<KnownFile>("known.json");
const expansion = fs.existsSync(path.join(DATA, "expansion.json"))
  ? readJson<ExpansionFile>("expansion.json").libraries
  : [];
// Expansion entries (02.2) are treated like curated probes.
const curated: CuratedEntry[] = [
  ...curatedFile.libraries,
  ...expansion.map(({ evidence: _evidence, ...e }) => ({ ...e, expansion: true })),
].filter((c) =>
  matchesOnly(args.only, {
    slug: c.name === "shadcn/ui" ? "shadcn" : slugify(c.namespace ?? c.name),
    name: c.name,
    namespace: c.namespace,
  }),
);

// ---------------------------------------------------------------------------------------------
// 1. The shadcn index
const fullIndex = (await getJson<IndexEntry[]>("https://ui.shadcn.com/r/registries.json")) ?? [];
log(`shadcn index: ${fullIndex.length} registries`);
const indexByNs = new Map(fullIndex.map((r) => [r.name, r]));
const indexByHost = new Map(fullIndex.map((r) => [hostOf(r.homepage), r]));
const index = fullIndex.filter((r) =>
  matchesOnly(args.only, { slug: slugify(r.name), name: r.name, namespace: r.name }),
);

// ---------------------------------------------------------------------------------------------
// 2. Resolve the curated list (02.1)
async function probeRegistry(homepage: string) {
  const base = homepage.replace(/\/$/, "");
  for (const candidate of [
    `${base}/r/registry.json`,
    `${base}/registry.json`,
    `${base}/r/index.json`,
  ]) {
    const json = await getJson<unknown>(candidate);
    const list = Array.isArray(json) ? json : (json as { items?: unknown } | undefined)?.items;
    if (Array.isArray(list)) {
      return {
        urlTemplate: candidate.replace(/(registry|index)\.json$/, "{name}.json"),
        evidence: candidate,
      };
    }
  }
  return undefined;
}

interface ResolvedCurated extends Omit<CuratedEntry, "adapter"> {
  slug: string;
  adapter: LibraryRecord["adapter"] | "registry-probe";
  urlTemplate?: string;
  indexUrl?: string;
}

const resolvedCurated: ResolvedCurated[] = [];
for (const c of curated) {
  const entry: ResolvedCurated = { ...c, slug: slugify(c.namespace ?? c.name) };
  if (c.name === "shadcn/ui") {
    Object.assign(entry, {
      adapter: "registry",
      slug: "shadcn",
      namespace: "@shadcn",
      urlTemplate: "https://ui.shadcn.com/r/styles/new-york-v4/{name}.json",
      indexUrl: "https://ui.shadcn.com/r/index.json",
    });
  } else if (c.adapter === "registry" || c.adapter === "registry-probe") {
    const listed =
      (c.namespace ? indexByNs.get(c.namespace) : undefined) ?? indexByHost.get(hostOf(c.homepage));
    if (listed) {
      entry.adapter = "registry";
      entry.namespace = listed.name;
      entry.urlTemplate = listed.url;
    } else if (c.registryUrl) {
      entry.adapter = "registry";
      entry.urlTemplate = c.registryUrl;
    } else {
      const found = await probeRegistry(c.homepage);
      if (found) {
        entry.adapter = "registry";
        entry.urlTemplate = found.urlTemplate;
        entry.namespace ??= `@${entry.slug}`;
      } else if (c.adapter === "registry-probe") {
        entry.adapter = "pending-source"; // decided after the GitHub lookup below
      }
    }
  }
  resolvedCurated.push(entry);
}
log(`curated: ${resolvedCurated.length} entries resolved`);

// ---------------------------------------------------------------------------------------------
// 3. Build the library list: shadcn index + curated (curated overrides the index record)
const libs = new Map<string, LibraryRecord>();
for (const r of index) {
  const slug = slugify(r.name);
  libs.set(slug, {
    slug,
    name: r.name.replace(/^@/, ""),
    namespace: r.name,
    homepage: r.homepage,
    description: r.description ?? "",
    urlTemplate: r.url,
    adapter: "registry",
    framework: "react",
    featured: false,
    curated: false,
    source: "shadcn-index",
    health: {
      status: r.health?.status ?? "unknown",
      score: r.health?.score ?? null,
      hidden: Boolean(r.health?.hidden),
      checkedAt: r.health?.checkedAt ?? null,
    },
    indexRanking: { score: r.ranking?.score ?? 0, itemCount: r.ranking?.itemCount ?? 0 },
  });
}
for (const c of resolvedCurated) {
  const existing =
    c.slug === "shadcn"
      ? undefined
      : [...libs.values()].find(
          (l) =>
            (c.namespace && l.namespace === c.namespace) ||
            hostOf(l.homepage) === hostOf(c.homepage),
        );
  // Not listed in the (possibly --only-filtered) index: fall back to the full index for health.
  const listed = existing
    ? undefined
    : c.slug === "shadcn"
      ? undefined
      : ((c.namespace ? indexByNs.get(c.namespace) : undefined) ??
        indexByHost.get(hostOf(c.homepage)));
  const slug = existing?.slug ?? c.slug;
  const adapter = c.adapter === "registry-probe" ? "index-only" : c.adapter;
  libs.set(slug, {
    slug,
    namespace: c.namespace ?? existing?.namespace ?? null,
    source: existing ? existing.source : "curated",
    health: existing?.health ?? {
      status: listed?.health?.status ?? (adapter === "registry" ? "unlisted" : "n/a"),
      score: listed?.health?.score ?? null,
      hidden: Boolean(listed?.health?.hidden),
      checkedAt: listed?.health?.checkedAt ?? null,
    },
    indexRanking: existing?.indexRanking ?? {
      score: listed?.ranking?.score ?? 0,
      itemCount: listed?.ranking?.itemCount ?? 0,
    },
    name: c.name,
    homepage: c.homepage,
    urlTemplate: c.urlTemplate ?? existing?.urlTemplate ?? null,
    indexUrl: c.indexUrl,
    adapter,
    framework: c.framework ?? "react",
    featured: Boolean(c.featured),
    curated: true,
    package: c.package,
    repo: c.repo,
    note: c.note,
    expansion: c.expansion || undefined,
    description: existing?.description || c.description || listed?.description || "",
  });
}
log(`libraries: ${libs.size}`);

// ---------------------------------------------------------------------------------------------
// 4. Ingest registry indexes (02.3)
async function fetchRegistryIndex(lib: LibraryRecord) {
  const candidates = registryIndexCandidates(lib);
  if (!candidates.length) return { error: "no url template" } as const;
  for (const url of candidates) {
    const json = await getJson<unknown>(url);
    const list = Array.isArray(json) ? json : (json as { items?: unknown } | undefined)?.items;
    if (Array.isArray(list) && list.length) {
      const style = lib.urlTemplate?.includes("{style}")
        ? url.match(/\/r\/([^/]+)\/(registry|index)\.json/)?.[1]
        : undefined;
      const meta = Array.isArray(json) ? {} : ((json ?? {}) as Record<string, unknown>);
      return { url, items: list as unknown[], style, meta } as const;
    }
  }
  return { error: "registry index not found" } as const;
}

const itemsByLib = new Map<string, ItemRecord[]>();
await Promise.all(
  [...libs.values()].filter(isIngestable).map(async (lib) => {
    const res = await fetchRegistryIndex(lib);
    if ("error" in res) {
      lib.ingest = { status: "failed", reason: res.error };
      return;
    }
    if (res.style) lib.style = res.style;
    if (!lib.description && typeof res.meta.description === "string") {
      lib.description = res.meta.description;
    }
    const normalized = normalizeItems(res.items);
    itemsByLib.set(lib.slug, normalized);
    lib.ingest = { status: "ok", indexUrl: res.url, itemCount: normalized.length };
    lib.itemCount = normalized.length;
  }),
);
log(`registry indexes fetched: ${itemsByLib.size}`);

// ---------------------------------------------------------------------------------------------
// 5. GitHub repos and licences (02.4)
interface GitHubRepo {
  full_name: string;
  fork?: boolean;
  stargazers_count?: number;
  pushed_at?: string;
  archived?: boolean;
  description?: string | null;
  owner?: { login?: string };
  license?: { spdx_id?: string | null } | null;
}

async function findRepo(lib: LibraryRecord): Promise<string | null> {
  if (lib.repo) return lib.repo;
  const knownRepo = known.repos[lib.slug];
  if (knownRepo) return knownRepo;
  if (!lib.homepage) return null;
  const page = await get(lib.homepage, { bucket: "homepages", timeoutMs: 10_000, retries: 1 });
  if (!page.ok || !page.body) return null;
  for (const candidate of repoCandidates(page.body, lib.slug)) {
    const meta = await gh<GitHubRepo>(`repos/${candidate}`);
    if (!isGitHubError(meta) && !meta.fork) return meta.full_name;
  }
  return null;
}

const today = new Date().toISOString().slice(0, 10);
await Promise.all(
  [...libs.values()].map(async (lib) => {
    const repo = await findRepo(lib);
    lib.repo = repo;
    if (repo) {
      const meta = await gh<GitHubRepo>(`repos/${repo}`);
      if (!isGitHubError(meta)) {
        lib.github = {
          repo: meta.full_name,
          stars: meta.stargazers_count ?? null,
          pushedAt: meta.pushed_at ?? null,
          archived: Boolean(meta.archived),
          owner: meta.owner?.login ?? null,
        };
        lib.licence = licenceFromSpdx(meta.license?.spdx_id);
        lib.licenceEvidence = `https://github.com/${meta.full_name}/blob/HEAD/LICENSE`;
        if (lib.licence === "other") {
          // GitHub could not name it. Read the text: many are MIT verbatim or MIT + Commons Clause.
          const file = await gh<{ html_url?: string; content?: string }>(
            `repos/${meta.full_name}/license`,
          );
          if (!isGitHubError(file)) {
            lib.licenceEvidence = file.html_url ?? lib.licenceEvidence;
            lib.licence = classifyLicenceText(
              Buffer.from(file.content ?? "", "base64").toString("utf8"),
            );
          }
        }
        lib.author = meta.owner?.login ?? null;
        if (!lib.description && meta.description) lib.description = meta.description.trim();
      }
    }
    const override = known.licences[lib.slug];
    if (override) {
      lib.licence = override.licence;
      lib.licenceEvidence = override.evidence ?? null;
    }
    lib.licence ??= "unknown";
    lib.author ??= lib.github?.owner ?? (hostOf(lib.homepage) || null);
    const allow = resolveAllowlist(
      lib.slug,
      lib.licence,
      known.licenceAllowlist,
      lib.licenceEvidence,
    );
    lib.licenceClass = licenceClassOf(lib.licence, Boolean(allow));
    if (allow) lib.licenceName = allow.licence;
    lib.previewable = isPreviewable({
      licenceClass: lib.licenceClass,
      framework: lib.framework,
      adapter: lib.adapter,
    });
    // Registry-probe entries without a registry: source if open-source with a licence, else index-only.
    if (lib.adapter === "pending-source") {
      lib.adapter = lib.repo && lib.licenceClass === "osi" ? "source" : "index-only";
    }
    lib.pricing = known.pricing[lib.slug] ?? guessPricing(lib);
  }),
);
log(`licences resolved (checked ${today})`);

// ---------------------------------------------------------------------------------------------
// 6. Map to rows
const now = new Date();
const list = [...libs.values()]
  .filter((l) => l.health.status !== "unavailable" || l.curated)
  .sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
const libraryRows = list.map((l) => toLibraryRow(l, now));
const itemRowsByLib = new Map(
  list
    .filter((l) => itemsByLib.has(l.slug))
    .map((l) => [l.slug, toItemRows(l, itemsByLib.get(l.slug) ?? [])]),
);
const itemRowCount = [...itemRowsByLib.values()].reduce((n, rows) => n + rows.length, 0);

const taxonomy = Object.fromEntries(
  [...TYPES, "other" as const].map((t) => [
    t,
    {
      label: TYPE_LABELS[t],
      libraries: {} as Record<string, string[]>,
      itemCount: 0,
      libraryCount: 0,
    },
  ]),
);
for (const [slug, libItems] of itemsByLib) {
  for (const it of libItems) {
    if (it.role === "style") continue;
    const bucket = taxonomy[it.componentType];
    if (!bucket) continue;
    bucket.itemCount++;
    const names = bucket.libraries[slug] ?? [];
    names.push(it.name);
    bucket.libraries[slug] = names;
  }
}
for (const t of Object.values(taxonomy)) t.libraryCount = Object.keys(t.libraries).length;

const tally = (fn: (l: LibraryRecord) => string) =>
  list.reduce<Record<string, number>>((m, l) => {
    const k = fn(l);
    m[k] = (m[k] ?? 0) + 1;
    return m;
  }, {});
const summary = {
  libraries: list.length,
  registriesIngested: itemsByLib.size,
  itemsIndexed: itemRowCount,
  byAdapter: tally((l) => l.adapter),
  byLicenceClass: tally((l) => l.licenceClass ?? "not-stated"),
  previewable: list.filter((l) => l.previewable).length,
  ingestFailures: list
    .filter((l) => l.ingest?.status === "failed")
    .map((l) => `${l.slug}: ${l.ingest?.reason}`),
  generatedAt: now.toISOString(),
};

if (args.out) {
  const out = path.resolve(args.out);
  // Emit the full pipeline-compatible dump shape (ingest status, ranking.score, urlTemplate,
  // style, and raw item type/categories) so `tools/previews` selects and builds them accurately.
  const dumpLibraries = list.map((l, i) => ({
    ...l,
    ranking: {
      score: libraryRows[i]?.rankingScore ?? 0,
      itemCount: libraryRows[i]?.itemCount ?? l.itemCount ?? 0,
    },
  }));
  writeJson(out, "libraries.json", dumpLibraries);
  for (const [slug, itemsList] of itemsByLib) {
    writeJson(path.join(out, "items"), `${slug}.json`, itemsList);
  }
  writeJson(out, "taxonomy.json", taxonomy);
  writeJson(out, "summary.json", summary);
  log(`wrote JSON to ${out}`);
}

// ---------------------------------------------------------------------------------------------
// 7. Upsert into Postgres
const LIBRARY_BATCH = 200;
const ITEM_BATCH = 500;

if (args.dryRun) {
  log("dry run: skipping database writes");
} else if (!libraryRows.length) {
  log("nothing to write");
} else {
  const url = requireDatabaseUrl("ingest");
  await withDbClient(
    url,
    async (db) => {
      const librarySet = excludedSet(libraries, [
        "name",
        "namespace",
        "homepage",
        "description",
        "adapter",
        "framework",
        "featured",
        "curated",
        "licence",
        "licenceName",
        "licenceClass",
        "previewable",
        "pricing",
        "author",
        "repo",
        "stars",
        "pushedAt",
        "archived",
        "rankingScore",
        "itemCount",
      ]);
      for (const batch of chunk(libraryRows, LIBRARY_BATCH)) {
        await db
          .insert(libraries)
          .values(batch)
          .onConflictDoUpdate({ target: libraries.slug, set: librarySet });
      }
      log(`upserted ${libraryRows.length} libraries`);

      const itemSet = excludedSet(items, [
        "librarySlug",
        "name",
        "title",
        "description",
        "componentType",
        "role",
        "installCmd",
        "dependencies",
        "fileCount",
      ]);
      for (const [slug, rows] of itemRowsByLib) {
        await db.transaction(async (tx) => {
          for (const batch of chunk(rows, ITEM_BATCH)) {
            await tx
              .insert(items)
              .values(batch)
              .onConflictDoUpdate({ target: items.id, set: itemSet });
          }
          // Remove items that disappeared from this registry's index.
          const ids = rows.map((r) => r.id);
          await tx
            .delete(items)
            .where(
              ids.length
                ? and(eq(items.librarySlug, slug), not(inArray(items.id, ids)))
                : eq(items.librarySlug, slug),
            );
        });
      }
      log(`upserted ${itemRowCount} items across ${itemRowsByLib.size} libraries`);
    },
    { max: 4 },
  );
}

log(JSON.stringify({ ...summary, ingestFailures: summary.ingestFailures.length }, null, 1));
if (summary.ingestFailures.length) {
  log(`ingest failures:\n  ${summary.ingestFailures.slice(0, 40).join("\n  ")}`);
}
