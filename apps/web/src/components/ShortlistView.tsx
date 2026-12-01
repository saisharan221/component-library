// /shortlist: the chosen previews side by side. `?items=lib/item,…` is the source of truth when
// present (so a shared link shows exactly what was sent); otherwise the local shortlist. Signed-in
// Clerk users can also save shortlists to their account and share public ones (`?list=<slug>`).

import type { CompareEntry } from "@cc/core";
import { button, buttonRow, cn, Icon, input } from "@cc/ui";
import { Show, SignInButton } from "@clerk/tanstack-react-start";
import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchPreviewsByIds } from "../lib/catalog.functions.ts";
import { MAX_SHORTLIST } from "../lib/limits.ts";
import {
  deleteShortlist,
  getPublicShortlist,
  listMyShortlists,
  saveShortlist,
} from "../lib/shortlists.functions.ts";
import type { SavedShortlist } from "../lib/shortlists.server.ts";
import { copyText, shortlist, toast } from "../lib/store.ts";
import { CompareGrid } from "./CompareGrid.tsx";
import { switchTrack } from "./ThemePopover.tsx";

export function parseItems(raw: string | undefined): string[] {
  if (!raw) return [];
  return [
    ...new Set(
      raw
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
    ),
  ].slice(0, MAX_SHORTLIST);
}

function absoluteUrl(path: string): string {
  return new URL(path, window.location.origin).toString();
}

function itemsHref(ids: readonly string[]): string {
  return ids.length ? `/shortlist?items=${ids.map(encodeURIComponent).join(",")}` : "/shortlist";
}

