// React Aria Components need no provider; these demos follow the docs' Tailwind CSS examples
// (https://react-spectrum.adobe.com/react-aria/styling.html#tailwind-css).
import type { ReactNode } from "react";

export default function Provider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
