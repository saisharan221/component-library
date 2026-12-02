/**
 * Fronts the kesai-previews R2 bucket on https://previews.kesai.dev.
 * Preview HTML may be framed only by the Kesai app. Every response is nosniff.
 * Object Cache-Control and Content-Type written at upload time are preserved.
 */

export const FRAME_ANCESTORS = "frame-ancestors https://kesai.dev https://www.kesai.dev";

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

  if (request.method !== "GET" && request.method !== "HEAD") {
    headers.set("allow", "GET, HEAD");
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
  if (isHtml(key, headers)) {
    headers.set("content-security-policy", FRAME_ANCESTORS);
  }

  return new Response(request.method === "HEAD" ? null : object.body, {
    status: object.range ? 206 : 200,
    headers,
  });
}

export default {
  fetch(request: Request, env: PreviewEnv): Promise<Response> {
    return handlePreviewRequest(request, env.PREVIEWS_BUCKET);
  },
};
