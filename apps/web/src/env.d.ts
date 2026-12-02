/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_CLERK_PUBLISHABLE_KEY?: string;
  readonly SITE_NAME?: string;
  readonly SITE_URL?: string;
  readonly SITE_TAGLINE?: string;
  readonly PREVIEW_ORIGIN?: string;
  readonly VITE_MCP_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "cloudflare:workers" {
  export interface CloudflareEnv {
    readonly HYPERDRIVE?: { readonly connectionString: string };
    readonly PREVIEWS_BUCKET?: unknown;
  }
  export const env: CloudflareEnv;
}
