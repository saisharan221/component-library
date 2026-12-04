import { button } from "@cc/ui";
import { Show, SignInButton, SignUpButton, UserButton } from "@clerk/tanstack-react-start";

/**
 * Sign-in / sign-up / account controls. Renders nothing unless Clerk is fully configured, so no
 * Clerk component (or hook) ever runs outside `<ClerkProvider>`.
 */
export function AuthControls({
  clerkEnabled,
  compact = false,
}: {
  clerkEnabled: boolean;
  compact?: boolean;
}) {
  if (!clerkEnabled) return null;
  return (
    <>
      <Show when="signed-in">
        <UserButton />
      </Show>
      <Show when="signed-out">
        <div className="flex items-center gap-1.5">
          <SignInButton mode="modal">
            <button type="button" className={button("outline", "sm", "h-9 px-4")}>
              Sign in
            </button>
          </SignInButton>
          {!compact && (
            <SignUpButton mode="modal">
              <button type="button" className={button("primary", "sm", "h-9 px-4")}>
                Sign up
              </button>
            </SignUpButton>
          )}
        </div>
      </Show>
    </>
  );
}
