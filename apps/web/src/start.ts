import { clerkMiddleware } from "@clerk/tanstack-react-start/server";
import { createCsrfMiddleware, createIsomorphicFn, createStart } from "@tanstack/react-start";

const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

// Clerk's middleware throws when CLERK_SECRET_KEY is missing, so only mount it when auth is
// fully configured. Local dev, CI builds and smoke tests run cleanly without Clerk keys.
const isClerkConfigured = createIsomorphicFn()
  .server(() => Boolean(process.env.CLERK_SECRET_KEY && process.env.VITE_CLERK_PUBLISHABLE_KEY))
  .client(() => false);

export const startInstance = createStart(() => ({
  requestMiddleware: isClerkConfigured() ? [csrfMiddleware, clerkMiddleware()] : [csrfMiddleware],
}));
