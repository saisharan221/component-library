import { button, input } from "@cc/ui";
import { Show, SignInButton } from "@clerk/tanstack-react-start";
import {
  createFileRoute,
  Link,
  type SearchSchemaInput,
  useLoaderData,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { confirmAgentClaim, getAgentClaimStatus } from "../lib/agent-auth.functions.ts";
import type { ClaimStatusResult } from "../lib/agent-auth.server.ts";
import { seo } from "../lib/seo.ts";
import { site } from "../lib/site.ts";

interface AgentClaimSearch {
  token?: string;
}

export const Route = createFileRoute("/agent/claim")({
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput): AgentClaimSearch => ({
    ...(typeof search.token === "string" && search.token
      ? { token: search.token.slice(0, 200) }
      : {}),
  }),
  head: () => {
    const base = seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: "Claim agent registration",
      description: "Confirm a 6-digit verification code to bind an AI agent to your Kesai account.",
      path: "/agent/claim",
    });
    return { ...base, meta: [...base.meta, { name: "robots", content: "noindex" }] };
  },
  component: AgentClaimPage,
});

function AgentClaimPage() {
  const { token } = Route.useSearch();
  const { clerkPublishableKey } = useLoaderData({ from: "__root__" });
  const clerkEnabled = Boolean(clerkPublishableKey);
  const [status, setStatus] = useState<ClaimStatusResult | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [userCode, setUserCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedId, setConfirmedId] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setStatus({ status: "invalid" });
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    getAgentClaimStatus({ data: { token } })
      .then((res) => {
        if (!cancelled) setStatus(res);
      })
      .catch(() => {
        if (!cancelled) setStatus({ status: "unavailable" });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await confirmAgentClaim({ data: { attemptToken: token, userCode } });
      if (res.ok) {
        setConfirmedId(res.registrationId);
      } else {
        setError(res.error);
      }
    } catch {
      setError("Could not complete the claim. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="frame max-w-xl pt-14 pb-20">
      <p className="meta-label">Auth.md · Agent Claim</p>
      <h1 className="mt-3 text-4xl leading-tight font-medium tracking-[-0.04em]">
        Confirm agent registration
      </h1>
      <p className="mt-3 text-sm text-[var(--fg-muted)]">
        Bind an autonomous AI agent to your {site.SITE_NAME} account so it can use longer-lived MCP
        access under your ownership.
      </p>

      <div className="mt-8 rounded-[var(--r-lg)] border border-[var(--line)] bg-[var(--surface)] p-6">
        {loading ? (
          <p className="text-sm text-[var(--fg-muted)]">Checking claim link…</p>
        ) : confirmedId ? (
          <div className="space-y-3">
            <p className="text-base font-medium">Agent claimed</p>
            <p className="text-sm text-[var(--fg-muted)]">
              Registration <code className="font-mono text-xs">{confirmedId}</code> is now linked to
              your account. You can return to your agent — it will receive its upgraded token on its
              next poll.
            </p>
            <div className="pt-2">
              <Link to="/" className={button("secondary")}>
                Back to {site.SITE_NAME}
              </Link>
            </div>
          </div>
        ) : status?.status === "claimed" ? (
          <div className="space-y-2">
            <p className="text-base font-medium">Already claimed</p>
            <p className="text-sm text-[var(--fg-muted)]">
              This registration (<code className="font-mono text-xs">{status.registrationId}</code>)
              has already been confirmed.
            </p>
          </div>
        ) : status?.status === "expired" ? (
          <div className="space-y-2">
            <p className="text-base font-medium">Verification code expired</p>
            <p className="text-sm text-[var(--fg-muted)]">
              Ask your agent to request a fresh code from{" "}
              <code className="font-mono text-xs">/api/agent/claim</code> and open the new link.
            </p>
          </div>
        ) : status?.status === "unavailable" ? (
          <p className="text-sm text-[var(--fg-muted)]">
            Agent claiming is temporarily unavailable on this deployment.
          </p>
        ) : status?.status !== "ready" ? (
          <div className="space-y-2">
            <p className="text-base font-medium">Invalid claim link</p>
            <p className="text-sm text-[var(--fg-muted)]">
              Open the verification link provided by your agent, or see{" "}
              <a href="/auth.md" className="underline">
                /auth.md
              </a>{" "}
              for registration instructions.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
              <dt className="text-[var(--fg-muted)]">Agent</dt>
              <dd className="font-medium">{status.agentName ?? "Autonomous agent"}</dd>
              <dt className="text-[var(--fg-muted)]">Registration</dt>
              <dd className="font-mono text-xs">{status.registrationId}</dd>
              <dt className="text-[var(--fg-muted)]">Scopes</dt>
              <dd className="font-mono text-xs">{status.scopes.join(" ")}</dd>
            </dl>

            {clerkEnabled ? (
              <>
                <Show when="signed-out">
                  <div className="space-y-3 border-t border-[var(--line)] pt-4">
                    <p className="text-sm text-[var(--fg-muted)]">
                      Sign in or create a free {site.SITE_NAME} account to confirm this agent.
                    </p>
                    <SignInButton mode="modal">
                      <button type="button" className={button("primary")}>
                        Sign in to continue
                      </button>
                    </SignInButton>
                  </div>
                </Show>
                <Show when="signed-in">
                  <form
                    onSubmit={handleSubmit}
                    className="space-y-4 border-t border-[var(--line)] pt-4"
                  >
                    <label className="block space-y-1.5">
                      <span className="text-sm font-medium">6-digit code from your agent</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={8}
                        placeholder="123456"
                        value={userCode}
                        onChange={(e) => setUserCode(e.target.value)}
                        className={`${input} font-mono tracking-[0.2em]`}
                        required
                      />
                    </label>
                    {error ? <p className="text-sm text-red-500">{error}</p> : null}
                    <button
                      type="submit"
                      disabled={submitting || userCode.replace(/\D/g, "").length < 6}
                      className={button("primary")}
                    >
                      {submitting ? "Confirming…" : "Confirm agent"}
                    </button>
                  </form>
                </Show>
              </>
            ) : (
              <p className="border-t border-[var(--line)] pt-4 text-sm text-[var(--fg-muted)]">
                Account sign-in is not configured on this deployment.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
