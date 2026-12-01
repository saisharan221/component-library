import { getPublicConfig } from "@cc/config";

/** Public site config, safe for both server and client bundles. */
export const site = getPublicConfig({
  SITE_NAME: import.meta.env.SITE_NAME,
  SITE_URL: import.meta.env.SITE_URL,
});
