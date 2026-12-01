import { Icon, iconButton } from "@cc/ui";
import { useEffect, useState } from "react";

type SiteTheme = "dark" | "light";

/** Applies the stored theme before first paint (rendered as an inline <head> script). */
export const THEME_BOOT_SCRIPT =
  'try{if(localStorage.getItem("cc:theme")==="light")document.documentElement.dataset.theme="light"}catch(e){}';

/** Dark is the default; the choice is stored and re-applied before paint on the next visit. */
export function ThemeToggle() {
  const [theme, setTheme] = useState<SiteTheme>("dark");
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
  }, []);
  const flip = () => {
    const next: SiteTheme = theme === "dark" ? "light" : "dark";
    const apply = () => {
      if (next === "light") document.documentElement.dataset.theme = "light";
      else delete document.documentElement.dataset.theme;
      setTheme(next);
      try {
        localStorage.setItem("cc:theme", next);
      } catch {
        // Storage unavailable: the choice lasts for this page only.
      }
      window.dispatchEvent(new CustomEvent("cc:theme", { detail: next }));
    };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (doc.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      doc.startViewTransition(apply);
    } else apply();
  };
  const label = theme === "dark" ? "Light mode" : "Dark mode";
  return (
    <button
      type="button"
      onClick={flip}
      className={iconButton("ghost", "md")}
      aria-label={label}
      title={label}
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
    </button>
  );
}
