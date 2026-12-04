import { canonicalRedirectUrl } from "./http-policy.ts";

/** Canonicalize production HTTP requests without changing local or self-hosted origins. */
export function canonicalRequestRedirectUrl(requestUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(requestUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.hostname === "kesai.dev" && url.protocol === "http:") {
    url.protocol = "https:";
    return url.toString();
  }
  return canonicalRedirectUrl(requestUrl);
}
