/// <reference types="vite/client" />

/** Injected at Vite build time so Cloudflare edge cache keys automatically roll on every deploy. */
declare const __KESAI_BUILD_ID__: string | undefined;

interface ImportMetaEnv {
  readonly VITE_CLERK_PUBLISHABLE_KEY?: string;
  readonly SITE_NAME?: string;
  readonly SITE_URL?: string;
  readonly SITE_TAGLINE?: string;
  readonly PREVIEW_ORIGIN?: string;
  readonly VITE_MCP_URL?: string;
  readonly VITE_GTM_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "cloudflare:workers" {
  interface RateLimiterBinding {
    limit(options: { key: string }): Promise<{ success: boolean }>;
  }
  export interface CloudflareEnv {
    readonly HYPERDRIVE?: { readonly connectionString: string };
    readonly PREVIEWS_BUCKET?: unknown;
    /** 60 requests / 60 seconds, keyed by client IP. See `apps/web/wrangler.jsonc`. */
    readonly SEARCH_RATE_LIMITER?: RateLimiterBinding;
    /** 10 requests / 60 seconds, keyed by client IP. */
    readonly SUBMIT_RATE_LIMITER?: RateLimiterBinding;
  }
  export const env: CloudflareEnv;
}
