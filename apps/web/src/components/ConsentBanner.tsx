// First-party cookie consent banner and preferences dialog backed by Google Consent Mode v2.
// Renders only when Google Tag Manager (`site.GTM_ID`) is configured. Analytics stays denied by
// default until the visitor accepts, and Global Privacy Control (GPC) is respected silently.
import { Button, cn, Icon, iconButton } from "@cc/ui";
import { useEffect, useState } from "react";
import {
  CONSENT_OPEN_EVENT,
  hasGlobalPrivacyControl,
  readStoredConsent,
  saveConsent,
} from "../lib/consent.ts";
import { site } from "../lib/site.ts";
import { toast } from "../lib/store.ts";

type ViewMode = "closed" | "banner" | "preferences";

export function ConsentBanner({ platform = false }: { platform?: boolean }) {
  const [view, setView] = useState<ViewMode>("closed");
  const [analytics, setAnalytics] = useState(false);

  useEffect(() => {
    if (!site.GTM_ID) return;
    const stored = readStoredConsent();
    if (stored) {
      setAnalytics(stored.analytics);
      setView("closed");
    } else if (hasGlobalPrivacyControl()) {
      setAnalytics(false);
      setView("closed");
    } else {
      setAnalytics(false);
      setView("banner");
    }

    const onOpen = () => {
      const current = readStoredConsent();
      setAnalytics(current?.analytics ?? false);
      setView("preferences");
    };
    window.addEventListener(CONSENT_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(CONSENT_OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (view !== "preferences") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setView(readStoredConsent() || hasGlobalPrivacyControl() ? "closed" : "banner");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [view]);

  if (!site.GTM_ID || view === "closed") return null;

  const commit = (allowAnalytics: boolean, notify = false) => {
    saveConsent(allowAnalytics);
    setAnalytics(allowAnalytics);
    setView("closed");
    if (notify) {
      toast(allowAnalytics ? "Analytics cookies enabled" : "Only essential cookies enabled", "ok");
    }
  };

  if (view === "banner") {
    return (
      <section
        aria-label="Cookie preferences"
        className={cn(
          "fixed bottom-4 left-4 right-4 z-[65] sm:right-auto sm:bottom-5 sm:w-[23.5rem]",
          platform ? "lg:left-[calc(var(--sidebar-w)+1.25rem)]" : "sm:left-5",
        )}
      >
        <div className="rounded-card bg-surface/95 p-4.5 shadow-pop ring-1 ring-line/80 backdrop-blur-md">
          <div className="flex items-center gap-2">
            <Icon name="lock" size={15} className="shrink-0 text-fg-muted" />
            <h2 className="text-sm font-medium text-fg">Cookies &amp; analytics</h2>
          </div>
          <p className="mt-2 text-meta leading-relaxed text-fg-muted">
            Essential cookies keep sign-in and theme working. Optional Google Analytics helps us see
            which component comparisons are useful. No ad tracking.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" className="flex-1" onClick={() => commit(false)}>
              Decline
            </Button>
            <Button variant="primary" size="sm" className="flex-1" onClick={() => commit(true)}>
              Accept
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="px-2.5 text-fg-subtle"
              onClick={() => setView("preferences")}
            >
              Manage
            </Button>
          </div>
        </div>
      </section>
    );
  }

  const closePreferences = () =>
    setView(readStoredConsent() || hasGlobalPrivacyControl() ? "closed" : "banner");

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center p-4 sm:items-center">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close cookie preferences"
        className="fixed inset-0 bg-black/55 backdrop-blur-xs"
        onClick={closePreferences}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="consent-dialog-title"
        className="relative z-10 w-full max-w-[28rem] rounded-card bg-surface p-6 shadow-pop ring-1 ring-line/80"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="consent-dialog-title" className="text-base font-medium text-fg">
              Cookie preferences
            </h2>
            <p className="mt-1 text-meta text-fg-muted">
              Choose which cookies {site.SITE_NAME} may use. Ad storage and ad personalization are
              always disabled.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close cookie preferences"
            className={iconButton("ghost", "sm", "-mt-1 -mr-1")}
            onClick={closePreferences}
          >
            <Icon name="x" size={16} />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          <div className="flex items-start justify-between gap-4 rounded-item bg-surface-2/70 p-3.5">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-fg">Essential</span>
                <span className="rounded-full bg-surface-3 px-2 py-0.5 text-2xs font-medium text-fg-muted">
                  Always on
                </span>
              </div>
              <p className="mt-1 text-meta text-fg-muted">
                Required for light/dark theme, Clerk sign-in sessions, shortlist storage, and saving
                your consent choice.
              </p>
            </div>
          </div>

          <div className="flex items-start justify-between gap-4 rounded-item bg-surface-2/70 p-3.5">
            <div>
              <label
                htmlFor="consent-analytics-switch"
                className="block cursor-pointer text-sm font-medium text-fg"
              >
                Analytics (Google Analytics 4)
              </label>
              <p className="mt-1 text-meta text-fg-muted">
                Helps us understand page views and which libraries or comparisons people use most
                via Google Consent Mode v2.
              </p>
            </div>
            <button
              id="consent-analytics-switch"
              type="button"
              role="switch"
              aria-checked={analytics}
              onClick={() => setAnalytics((prev) => !prev)}
              className={cn(
                "relative mt-0.5 inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                analytics ? "bg-accent" : "bg-surface-3",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none inline-block size-4.5 rounded-full bg-white shadow-xs transition-transform duration-200",
                  analytics ? "translate-x-[1.375rem]" : "translate-x-[0.1875rem]",
                )}
              />
            </button>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => commit(false, true)}>
            Decline all
          </Button>
          <Button variant="outline" size="sm" onClick={() => commit(analytics, true)}>
            Save choice
          </Button>
          <Button variant="primary" size="sm" onClick={() => commit(true, true)}>
            Accept all
          </Button>
        </div>
      </div>
    </div>
  );
}
