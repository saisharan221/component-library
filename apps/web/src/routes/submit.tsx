import { SUBMISSION_KINDS, type SubmissionKind } from "@cc/core";
import { button, cn, input, SegmentedControl } from "@cc/ui";
import { createFileRoute, Link, type SearchSchemaInput } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { submissionInput } from "../lib/schemas.ts";
import { seo } from "../lib/seo.ts";
import { site } from "../lib/site.ts";
import { createSubmission } from "../lib/submissions.functions.ts";

interface SubmitSearch {
  kind?: SubmissionKind;
  library?: string;
}

const COPY: Record<SubmissionKind, { label: string; title: string; body: string; cta: string }> = {
  submit: {
    label: "Submit",
    title: "Submit a library",
    body: "Point us at an open-source UI library (a shadcn registry, npm package or HTML/CSS kit). We index it, build previews from its own source and credit it on every copy.",
    cta: "Submit library",
  },
  claim: {
    label: "Claim",
    title: "Claim a library page",
    body: "Maintain a library listed here? Claim its page to correct details, choose featured components or add a logo. We verify ownership through the repository.",
    cta: "Send claim",
  },
  opt_out: {
    label: "Opt out",
    title: "Opt out",
    body: "Don't want your library compared here? Tell us which repository it is and we'll remove its previews and stop indexing it.",
    cta: "Request opt-out",
  },
};

export const Route = createFileRoute("/submit")({
  validateSearch: (search: Record<string, unknown> & SearchSchemaInput): SubmitSearch => {
    const kind = (SUBMISSION_KINDS as readonly string[]).includes(String(search.kind))
      ? (search.kind as SubmissionKind)
      : undefined;
    const library =
      typeof search.library === "string" && /^[a-z0-9][a-z0-9._-]{0,119}$/i.test(search.library)
        ? search.library
        : undefined;
    return { ...(kind ? { kind } : {}), ...(library ? { library } : {}) };
  },
  head: () =>
    seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: "Submit, claim or opt out",
      description: "Submit a UI component library, claim its page, or opt out of comparisons.",
      path: "/submit",
    }),
  component: SubmitPage,
});

type Status =
  | { state: "idle" }
  | { state: "sending" }
  | { state: "done" }
  | { state: "error"; message: string };

function SubmitPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const kind = search.kind ?? "submit";
  const [repoUrl, setRepoUrl] = useState("");
  const [librarySlug, setLibrarySlug] = useState(search.library ?? "");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const copy = COPY[kind];

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = submissionInput.safeParse({ kind, repoUrl, librarySlug, notes });
    if (!parsed.success) {
      setStatus({ state: "error", message: parsed.error.issues[0]?.message ?? "Check the form." });
      return;
    }
    setStatus({ state: "sending" });
    try {
      const result = await createSubmission({ data: { kind, repoUrl, librarySlug, notes } });
      if (result.ok) {
        setStatus({ state: "done" });
        setRepoUrl("");
        setNotes("");
      } else setStatus({ state: "error", message: result.error });
    } catch {
      setStatus({ state: "error", message: "Couldn't send that. Try again in a moment." });
    }
  };

  return (
    <div className="frame max-w-3xl pt-14">
      <p className="meta-label">Libraries</p>
      <h1 className="mt-3 text-5xl leading-none font-medium tracking-[-0.045em]">{copy.title}</h1>
      <p className="mt-4 max-w-2xl text-lg text-fg-muted">{copy.body}</p>

      <SegmentedControl
        className="mt-8"
        label="Request type"
        value={kind}
        options={SUBMISSION_KINDS.map((k) => ({ value: k, label: COPY[k].label }))}
        onChange={(next) => {
          setStatus({ state: "idle" });
          navigate({
            search: (prev) => ({ ...prev, kind: next === "submit" ? undefined : next }),
            replace: true,
          });
        }}
      />

      {status.state === "done" ? (
        <div className="mt-8 rounded-stage bg-surface p-8">
          <h2 className="text-xl font-semibold tracking-[-0.025em]">Thanks, we&apos;ve got it</h2>
          <p className="mt-2 text-fg-muted">
            Requests are reviewed by hand. We&apos;ll follow up through the repository if we need
            anything else.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              className={button("secondary", "md")}
              onClick={() => setStatus({ state: "idle" })}
            >
              Send another
            </button>
            <Link to="/libraries" className={button("ghost", "md")}>
              Browse libraries
            </Link>
          </div>
        </div>
      ) : (
        <form
          className="mt-8 space-y-6 rounded-stage bg-surface p-6 sm:p-8"
          onSubmit={onSubmit}
          noValidate
          toolname="submit_library_request"
          tooldescription="Submit an open-source UI component library to Kesai, claim an existing library page, or request opt-out."
        >
          <Field
            label="Repository URL"
            hint="GitHub, GitLab or the library's homepage."
            htmlFor="repo"
          >
            <input
              id="repo"
              name="repoUrl"
              type="url"
              required
              inputMode="url"
              autoComplete="url"
              placeholder="https://github.com/owner/repo"
              toolparamdescription="Public repository or homepage URL for the UI component library."
              className={input}
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
            />
          </Field>
          {kind !== "submit" && (
            <Field
              label="Library slug"
              hint="As in /libraries/<slug>, if it's already listed."
              htmlFor="slug"
            >
              <input
                id="slug"
                name="librarySlug"
                placeholder="magicui"
                toolparamdescription="Existing Kesai library slug as shown in /libraries/<slug>."
                className={input}
                value={librarySlug}
                onChange={(e) => setLibrarySlug(e.target.value)}
              />
            </Field>
          )}
          <Field label="Notes" hint="Optional. Anything we should know." htmlFor="notes">
            <textarea
              id="notes"
              name="notes"
              rows={4}
              maxLength={2000}
              toolparamdescription="Optional context for maintainers reviewing the request (max 2000 characters)."
              className={cn(input, "h-auto rounded-tile py-3")}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
          {status.state === "error" && (
            <p role="alert" className="text-sm text-danger">
              {status.message}
            </p>
          )}
          <button
            type="submit"
            className={button("accent", "lg")}
            disabled={status.state === "sending"}
          >
            {status.state === "sending" ? "Sending…" : copy.cta}
          </button>
        </form>
      )}
    </div>
  );
}

function Field({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string;
  hint?: string;
  htmlFor: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="block text-sm font-medium text-fg">
        {label}
      </label>
      {hint && <p className="mt-0.5 text-meta text-fg-subtle">{hint}</p>}
      <div className="mt-2.5">{children}</div>
    </div>
  );
}
