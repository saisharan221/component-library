// MUI setup as the docs describe it: ThemeProvider + CssBaseline (https://mui.com/material-ui/getting-started/usage/).

import { CssBaseline, createTheme, ThemeProvider } from "@mui/material";
import type { ReactNode } from "react";

const dark = document.documentElement.classList.contains("dark");
const theme = createTheme({ palette: { mode: dark ? "dark" : "light" } });

export default function Provider({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}
