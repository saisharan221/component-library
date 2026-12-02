/** Workers Rate Limiting binding (see wrangler `ratelimits`). */
export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

/** Shared with the binding config in `apps/web/wrangler.jsonc`. */
export const RATE_LIMIT_WINDOW_SECONDS = 60;
export const SEARCH_RATE_LIMIT = 60;
export const SUBMIT_RATE_LIMIT = 10;

export function clientRateLimitKey(request: Request): string {
  return request.headers.get("cf-connecting-ip") ?? "unknown";
}

/**
 * Ask the binding whether this client may proceed.
 * Returns false when no binding is configured (local dev, tests) so those environments stay usable.
 */
export async function rateLimitExceeded(
  limiter: RateLimiter | undefined,
  request: Request,
): Promise<boolean> {
  if (!limiter) return false;
  const { success } = await limiter.limit({ key: clientRateLimitKey(request) });
  return !success;
}

export function rateLimitedResponse(message: string): Response {
  return Response.json(
    { error: message },
    {
      status: 429,
      headers: {
        "retry-after": String(RATE_LIMIT_WINDOW_SECONDS),
        "cache-control": "no-store",
      },
    },
  );
}
