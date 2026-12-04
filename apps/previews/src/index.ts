/**
 * Fronts the kesai-previews R2 bucket on https://previews.kesai.dev.
 * Preview HTML may be framed only by the Kesai app. Every response is nosniff.
 * Object Cache-Control and Content-Type written at upload time are preserved.
 */

export const FRAME_ANCESTORS = "frame-ancestors https://kesai.dev https://www.kesai.dev";
/** HTML policy: only Kesai may frame previews, forms can never navigate anywhere, plugins and
 *  `<base>` hijacking are disabled, and preview scripts cannot phone home to third-party origins. */
export const PREVIEW_HTML_CSP = `${FRAME_ANCESTORS}; form-action 'none'; object-src 'none'; base-uri 'none'; connect-src 'self'`;

const ALLOWED_CORS_ORIGINS = new Set([
  "https://kesai.dev",
  "https://www.kesai.dev",
  "http://localhost:3000",
]);

function applyCors(request: Request, headers: Headers) {
  const origin = request.headers.get("origin");
  if (origin && ALLOWED_CORS_ORIGINS.has(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.set("vary", "Origin");
  }
}

export interface PreviewObject {
  body: ReadableStream | null;
  httpEtag: string;
  range?: unknown;
  writeHttpMetadata(headers: Headers): void;
}

export interface PreviewBucket {
  get(key: string, options?: { range?: Headers }): Promise<PreviewObject | null>;
}

export interface PreviewEnv {
  PREVIEWS_BUCKET: PreviewBucket;
}

/** Object key for a request path, or null when the path is unsafe or empty. */
export function objectKey(pathname: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  const key = decoded.replace(/^\/+/, "");
  if (!key || key.includes("..") || key.includes("\\") || key.includes("\0")) return null;
  return key;
}

function isHtml(key: string, headers: Headers): boolean {
  if (key.endsWith(".html")) return true;
  return headers.get("content-type")?.toLowerCase().includes("text/html") ?? false;
}

export async function handlePreviewRequest(
  request: Request,
  bucket: PreviewBucket,
): Promise<Response> {
  const headers = new Headers();
  headers.set("x-content-type-options", "nosniff");
  applyCors(request, headers);

  if (request.method === "OPTIONS") {
    headers.set("access-control-allow-methods", "GET, HEAD, OPTIONS");
    headers.set("access-control-allow-headers", "Range");
    headers.set("access-control-max-age", "86400");
    return new Response(null, { status: 204, headers });
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    headers.set("allow", "GET, HEAD, OPTIONS");
    return new Response("Method not allowed", { status: 405, headers });
  }

  const key = objectKey(new URL(request.url).pathname);
  if (!key) return new Response("Bad request", { status: 400, headers });

  const range = request.headers.get("range");
  const object = await bucket.get(key, range ? { range: request.headers } : undefined);
  if (!object) return new Response("Not found", { status: 404, headers });

  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("x-content-type-options", "nosniff");
  applyCors(request, headers);
  if (isHtml(key, headers)) {
    headers.set("content-security-policy", PREVIEW_HTML_CSP);
  }

  return new Response(request.method === "HEAD" ? null : object.body, {
    status: range && object.range ? 206 : 200,
    headers,
  });
}

export default {
  fetch(request: Request, env: PreviewEnv): Promise<Response> {
    return handlePreviewRequest(request, env.PREVIEWS_BUCKET);
  },
};
