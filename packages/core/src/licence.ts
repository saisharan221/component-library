// Licence classification. Pure string logic: safe in the browser, Workers and build scripts.
import type { LicenceClass } from "./types.ts";

/** What `classifyLicenceText` can conclude from a licence file's text. */
export type LicenceTextClass = "MIT" | "MIT + Commons Clause" | "Commons Clause (other)" | "other";

const MIT_GRANT =
  /Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files \(the "Software"\), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and\/or sell copies/i;
const MIT_RESTRICTION =
  /(except|provided that you do not|may not|must not|shall not)\b(?![^.]*(above copyright notice))/i;

/**
 * Licence text → identifier, for repos where GitHub reports NOASSERTION.
 * MIT verbatim → "MIT"; MIT + Commons Clause with the "as part of an application/website" grant →
 * "MIT + Commons Clause" (allowlisted); any other Commons Clause → its own class.
 */
export function classifyLicenceText(text: string): LicenceTextClass {
  const t = text.replace(/\*\*/g, "").replace(/\s+/g, " ");
  if (/Commons Clause/i.test(t) && /as part of an? (application|website)/i.test(t)) {
    return "MIT + Commons Clause";
  }
  if (/Commons Clause/i.test(t)) return "Commons Clause (other)";
  if (MIT_GRANT.test(t)) {
    // Only the grant itself counts: the warranty disclaimer and the notice clause may say "shall not".
    const grant = (t.split("THE SOFTWARE IS PROVIDED")[0] ?? "").replace(
      /The above copyright notice[^.]*\./i,
      "",
    );
    if (!MIT_RESTRICTION.test(grant)) return "MIT";
  }
  return "other";
}

/** SPDX identifiers treated as OSI-approved for display and filtering. */
export const OSI_LICENCES: ReadonlySet<string> = new Set([
  "MIT",
  "MIT-0",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "ISC",
  "MPL-2.0",
  "0BSD",
  "Unlicense",
  "LGPL-2.1",
  "LGPL-3.0",
  "GPL-2.0",
  "GPL-3.0",
  "AGPL-3.0",
  "EPL-2.0",
  "Zlib",
]);

/** Non-OSI licences we accept because their terms allow use inside an application or website. */
export const ALLOWLISTED_LICENCES: ReadonlySet<string> = new Set(["MIT + Commons Clause"]);

const NOT_STATED: ReadonlySet<string> = new Set(["", "NOASSERTION", "NONE"]);

/** An SPDX id (or a `classifyLicenceText` result) → the class used for filtering and badges. */
export function licenceClassOf(licence: string | null | undefined): LicenceClass {
  const id = (licence ?? "").trim();
  if (NOT_STATED.has(id.toUpperCase())) return "not-stated";
  if (OSI_LICENCES.has(id)) return "osi";
  if (ALLOWLISTED_LICENCES.has(id)) return "allowlisted";
  return "other";
}

export interface LicenceInfo {
  licence: string;
  licenceName?: string | null;
  licenceClass: LicenceClass;
}

/** What people read next to a library: its licence name, or a clear "not stated". */
export function licenceLabel(l: LicenceInfo): string {
  return l.licenceClass === "not-stated" ? "Licence not stated" : (l.licenceName ?? l.licence);
}
