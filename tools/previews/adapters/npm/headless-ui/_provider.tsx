// Headless UI needs no provider; styling is Tailwind CSS, as in the docs (https://headlessui.com/react).
import type { ReactNode } from "react";

export default function Provider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
