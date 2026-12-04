import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const buildId =
  process.env.GITHUB_SHA?.slice(0, 12) ||
  process.env.CF_PAGES_COMMIT_SHA?.slice(0, 12) ||
  Date.now().toString(36);

export default defineConfig({
  server: { port: 3000 },
  define: {
    __KESAI_BUILD_ID__: JSON.stringify(buildId),
  },
  // Read the monorepo-root .env and expose VITE_* / SITE_* / PREVIEW_* (public, non-secret) to client code.
  envDir: "../..",
  envPrefix: ["VITE_", "SITE_", "PREVIEW_"],
  plugins: [
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
});
