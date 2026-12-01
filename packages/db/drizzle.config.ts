import { defineConfig } from "drizzle-kit";

// Migrations should use the direct (session) connection on port 5432;
// the runtime uses the Supavisor transaction pooler via DATABASE_URL.
const url = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL;

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  schemaFilter: ["app"],
  out: "./drizzle",
  dbCredentials: { url: url ?? "" },
  strict: true,
  verbose: true,
});
