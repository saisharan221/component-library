import fs from "node:fs";
import path from "node:path";
import { getServerEnv } from "@cc/config";

export interface CliArgs {
  dryRun: boolean;
  only: Set<string> | undefined;
  out: string | undefined;
  /** Redo work that would otherwise be skipped (e.g. re-fetch logos that already exist). */
  force: boolean;
}

/** Parse `--dry-run`, `--force`, `--only=a,b` (or `--only a,b`) and `--out=<dir>`. Unknown flags throw. */
export function parseArgs(argv: readonly string[]): CliArgs {
  const args: CliArgs = { dryRun: false, only: undefined, out: undefined, force: false };
  for (let i = 0; i < argv.length; i++) {
    const raw = argv[i] ?? "";
    if (raw === "--") continue;
    const [flag, inline] = raw.includes("=")
      ? [raw.slice(0, raw.indexOf("=")), raw.slice(raw.indexOf("=") + 1)]
      : [raw, undefined];
    const value = () => {
      if (inline !== undefined) return inline;
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) throw new Error(`${flag} needs a value`);
      i++;
      return next;
    };
    switch (flag) {
      case "--dry-run":
        args.dryRun = true;
        break;
      case "--force":
        args.force = true;
        break;
      case "--only": {
        const slugs = value()
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        args.only = new Set(slugs);
        break;
      }
      case "--out":
        args.out = value();
        break;
      default:
        throw new Error(`Unknown argument: ${raw}`);
    }
  }
  return args;
}

/** Split `rows` into chunks of at most `size`. */
export function chunk<T>(rows: readonly T[], size: number): T[][] {
  if (!Number.isInteger(size) || size < 1) throw new Error(`chunk size must be >= 1 (got ${size})`);
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
}

/** Resolve the connection string for batch jobs (transaction pooler preferred to avoid session limits). */
export function databaseUrl(): string | undefined {
  const env = getServerEnv();
  return env.DATABASE_URL ?? env.DIRECT_DATABASE_URL;
}

export function requireDatabaseUrl(tool: string): string {
  const url = databaseUrl();
  if (!url) {
    throw new Error(
      `[${tool}] DIRECT_DATABASE_URL or DATABASE_URL is required (or pass --dry-run to skip DB writes).`,
    );
  }
  return url;
}

export function writeJson(dir: string, name: string, value: unknown) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), `${JSON.stringify(value, null, 1)}\n`);
}

export function makeLogger(tool: string) {
  const started = Date.now();
  return (...parts: unknown[]) =>
    console.log(`[${tool} ${((Date.now() - started) / 1000).toFixed(1)}s]`, ...parts);
}