/** Entries for ids, fetched in batches and cached by id (null = not in the catalog). */
function useEntries(ids: readonly string[]) {
  const [cache, setCache] = useState<Record<string, CompareEntry | null>>({});
  const [error, setError] = useState(false);
  const missingKey = ids.filter((id) => !(id in cache)).join(",");
  useEffect(() => {
    if (!missingKey) return;
    let cancelled = false;
    const missing = missingKey.split(",");
    fetchPreviewsByIds({ data: { ids: missing } })
      .then((found) => {
        if (cancelled) return;
        const byId = new Map(found.map((e) => [e.id, e]));
        setCache((c) => {
          const next = { ...c };
          for (const id of missing) next[id] = byId.get(id) ?? null;
          return next;
        });
        setError(false);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [missingKey]);
  const entries = ids.flatMap((id) => {
    const entry = cache[id];
    return entry ? [entry] : [];
  });
  return { entries, loading: Boolean(missingKey) && !error, error };
}

export interface ShortlistViewProps {
  items?: string;
  clerkEnabled: boolean;
  onItemsChange: (ids: string[]) => void;
}

export function ShortlistView({ items, clerkEnabled, onItemsChange }: ShortlistViewProps) {
  const saved = shortlist.use();
  const [fromUrl, setFromUrl] = useState<string[] | null>(null);
  const [ready, setReady] = useState(false);
  const currentKey = useRef("");

  // A shared link joins the visitor's shortlist, so their tray matches what they see.
  useEffect(() => {
    const urlIds = parseItems(items);
    if (urlIds.join(",") !== currentKey.current && urlIds.length) {
      shortlist.replace([...shortlist.get(), ...urlIds.filter((id) => !shortlist.has(id))]);
      setFromUrl(urlIds);
    }
    setReady(true);
  }, [items]);

  const ids = useMemo(() => {
    if (!ready) return [];
    return fromUrl ? fromUrl.filter((id) => saved.includes(id)) : saved;
  }, [ready, fromUrl, saved]);
  const idsKey = ids.join(",");
  currentKey.current = idsKey;

  useEffect(() => {
    if (!ready) return;
    if (idsKey !== parseItems(items).join(",")) onItemsChange(idsKey ? idsKey.split(",") : []);
  }, [ready, idsKey, items, onItemsChange]);

  const { entries, loading, error } = useEntries(ids);

  if (!ready || (loading && !entries.length)) {
    return <p className="py-24 text-center text-sm text-fg-subtle">Loading your shortlist…</p>;
  }

  const installs = entries
    .filter((e) => e.adapter !== "html" && e.install)
    .map((e) => `# ${e.library}: ${e.title} (${e.licence})\n${e.install}`)
    .join("\n\n");

  return (
    <div className="space-y-12">
      {entries.length === 0 ? (
        <div className="flex flex-col items-center gap-5 rounded-stage bg-surface px-6 py-24 text-center">
          <Icon name="star" size={28} className="text-fg-subtle" />
          <p className="max-w-sm text-ui text-fg-muted">
            {error
              ? "Couldn't load these components right now."
              : ids.length
                ? "None of these components are in the catalog yet."
                : "Star components on any compare page to collect them here."}
          </p>
          <Link to="/compare" className={button("accent", "lg", "mt-2")}>
            Browse comparisons
            <Icon name="arrowRight" size={16} />
          </Link>
        </div>
      ) : (
        <div>
          <div className={cn(buttonRow, "mb-8")}>
            <button
              type="button"
              className={button("primary", "md")}
              onClick={() => copyText(absoluteUrl(itemsHref(ids)), "Shortlist link copied")}
              data-tip="Share these picks"
            >
              <Icon name="link" size={15} />
              Copy link
            </button>
            <button
              type="button"
              className={button("secondary", "md")}
              onClick={() => copyText(installs, `${entries.length} install commands copied`)}
              disabled={!installs}
              data-tip="Every install command, with credit"
            >
              <Icon name="terminal" size={15} />
              Copy installs
            </button>
            <button
              type="button"
              className={button("ghost", "md", "ml-auto")}
              onClick={() => shortlist.replace(saved.filter((id) => !ids.includes(id)))}
            >
              <Icon name="trash" size={15} />
              Clear
            </button>
          </div>
          <CompareGrid entries={entries} typeLabel="Shortlist" variant="stage" />
        </div>
      )}
      {clerkEnabled && <AccountShortlists ids={entries.map((e) => e.id)} />}
    </div>
  );
}

/** Only rendered when Clerk is configured (inside `<ClerkProvider>`). */
function AccountShortlists({ ids }: { ids: string[] }) {
  return (
    <section aria-labelledby="saved-shortlists" className="rounded-stage bg-surface p-6 sm:p-8">
      <h2 id="saved-shortlists" className="text-xl font-semibold tracking-[-0.025em]">
        Saved to your account
      </h2>
      <Show when="signed-in">
        <SavedShortlists ids={ids} />
      </Show>
      <Show when="signed-out">
        <p className="mt-2 max-w-xl text-sm text-fg-muted">
          Your shortlist lives in this browser. Sign in to save named shortlists to your account and
          share them with a public link.
        </p>
        <SignInButton mode="modal">
          <button type="button" className={button("secondary", "md", "mt-5")}>
            Sign in to save
          </button>
        </SignInButton>
      </Show>
    </section>
  );
}

function SavedShortlists({ ids }: { ids: string[] }) {
  const [lists, setLists] = useState<SavedShortlist[] | null>(null);
  const [title, setTitle] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      setLists(await listMyShortlists());
    } catch {
      setLists([]);
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);

  const save = async () => {
    if (!ids.length || !title.trim()) return;
    setBusy(true);
    try {
      const result = await saveShortlist({
        data: { title: title.trim(), previewIds: ids, isPublic },
      });
      if (result.ok) {
        toast("Shortlist saved", "ok");
        setTitle("");
        await reload();
      } else toast(result.error);
    } catch {
      toast("Couldn't save the shortlist. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (list: SavedShortlist) => {
    try {
      const result = await deleteShortlist({ data: { id: list.id } });
      if (result.ok) {
        toast(`Deleted “${list.title}”`, "ok");
        setLists((current) => current?.filter((l) => l.id !== list.id) ?? null);
      } else toast(result.error);
    } catch {
      toast("Couldn't delete the shortlist. Try again.");
    }
  };

  return (
    <div className="mt-5 space-y-6">
      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <input
          className={cn(input, "max-w-xs flex-1")}
          placeholder="Name this shortlist"
          aria-label="Shortlist name"
          value={title}
          maxLength={80}
          onChange={(e) => setTitle(e.target.value)}
        />
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-fg-muted">
          <input
            type="checkbox"
            className="peer sr-only"
            checked={isPublic}
            onChange={(e) => setIsPublic(e.target.checked)}
          />
          <span aria-hidden="true" className={switchTrack} />
          Public link
        </label>
        <button
          type="submit"
          className={button("accent", "md")}
          disabled={busy || !ids.length || !title.trim()}
        >
          Save {ids.length ? `${ids.length} ` : ""}to account
        </button>
      </form>
      {lists === null ? (
        <p className="text-sm text-fg-subtle">Loading saved shortlists…</p>
      ) : lists.length === 0 ? (
        <p className="text-sm text-fg-subtle">No saved shortlists yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {lists.map((list) => (
            <li key={list.id} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-fg">{list.title}</p>
                <p className="text-meta text-fg-subtle">
                  {list.previewIds.length} components · {list.isPublic ? "Public" : "Private"}
                </p>
              </div>
              <Link
                to="/shortlist"
                search={{ items: list.previewIds.join(",") }}
                className={button("secondary", "sm")}
              >
                Open
              </Link>
              {list.isPublic && (
                <button
                  type="button"
                  className={button("ghost", "sm")}
                  onClick={() =>
                    copyText(
                      absoluteUrl(`/shortlist?list=${encodeURIComponent(list.slug)}`),
                      "Public link copied",
                    )
                  }
                >
                  <Icon name="link" size={14} />
                  Copy link
                </button>
              )}
              <button
                type="button"
                className={button("ghost", "sm")}
                aria-label={`Delete ${list.title}`}
                onClick={() => remove(list)}
              >
                <Icon name="trash" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** A public shortlist shared by slug (`/shortlist?list=<slug>`). */
export function PublicShortlistView({ slug }: { slug: string }) {
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "missing" }
    | { status: "ok"; title: string; entries: CompareEntry[] }
  >({ status: "loading" });
  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    getPublicShortlist({ data: { slug } })
      .then((list) => {
        if (cancelled) return;
        setState(
          list ? { status: "ok", title: list.title, entries: list.entries } : { status: "missing" },
        );
      })
      .catch(() => {
        if (!cancelled) setState({ status: "missing" });
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (state.status === "loading") {
    return <p className="py-24 text-center text-sm text-fg-subtle">Loading shortlist…</p>;
  }
  if (state.status === "missing") {
    return (
      <div className="flex flex-col items-center gap-5 rounded-stage bg-surface px-6 py-24 text-center">
        <p className="max-w-sm text-ui text-fg-muted">
          This shortlist doesn&apos;t exist or isn&apos;t public.
        </p>
        <Link to="/shortlist" className={button("secondary", "md")}>
          Your shortlist
        </Link>
      </div>
    );
  }
  return (
    <div>
      <div className={cn(buttonRow, "mb-8")}>
        <h2 className="mr-auto text-xl font-semibold tracking-[-0.025em]">{state.title}</h2>
        <button
          type="button"
          className={button("secondary", "md")}
          onClick={() => {
            shortlist.replace([...shortlist.get(), ...state.entries.map((e) => e.id)]);
            toast(`${state.entries.length} added to your shortlist`, "ok");
          }}
          disabled={!state.entries.length}
        >
          <Icon name="star" size={15} />
          Add all to my shortlist
        </button>
      </div>
      {state.entries.length ? (
        <CompareGrid entries={state.entries} typeLabel={state.title} variant="stage" />
      ) : (
        <p className="py-16 text-center text-sm text-fg-subtle">This shortlist is empty.</p>
      )}
    </div>
  );
}
