/**
 * Cached, rate-limited HTTP for the registry pipeline.
 *
 * - Every successful/4xx response is cached on disk under `<repo>/.cache/registry/` so reruns are
 *   cheap (5xx and network errors are never cached).
 * - Every `fetch` carries an `AbortSignal.timeout`.
 * - 429 and 5xx responses are retried with exponential backoff (honouring `Retry-After`).
 */
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { getServerEnv } from "@cc/config";

const run = promisify(execFile);

export const TOOL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const REPO_ROOT = path.resolve(TOOL_ROOT, "../..");
const CACHE_ROOT = process.env.REGISTRY_CACHE_DIR ?? path.join(REPO_ROOT, ".cache", "registry");

export const USER_AGENT = `component-library-indexer (+https://github.com/${getServerEnv().GITHUB_REPO})`;

/** Concurrency limiter: at most `concurrency` tasks run at once, the rest queue FIFO. */
export function limiter(concurrency: number) {
  let active = 0;
  const queue: Array<() => void> = [];
  const next = () => {
    if (active >= concurrency) return;
    const start = queue.shift();
    if (!start) return;
    active++;
    start();
  };
  return <T>(fn: () => Promise<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      queue.push(() => {
        fn()
          .then(resolve, reject)
          .finally(() => {
            active--;
            next();
          });
      });
      next();
    });
}

/** Delay before retry `attempt` (0-based): base * 2^attempt, capped, plus up to 250ms jitter. */
export function backoffDelay(attempt: number, retryAfter?: string | null, baseMs = 500): number {
  const seconds = retryAfter ? Number(retryAfter) : Number.NaN;
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, 60_000);
  return Math.min(baseMs * 2 ** attempt, 30_000) + Math.floor(Math.random() * 250);
}

export const isRetryableStatus = (status: number) => status === 429 || status >= 500;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const hash = (s: string) => crypto.createHash("sha1").update(s).digest("hex");
const cacheFile = (bucket: string, id: string) => path.join(CACHE_ROOT, bucket, `${hash(id)}.json`);

function readCache<T>(bucket: string, id: string): T | undefined {
  const file = cacheFile(bucket, id);
  if (!fs.existsSync(file)) return undefined;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return undefined;
  }
}

function writeCache(bucket: string, id: string, value: unknown) {
  const file = cacheFile(bucket, id);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}

export interface FetchResult {
  ok: boolean;
  status: number;
  url?: string;
  body?: string;
  error?: string;
}

export interface GetOptions {
  bucket?: string;
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
  /** Skip the on-disk cache (read and write). */
  noCache?: boolean;
}

const MAX_BODY = 3_000_000;

/**
 * Fetch with a hard timeout and exponential backoff on 429/5xx/network errors.
 * Never throws; failures come back as `{ ok: false, status, error }`.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit & { timeoutMs?: number; retries?: number } = {},
): Promise<Response | { error: string; status: number }> {
  const { timeoutMs = 10_000, retries = 3, ...rest } = init;
  let lastError = "unknown error";
  let lastStatus = 0;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        redirect: "follow",
        ...rest,
        headers: { "user-agent": USER_AGENT, ...(rest.headers as Record<string, string>) },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!isRetryableStatus(res.status) || attempt === retries) return res;
      lastStatus = res.status;
      lastError = `HTTP ${res.status}`;
      await res.body?.cancel().catch(() => {});
      await sleep(backoffDelay(attempt, res.headers.get("retry-after")));
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      if (attempt < retries) await sleep(backoffDelay(attempt));
    }
  }
  return { error: lastError, status: lastStatus };
}

const httpLimit = limiter(8);

/** GET a URL as text. Caches every outcome except 5xx and network errors. */
export async function get(url: string, options: GetOptions = {}): Promise<FetchResult> {
  const { bucket = "registries", timeoutMs = 10_000, retries = 2, headers, noCache } = options;
  if (!noCache) {
    const cached = readCache<FetchResult>(bucket, url);
    if (cached) return cached;
  }
  return httpLimit(async () => {
    const res = await fetchWithRetry(url, {
      timeoutMs,
      retries,
      headers: { accept: "application/json,text/html;q=0.9,*/*;q=0.8", ...headers },
    });
    if ("error" in res) return { ok: false, status: res.status, error: res.error };
    let body: string;
    try {
      body = (await res.text()).slice(0, MAX_BODY);
    } catch (error) {
      return { ok: false, status: res.status, error: String(error) };
    }
    const result: FetchResult = { ok: res.ok, status: res.status, url: res.url, body };
    if (res.status < 500 && !noCache) writeCache(bucket, url, result);
    return result;
  });
}

export async function getJson<T = unknown>(
  url: string,
  options?: GetOptions,
): Promise<T | undefined> {
  const res = await get(url, options);
  if (!res.ok || !res.body) return undefined;
  try {
    return JSON.parse(res.body) as T;
  } catch {
    return undefined;
  }
}

/** Fetch binary content (e.g. icons). Not cached. Returns null on any failure. */
export async function getBinary(url: string, timeoutMs = 10_000): Promise<Buffer | null> {
  return httpLimit(async () => {
    const res = await fetchWithRetry(url, { timeoutMs, retries: 1 });
    if ("error" in res || !res.ok) return null;
    try {
      return Buffer.from(await res.arrayBuffer());
    } catch {
      return null;
    }
  });
}

// ---------------------------------------------------------------------------------------------
// GitHub REST (token from GITHUB_TOKEN / GH_TOKEN, falling back to `gh auth token`).

let tokenPromise: Promise<string | undefined> | undefined;
function githubToken(): Promise<string | undefined> {
  tokenPromise ??= (async () => {
    const fromEnv = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
    if (fromEnv) return fromEnv;
    try {
      const { stdout } = await run("gh", ["auth", "token"], { timeout: 5_000 });
      return stdout.trim() || undefined;
    } catch {
      return undefined;
    }
  })();
  return tokenPromise;
}

export type GitHubResult<T> = T | { _error: string };
export const isGitHubError = <T>(value: GitHubResult<T>): value is { _error: string } =>
  typeof value === "object" && value !== null && "_error" in value;

const ghLimit = limiter(8);

/** GET `https://api.github.com/<apiPath>`, cached. Returns parsed JSON or `{ _error }`. */
export async function gh<T = Record<string, unknown>>(apiPath: string): Promise<GitHubResult<T>> {
  const cached = readCache<GitHubResult<T>>("github", apiPath);
  if (cached) return cached;
  return ghLimit(async () => {
    const token = await githubToken();
    const res = await fetchWithRetry(`https://api.github.com/${apiPath.replace(/^\//, "")}`, {
      timeoutMs: 20_000,
      retries: 3,
      headers: {
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    });
    if ("error" in res) return { _error: res.error.slice(0, 200) };
    if (res.status === 404) {
      const value = { _error: "not-found" };
      writeCache("github", apiPath, value);
      return value;
    }
    if (!res.ok) return { _error: `HTTP ${res.status}` };
    try {
      const value = (await res.json()) as T;
      writeCache("github", apiPath, value);
      return value;
    } catch (error) {
      return { _error: String(error).slice(0, 200) };
    }
  });
}
