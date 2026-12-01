// Chakra UI v3 setup: ChakraProvider with the default system (https://chakra-ui.com/docs/get-started/installation).
// Dark mode follows the `dark` class on <html>, which Chakra's color-mode conditions read.
import type { ReactNode } from "react";
import { ChakraProvider, defaultSystem } from "@chakra-ui/react";

export default function Provider({ children }: { children: ReactNode }) {
  return <ChakraProvider value={defaultSystem}>{children}</ChakraProvider>;
}
