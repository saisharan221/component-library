import { auth } from "@clerk/tanstack-react-start/server";
import { isClerkConfigured } from "./env.server.ts";

/**
 * The signed-in Clerk user id, or null when signed out or when Clerk isn't configured. Clerk's
 * `auth()` throws without `clerkMiddleware()`, which is only mounted when keys are present.
 */
export async function currentUserId(): Promise<string | null> {
  if (!isClerkConfigured()) return null;
  try {
    const { userId } = await auth();
    return userId ?? null;
  } catch (error) {
    console.error("[auth] could not read Clerk session", error);
    return null;
  }
}
