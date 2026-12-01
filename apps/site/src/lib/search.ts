// Search document shape and MiniSearch options, shared by the build-time index and the client.
export interface SearchDoc {
  id: string;
  kind: "compare" | "library" | "component" | "page";
  title: string;
  sub: string;
  url: string;
  keywords: string;
  thumb?: string;
  boost?: number;
}
export const SEARCH_OPTIONS = {
  fields: ["title", "keywords", "sub"],
  storeFields: ["kind", "title", "sub", "url", "thumb", "boost"],
  searchOptions: { boost: { title: 3, keywords: 1.5 }, prefix: true, fuzzy: 0.15, combineWith: "AND" as const },
};
export const KIND_LABEL: Record<SearchDoc["kind"], string> = { compare: "Compare", library: "Libraries", component: "Components", page: "Pages" };
