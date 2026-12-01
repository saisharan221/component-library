import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { SITE_URL, PORTS } from "../../site.config.ts";

export default defineConfig({
  site: SITE_URL,
  output: "static",
  trailingSlash: "never",
  build: { format: "directory" },
  server: { port: PORTS.site, host: "127.0.0.1" },
  integrations: [react(), sitemap({ filter: (page) => !page.includes("/_kit") && !page.includes("/shortlist") })],
  vite: { plugins: [tailwindcss()] },
  prefetch: { prefetchAll: false, defaultStrategy: "hover" },
});
