// Cached, rate-limited fetching. Raw responses are cached on disk so reruns are free.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { GITHUB_REPO } from "../../../../site.config.ts";

const run = promisify(execFile);
export const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../../..");
const CACHE = path.join(REPO_ROOT, ".cache");
const UA = `component-library-indexer (+https://github.com/${GITHUB_REPO})`;

export function limiter(concurrency) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= concurrency || !queue.length) return;
    active++;
    const { fn, resolve, reject } = queue.shift();
    fn().then(resolve, reject).finally(() => {
      active--;
      next();
    });
  };
  return (fn) => new Promise((resolve, reject) => (queue.push({ fn, resolve, reject }), next()));
}

const key = (s) => crypto.createHash("sha1").update(s).digest("hex");
const cachePath = (bucket, id) => path.join(CACHE, bucket, key(id) + ".json");

function readCache(bucket, id) {
  const file = cachePath(bucket, id);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : undefined;
}
function writeCache(bucket, id, value) {
  const file = cachePath(bucket, id);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value));
}

const httpLimit = limiter(8);

/** GET a URL. Returns { ok, status, body } and caches every outcome except network errors. */
export async function get(url, { bucket = "registries", timeoutMs = 10_000, retries = 2 } = {}) {
  const cached = readCache(bucket, url);
  if (cached) return cached;
  return httpLimit(async () => {
    let lastError;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await fetch(url, {
          headers: { "user-agent": UA, accept: "application/json,text/html;q=0.9,*/*;q=0.8" },
          signal: AbortSignal.timeout(timeoutMs),
          redirect: "follow",
        });
        const body = await res.text();
        const result = { ok: res.ok, status: res.status, url: res.url, body: body.slice(0, 3_000_000) };
        if (res.status < 500) {
          writeCache(bucket, url, result);
          return result;
        }
        lastError = new Error(`HTTP ${res.status}`);
      } catch (error) {
        lastError = error;
      }
    }
    return { ok: false, status: 0, error: String(lastError?.message ?? lastError) };
  });
}

export async function getJson(url, opts) {
  const res = await get(url, opts);
  if (!res.ok) return undefined;
  try {
    return JSON.parse(res.body);
  } catch {
    return undefined;
  }
}

const ghLimit = limiter(8);
/** `gh api <path>`, cached. Returns parsed JSON or { _error }. */
export async function gh(apiPath) {
  const cached = readCache("github", apiPath);
  if (cached) return cached;
  return ghLimit(async () => {
    try {
      const { stdout } = await run("gh", ["api", apiPath], { maxBuffer: 20_000_000, timeout: 20_000 });
      const value = JSON.parse(stdout);
      writeCache("github", apiPath, value);
      return value;
    } catch (error) {
      const msg = String(error.stderr || error.message);
      const value = { _error: /404|Not Found/.test(msg) ? "not-found" : msg.slice(0, 200) };
      if (value._error === "not-found") writeCache("github", apiPath, value);
      return value;
    }
  });
}
