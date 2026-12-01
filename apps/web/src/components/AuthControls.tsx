import { button } from "@cc/ui";
import { Show, SignInButton, UserButton } from "@clerk/tanstack-react-start";

/**
 * Sign-in / account controls. Renders nothing unless Clerk is fully configured, so no Clerk
 * component (or hook) ever runs outside `<ClerkProvider>`.
 */
export function AuthControls({ clerkEnabled }: { clerkEnabled: boolean }) {
  if (!clerkEnabled) return null;
  return (
    <>
      <Show when="signed-in">
        <UserButton />
      </Show>
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button type="button" className={button("secondary", "sm")}>
            Sign in
          </button>
        </SignInButton>
      </Show>
    </>
  );
}
