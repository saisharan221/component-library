import { clerkMiddleware } from "@clerk/tanstack-react-start/server";
import {
  createCsrfMiddleware,
  createIsomorphicFn,
  createMiddleware,
  createStart,
} from "@tanstack/react-start";
import { cacheControlForPath, canonicalRedirectUrl, securityHeaders } from "./lib/http-policy.ts";

const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

// Clerk's middleware throws when CLERK_SECRET_KEY is missing, so only mount it when auth is
// fully configured. Local dev, CI builds and smoke tests run cleanly without Clerk keys.
const isClerkConfigured = createIsomorphicFn()
  .server(() => Boolean(process.env.CLERK_SECRET_KEY && process.env.VITE_CLERK_PUBLISHABLE_KEY))
  .client(() => false);

function previewOrigin(): string {
  const raw = process.env.PREVIEW_ORIGIN?.trim();
  if (!raw) return "https://previews.kesai.dev";
  try {
    return new URL(raw).origin;
  } catch {
    return "https://previews.kesai.dev";
  }
}

const edgeMiddleware = createMiddleware({ type: "request" }).server(
  async ({ request, pathname, next }) => {
    const redirectTo = canonicalRedirectUrl(request.url);
    if (redirectTo) {
      const response = new Response(null, {
        status: 301,
        headers: { location: redirectTo },
      });
      applySecurity(response, request);
      return response;
    }

    const result = await next();
    applySecurity(result.response, request);
    const cache = cacheControlForPath(pathname);
    if (cache) result.response.headers.set("cache-control", cache);
    return result;
  },
);

function applySecurity(response: Response, request: Request) {
  const headers = securityHeaders({
    requestUrl: request.url,
    previewOrigin: previewOrigin(),
    clerkEnabled: isClerkConfigured(),
  });
  for (const [name, value] of Object.entries(headers)) {
    response.headers.set(name, value);
  }
}

export const startInstance = createStart(() => ({
  requestMiddleware: isClerkConfigured()
    ? [edgeMiddleware, csrfMiddleware, clerkMiddleware()]
    : [edgeMiddleware, csrfMiddleware],
}));
