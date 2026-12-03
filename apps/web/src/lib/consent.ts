// First-party cookie consent manager wired to Google Consent Mode v2.
// Analytics cookies stay denied by default (GDPR / EEA safe) until the visitor explicitly accepts.

export const CONSENT_STORAGE_KEY = "kesai-consent-v1";
export const CONSENT_OPEN_EVENT = "cc:consent-open";
export const CONSENT_CHANGE_EVENT = "cc:consent-change";

export interface ConsentRecord {
  version: 1;
  analytics: boolean;
  updatedAt: string;
}

export type ConsentStateValue = "granted" | "denied";

export interface GoogleConsentPayload {
  analytics_storage: ConsentStateValue;
  ad_storage: "denied";
  ad_user_data: "denied";
  ad_personalization: "denied";
  personalization_storage: "denied";
  functionality_storage: "granted";
  security_storage: "granted";
  wait_for_update?: number;
}

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export function parseConsentRecord(raw: string | null | undefined): ConsentRecord | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      (parsed as { version?: unknown }).version === 1 &&
      typeof (parsed as { analytics?: unknown }).analytics === "boolean"
    ) {
      const updatedAt =
        typeof (parsed as { updatedAt?: unknown }).updatedAt === "string"
          ? (parsed as { updatedAt: string }).updatedAt
          : "";
      return {
        version: 1,
        analytics: (parsed as { analytics: boolean }).analytics,
        updatedAt,
      };
    }
  } catch {
    // Ignore corrupt localStorage entries and fall back to default denied.
  }
  return null;
}

export function toGoogleConsent(
  analytics: boolean,
  options?: { waitForUpdateMs?: number },
): GoogleConsentPayload {
  const payload: GoogleConsentPayload = {
    analytics_storage: analytics ? "granted" : "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    personalization_storage: "denied",
    functionality_storage: "granted",
    security_storage: "granted",
  };
  if (options?.waitForUpdateMs && options.waitForUpdateMs > 0) {
    payload.wait_for_update = options.waitForUpdateMs;
  }
  return payload;
}

/**
 * Inline `<head>` script run synchronously BEFORE `gtm.js` loads.
 * Sets Google Consent Mode v2 defaults from `localStorage` (defaulting to `denied` for analytics
 * and all ad signals), enables URL passthrough / ads data redaction, then initializes `gtm.js`.
 */
export function buildGtmConsentBootScript(): string {
  const key = JSON.stringify(CONSENT_STORAGE_KEY);
  return [
    "window.dataLayer = window.dataLayer || [];",
    "function gtag(){window.dataLayer.push(arguments);}",
    "window.gtag = gtag;",
    "(function(){",
    "  var analytics = false;",
    "  var hasStored = false;",
    "  try {",
    `    var raw = localStorage.getItem(${key});`,
    "    if (raw) {",
    "      var parsed = JSON.parse(raw);",
    "      if (parsed && parsed.version === 1 && typeof parsed.analytics === 'boolean') {",
    "        analytics = parsed.analytics;",
    "        hasStored = true;",
    "      }",
    "    }",
    "  } catch (_) {}",
    "  var defaults = {",
    "    analytics_storage: analytics ? 'granted' : 'denied',",
    "    ad_storage: 'denied',",
    "    ad_user_data: 'denied',",
    "    ad_personalization: 'denied',",
    "    personalization_storage: 'denied',",
    "    functionality_storage: 'granted',",
    "    security_storage: 'granted'",
    "  };",
    "  if (!hasStored) defaults.wait_for_update = 500;",
    "  gtag('consent', 'default', defaults);",
    "  gtag('set', 'url_passthrough', true);",
    "  gtag('set', 'ads_data_redaction', true);",
    "})();",
    'window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });',
    "gtag('js', new Date());",
  ].join("\n");
}

export function readStoredConsent(): ConsentRecord | null {
  if (typeof window === "undefined") return null;
  try {
    return parseConsentRecord(window.localStorage.getItem(CONSENT_STORAGE_KEY));
  } catch {
    return null;
  }
}

/** True when the browser sends the Global Privacy Control (GPC) opt-out signal. */
export function hasGlobalPrivacyControl(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true
  );
}

/** Best-effort removal of first-party Google Analytics cookies when consent is declined/revoked. */
export function clearAnalyticsCookies(): void {
  if (typeof document === "undefined") return;
  const host = typeof location !== "undefined" ? location.hostname : "";
  const domains = [""];
  if (host) {
    domains.push(host, `.${host}`);
    const parts = host.split(".");
    if (parts.length >= 2) {
      domains.push(`.${parts.slice(-2).join(".")}`);
    }
  }
  const names = document.cookie
    .split(";")
    .map((part) => part.trim().split("=")[0])
    .filter(
      (name): name is string => typeof name === "string" && /^(_ga(_.*)?|_gid|_gat.*)$/.test(name),
    );

  for (const name of names) {
    for (const domain of domains) {
      const domainAttr = domain ? `; domain=${domain}` : "";
      // biome-ignore lint/suspicious/noDocumentCookie: synchronous expiry across host/apex domains works on every browser when revoking GA cookies
      document.cookie = `${name}=; Max-Age=0; path=/${domainAttr}; SameSite=Lax`;
    }
  }
}

function pushGtagArgs(..._args: unknown[]): void {
  window.dataLayer = window.dataLayer || [];
  // GTM only recognizes `gtag` commands pushed as an `Arguments` object (not a plain Array).
  // biome-ignore lint/complexity/noArguments: Google Tag Manager requires an Arguments object in dataLayer
  window.dataLayer.push(arguments);
}

export function applyGoogleConsentUpdate(analytics: boolean): void {
  if (typeof window === "undefined") return;
  const payload = toGoogleConsent(analytics);
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag === "function") {
    window.gtag("consent", "update", payload);
  } else {
    pushGtagArgs("consent", "update", payload);
  }
  window.dataLayer.push({
    event: "kesai_consent_update",
    analytics_consent: payload.analytics_storage,
  });
}

export function saveConsent(analytics: boolean): ConsentRecord {
  const record: ConsentRecord = {
    version: 1,
    analytics,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(record));
    } catch {
      // Private browsing / storage quota exceeded: still update in-memory Consent Mode.
    }
    applyGoogleConsentUpdate(analytics);
    if (!analytics) {
      clearAnalyticsCookies();
    }
    window.dispatchEvent(new CustomEvent(CONSENT_CHANGE_EVENT, { detail: record }));
  }
  return record;
}

/** Open the Cookie Preferences dialog from anywhere (e.g. Footer or AppSidebar). */
export function openConsentManager(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(CONSENT_OPEN_EVENT));
}
