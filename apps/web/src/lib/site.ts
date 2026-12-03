import { getPublicConfig } from "@cc/config";

/**
 * Public site config, safe for both server and client bundles. `PREVIEW_ORIGIN` is where built
 * previews, thumbnails and source bundles are served from; `MCP_URL` is the remote MCP endpoint
 * (both inlined at build time via `envPrefix`).
 */
export const site = getPublicConfig({
  SITE_NAME: import.meta.env.SITE_NAME,
  SITE_TAGLINE: import.meta.env.SITE_TAGLINE,
  SITE_URL: import.meta.env.SITE_URL,
  PREVIEW_ORIGIN: import.meta.env.PREVIEW_ORIGIN,
  MCP_URL: import.meta.env.VITE_MCP_URL,
  GTM_ID: import.meta.env.VITE_GTM_ID,
});
