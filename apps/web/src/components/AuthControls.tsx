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
            <button type="button" className={button("ghost", "sm")}>
              Sign in
            </button>
          </SignInButton>
          {!compact && (
            <SignUpButton mode="modal">
              <button type="button" className={button("secondary", "sm")}>
                Sign up
              </button>
            </SignUpButton>
          )}
        </div>
      </Show>
    </>
  );
}
