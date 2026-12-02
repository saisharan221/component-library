import { describe, expect, test } from "bun:test";
import {
  FRAME_ANCESTORS,
  handlePreviewRequest,
  objectKey,
  type PreviewBucket,
  type PreviewObject,
} from "./index.ts";

function bucket(object: PreviewObject | null): PreviewBucket {
  return { get: async () => object };
}

function stored(contentType: string, extra?: Partial<PreviewObject>): PreviewObject {
  return {
    body: new ReadableStream(),
    httpEtag: '"abc"',
    writeHttpMetadata(headers) {
      headers.set("content-type", contentType);
      headers.set("cache-control", "public, max-age=300");
    },
    ...extra,
  };
}

describe("preview edge", () => {
  test("rejects path traversal", () => {
    expect(objectKey("/shadcn/p/button.html")).toBe("shadcn/p/button.html");
    expect(objectKey("/../secret")).toBeNull();
    expect(objectKey("/%2e%2e/secret")).toBeNull();
    expect(objectKey("/")).toBeNull();
  });

  test("HTML gets nosniff and frame-ancestors, and keeps the object's cache header", async () => {
    const response = await handlePreviewRequest(
      new Request("https://previews.kesai.dev/shadcn/p/button.html"),
      bucket(stored("text/html; charset=utf-8")),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).toBe(FRAME_ANCESTORS);
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
    expect(response.headers.get("x-frame-options")).toBeNull();
  });

  test("non-HTML is nosniff and is not given a framing policy", async () => {
    const response = await handlePreviewRequest(
      new Request("https://previews.kesai.dev/logos/128/shadcn.png"),
      bucket(stored("image/png")),
    );
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).toBeNull();
  });

  test("a ranged object is 206", async () => {
    const response = await handlePreviewRequest(
      new Request("https://previews.kesai.dev/demo.mp4", { headers: { range: "bytes=0-10" } }),
      bucket(stored("video/mp4", { range: { offset: 0, length: 11 } })),
    );
    expect(response.status).toBe(206);
  });

  test("missing objects 404 with nosniff", async () => {
    const response = await handlePreviewRequest(
      new Request("https://previews.kesai.dev/missing.html"),
      bucket(null),
    );
    expect(response.status).toBe(404);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });
});
