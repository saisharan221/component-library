// Radix Themes setup: styles.css + <Theme> at the root (https://www.radix-ui.com/themes/docs/overview/getting-started).
import type { ReactNode } from "react";
import "@radix-ui/themes/styles.css";
import { Theme } from "@radix-ui/themes";

const dark = document.documentElement.classList.contains("dark");

export default function Provider({ children }: { children: ReactNode }) {
  return <Theme appearance={dark ? "dark" : "light"}>{children}</Theme>;
}
