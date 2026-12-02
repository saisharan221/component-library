// Deterministic in-memory `CatalogProvider` with the same filtering/ranking semantics as the
// Postgres catalog. Used by tests and handy for local experiments without a database.
import { typeLabel } from "@cc/core";
import {
  type CatalogProvider,
  type ComponentRecord,
  componentMatches,
  componentRank,
  type LibraryRecord,
  libraryMatches,
  mergeTypes,
} from "./data.ts";

export interface MemoryCatalogData {
  components: ComponentRecord[];
  libraries: LibraryRecord[];
  compareSets?: { type: string; label: string; entryIds: string[] }[];
  shortlists?: { slug: string; title: string; isPublic: boolean; previewIds: string[] }[];
}

export function createMemoryCatalog(data: MemoryCatalogData): CatalogProvider {
  const byId = new Map(data.components.map((c) => [c.id, c]));
  const sets = data.compareSets ?? [];
  const lists = data.shortlists ?? [];
  const pick = (ids: string[]) =>
    ids.flatMap((id) => {
      const found = byId.get(id);
      return found ? [found] : [];
    });
  const previewCount = (slug: string) => data.components.filter((c) => c.lib === slug).length;
  const byFeatured = (a: ComponentRecord, b: ComponentRecord) =>
    Number(b.featured) - Number(a.featured) || a.id.localeCompare(b.id);

  return {
    configured: true,
    async searchComponents(search) {
      return data.components
        .filter((c) => componentMatches(c, search))
        .sort(
          (a, b) =>
            componentRank(a, search.query) - componentRank(b, search.query) || byFeatured(a, b),
        )
        .slice(0, search.limit);
    },
    async compare(type, { adapter, limit }) {
      const set = sets.find((s) => s.type === type);
      const keep = (c: ComponentRecord) => !adapter || c.adapter === adapter;
      let entries = set ? pick(set.entryIds).filter(keep) : [];
      let source: "compare_set" | "type" = "compare_set";
      if (!entries.length) {
        entries = data.components
          .filter((c) => c.componentType === type && keep(c))
          .sort(byFeatured);
        source = "type";
      }
      if (!set && !entries.length) return null;
      return {
        type,
        label: set?.label || typeLabel(type),
        source,
        entries: entries.slice(0, limit),
      };
    },
    async getComponent(id) {
      return byId.get(id.trim()) ?? null;
    },
    async listLibraries(search) {
      return data.libraries
        .filter((l) => libraryMatches(l, search))
        .map((l) => ({ ...l, previewCount: previewCount(l.slug) }))
        .filter((l) => !search.hasPreviews || l.previewCount > 0)
        .sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name))
        .slice(0, search.limit);
    },
    async getLibrary(slug, { type, limit }) {
      const library = data.libraries.find((l) => l.slug === slug);
      if (!library) return null;
      const all = data.components.filter((c) => c.lib === slug);
      return {
        library: { ...library, previewCount: all.length },
        previews: all
          .filter((c) => !type || c.componentType === type)
          .sort(
            (a, b) =>
              a.componentType.localeCompare(b.componentType) || a.item.localeCompare(b.item),
          )
          .slice(0, limit),
      };
    },
    async getPublicShortlist(slug) {
      const list = lists.find((l) => l.slug === slug && l.isPublic);
      return list ? { slug: list.slug, title: list.title, entries: pick(list.previewIds) } : null;
    },
    async listTypes() {
      const counts = new Map<string, { previewCount: number; libs: Set<string> }>();
      for (const c of data.components) {
        const entry = counts.get(c.componentType) ?? { previewCount: 0, libs: new Set<string>() };
        entry.previewCount += 1;
        entry.libs.add(c.lib);
        counts.set(c.componentType, entry);
      }
      return mergeTypes(
        [...counts].map(([type, v]) => ({
          type,
          previewCount: v.previewCount,
          libraryCount: v.libs.size,
        })),
        sets,
      );
    },
  };
}
