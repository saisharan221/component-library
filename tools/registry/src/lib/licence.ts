import type { LicenceClass } from "@cc/core/types";

/**
 * Licence text → identifier, for repos where GitHub reports NOASSERTION.
 * MIT verbatim → "MIT"; MIT + Commons Clause with the "as part of an application/website" grant →
 * "MIT + Commons Clause" (allowlisted, same terms as React Bits); other Commons Clause → its own class.
 */
export function classifyLicenceText(text: string): string {
  const t = text.replace(/\*\*/g, "").replace(/\s+/g, " ");
  if (/Commons Clause/i.test(t) && /as part of an? (application|website)/i.test(t)) {
    return "MIT + Commons Clause";
  }
  if (/Commons Clause/i.test(t)) return "Commons Clause (other)";
  const mitGrant =
    /Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files \(the "Software"\), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and\/or sell copies/i;
  const grantSection = (t.split("THE SOFTWARE IS PROVIDED")[0] ?? "").replace(
    /The above copyright notice[^.]*\./i,
    "",
  );
  const restricted =
    /(except|provided that you do not|may not|must not|shall not)\b(?![^.]*(above copyright notice))/i;
  if (mitGrant.test(t) && !restricted.test(grantSection)) return "MIT";
  return "other";
}

/** OSI-approved licences we expect to meet. Anything else is not previewed unless allowlisted. */
export const OSI_LICENCES: ReadonlySet<string> = new Set([
  "MIT",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "ISC",
  "MPL-2.0",
  "0BSD",
  "Unlicense",
  "LGPL-3.0",
  "LGPL-2.1",
  "GPL-3.0",
  "GPL-2.0",
  "AGPL-3.0",
  "Zlib",
  "BlueOak-1.0.0",
  "CC0-1.0",
]);

export interface AllowlistEntry {
  licence: string;
  reason: string;
  evidence?: string | null;
}

/** GitHub `license.spdx_id` → our licence identifier. */
export function licenceFromSpdx(spdx: string | null | undefined): string {
  if (!spdx) return "unknown";
  if (spdx === "NOASSERTION") return "other";
  return spdx;
}

export function licenceClassOf(licence: string, allowlisted: boolean): LicenceClass {
  if (OSI_LICENCES.has(licence)) return "osi";
  if (allowlisted) return "allowlisted";
  if (licence === "unknown") return "not-stated";
  return "other";
}

/**
 * Allowlist resolution: explicit `known.json` entries win; MIT + Commons Clause with the
 * "as part of an application, website" grant has the same terms as the hand-checked React Bits
 * entry, so it is allowlisted too (logged for human review).
 */
export function resolveAllowlist(
  slug: string,
  licence: string,
  allowlist: Record<string, AllowlistEntry>,
  evidence?: string | null,
): AllowlistEntry | undefined {
  const explicit = allowlist[slug];
  if (explicit) return explicit;
  if (licence === "MIT + Commons Clause") {
    return {
      licence: "MIT + Commons Clause",
      reason: "same terms as the React Bits allowlist entry",
      evidence: evidence ?? null,
    };
  }
  return undefined;
}
