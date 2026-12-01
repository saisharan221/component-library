// Mantine setup as the docs describe it: styles.css imports + MantineProvider (https://mantine.dev/getting-started/).
import type { ReactNode } from "react";
import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import { MantineProvider } from "@mantine/core";

const dark = document.documentElement.classList.contains("dark");

export default function Provider({ children }: { children: ReactNode }) {
  return (
    <MantineProvider forceColorScheme={dark ? "dark" : "light"}>
      {children}
    </MantineProvider>
  );
}
