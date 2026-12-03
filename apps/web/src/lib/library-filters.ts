// Filters for the library directory, shared by the page (phones) and the app sidebar (desktop).
// Both read and write the same URL search params, so a filtered view is a shareable link.

export const LIBRARY_SOURCES = ["registry", "npm", "html", "source", "index-only"] as const;
export type LibrarySource = (typeof LIBRARY_SOURCES)[number];

export const LIBRARY_LICENCES = [
  { value: "osi", label: "Open source" },
  { value: "allowlisted", label: "Allowlisted" },
  { value: "not-stated", label: "Not stated" },
  { value: "other", label: "Other" },
] as const;
export type LibraryLicence = (typeof LIBRARY_LICENCES)[number]["value"];

/** Counts behind the filters, over the whole directory. */
export interface LibraryFacets {
  total: number;
  withPreviews: number;
  sources: Record<string, number>;
  licences: Record<string, number>;
}

export const EMPTY_FACETS: LibraryFacets = { total: 0, withPreviews: 0, sources: {}, licences: {} };
