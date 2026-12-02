import { describe, expect, it } from "bun:test";
import {
  clientRateLimitKey,
  type RateLimiter,
  rateLimitExceeded,
  rateLimitedResponse,
} from "./rate-limit.ts";

function limiter(success: boolean): RateLimiter {
  return {
    limit: async () => ({ success }),
  };
}

describe("rate limit", () => {
  it("keys on cf-connecting-ip and falls back when the header is absent", () => {
    expect(
      clientRateLimitKey(
        new Request("https://kesai.dev/api/search", {
          headers: { "cf-connecting-ip": "203.0.113.8" },
        }),
      ),
    ).toBe("203.0.113.8");
    expect(clientRateLimitKey(new Request("https://kesai.dev/api/search"))).toBe("unknown");
  });

  it("does nothing when the binding is missing", async () => {
    expect(await rateLimitExceeded(undefined, new Request("https://kesai.dev/api/search"))).toBe(
      false,
    );
  });

  it("returns 429 and Retry-After when the binding rejects", async () => {
    const request = new Request("https://kesai.dev/api/search");
    expect(await rateLimitExceeded(limiter(false), request)).toBe(true);
    expect(await rateLimitExceeded(limiter(true), request)).toBe(false);
    const response = rateLimitedResponse("Rate limit exceeded. Retry in 60 seconds.");
    expect(response.status).toBe(429);
    expect(response.headers.get("retry-after")).toBe("60");
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});
