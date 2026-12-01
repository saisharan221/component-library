// HeroUI v3 needs no provider: Tailwind CSS v4 plus @heroui/styles (https://heroui.com/docs/react/getting-started/quick-start).
import type { ReactNode } from "react";

export default function Provider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
